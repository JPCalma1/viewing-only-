/**
 * Component Mapping card — surfaces formless component groups (kits of parts
 * with no fixed shape yet) inside an existing panel so PRMM isn't API-only.
 *
 * Reads module-library families for the active bid; offers Promote when an
 * assembly catalogue CSV URL is available (same source the Reuse galaxy uses).
 * Never invents counts: empty / flag-off / disconnected states are honest and
 * carry a pathway button.
 */

import { tr } from "./i18n.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { pathwayButton } from "./pathway_button.js";
import { parseSpacesPrefix } from "./lib/spaces_prefix.js";
import { resolveActiveBidPrefix } from "./active_bid_prefix.js";
import { showNextStep } from "./next_steps/index.js";
import { noteFffWipStreams } from "./platform_fff_wip.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.style) node.style.cssText = opts.style;
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

let _gwFn;
async function _gw(path, init = {}, getOpenBid = "") {
  const fn = _gwFn || (_gwFn = (await import("./gateway/client.js")).gatewayFetch);
  return fn(path, init, { getOpenBid, panel: "component_mapping" });
}

/** Parse JSON only when the body is JSON — SPA HTML must not throw JSON.parse. */
async function _readJsonOrThrow(r) {
  const ct = String(r.headers?.get?.("content-type") || "").toLowerCase();
  const text = await r.text();
  const looksHtml =
    ct.includes("text/html") || /^\s*</.test(text) || /<!doctype html/i.test(text);
  if (looksHtml) {
    throw new Error(
      tr("Module library returned a page — kits not on this route."),
    );
  }
  if (!text.trim()) return [];
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(tr("Module library response was not valid JSON."));
  }
}

/** Best-effort project/bid from `<bids-root>/<project>/<bid>/…`. */
export function projectBidFromPrefix(prefix) {
  const parsed = parseSpacesPrefix(prefix);
  if (parsed.project && parsed.bid) {
    return { project: parsed.project, bid: parsed.bid };
  }
  return { project: "", bid: "" };
}

function _isFormless(family) {
  const parts = family?.member_parts;
  if (!Array.isArray(parts) || !parts.length) return false;
  const geo = family.geometry;
  if (!geo) return true;
  return !["length", "width", "height", "thickness", "weight_kg"].some((k) => Number(geo[k]) > 0);
}

/** Parse assembly_catalogue.csv text into promote-assemblies payloads. */
export function assemblyTypesFromCsv(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const idx = (name) => headers.indexOf(name);
  const idI = idx("assembly_type_id");
  const labelI = idx("pattern_label");
  const reuseI = idx("reuse_class");
  const instI = idx("instance_count");
  const sceneI = idx("scene_count");
  // Catalogue writes `member_part_types` as `pt*n|pt*n` (see assembly_catalogue.py).
  const multiI = idx("member_part_types") >= 0 ? idx("member_part_types") : idx("member_part_multiset");
  if (idI < 0) return [];

  const out = [];
  for (const line of lines.slice(1)) {
    const cols = line.split(",");
    const assembly_type_id = (cols[idI] || "").trim();
    if (!assembly_type_id) continue;
    let member_part_multiset = [];
    if (multiI >= 0 && cols[multiI]) {
      const raw = cols[multiI].trim();
      // Prefer catalogue form: pt*n|pt*n
      if (raw.includes("*")) {
        for (const piece of raw.split("|")) {
          const [pt, n] = piece.split("*");
          const count = Number(n);
          if (pt && count > 0) member_part_multiset.push([pt.trim(), count]);
        }
      } else {
        try {
          const parsed = JSON.parse(raw.replace(/\|/g, ","));
          if (Array.isArray(parsed)) member_part_multiset = parsed;
        } catch {
          /* leave empty */
        }
      }
    }
    out.push({
      assembly_type_id,
      pattern_label: labelI >= 0 ? (cols[labelI] || "ASSEMBLY").trim() : "ASSEMBLY",
      member_part_multiset,
      instance_count: instI >= 0 ? Number(cols[instI]) || 1 : 1,
      scene_count: sceneI >= 0 ? Number(cols[sceneI]) || 1 : 1,
      reuse_class: reuseI >= 0 ? (cols[reuseI] || "bespoke").trim() : "bespoke",
    });
  }
  return out;
}

const _CARD =
  "padding:12px;border:1px solid var(--lux-border,#2c2f36);border-radius:8px;" +
  "background:var(--lux-bg-1,#16181d);margin-bottom:10px";
const _MUTED = "color:var(--lux-text-muted,#9aa1ad)";

// Field audit: Promote's success line was wiped by its own refresh —
// the click looked like a no-op. Carry the note across one repaint.
let _lastPromoteNote = "";

/**
 * @param {HTMLElement} host
 * @param {{ getActivePrefix?: () => string, getAssemblyCatalogueUrl?: () => string }} opts
 */
export function mountComponentMappingCard(host, opts = {}) {
  if (!host) return { refresh: async () => {} };
  const getActivePrefix = typeof opts.getActivePrefix === "function" ? opts.getActivePrefix : () => "";
  const getAssemblyCatalogueUrl =
    typeof opts.getAssemblyCatalogueUrl === "function" ? opts.getAssemblyCatalogueUrl : () => "";

  const root = el("div", { style: _CARD });
  host.appendChild(root);

  async function refresh() {
    root.innerHTML = "";
    root.appendChild(
      el("div", {
        text: tr("Component mapping"),
        style: "font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;margin-bottom:6px",
      }),
    );
    root.appendChild(
      el("div", {
        text: tr(
          "Formless kits fill the gaps between forms. Promote part kits that recur outside a form, before any assembled shape is fixed.",
        ),
        style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:8px`,
      }),
    );

    const prefix = resolveActiveBidPrefix(getActivePrefix);
    const { project, bid } = projectBidFromPrefix(prefix);
    if (!project || !bid) {
      root.appendChild(
        el("div", {
          text: tr(
            "Load a published bid in this tab (Versions → Open) to see component groups.",
          ),
          style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:8px`,
        }),
      );
      root.appendChild(
        el("div", {
          text: tr("Publish first — STEP library comes from geometry, not vendor CSVs."),
          style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:8px`,
        }),
      );
      const paths = el("div", { style: "display:flex;flex-wrap:wrap;gap:6px" });
      paths.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
      paths.appendChild(pathwayButton("Open Reuse galaxy →", { id: "reuse_galaxy" }));
      root.appendChild(paths);
      return;
    }

    const status = el("div", { style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:6px` });
    root.appendChild(status);
    status.textContent = tr("Loading component groups…");

    try {
      const r = await _gw(
        `/v1/module-library/${encodeURIComponent(project)}/${encodeURIComponent(bid)}/families`,
        {},
        () => resolveActiveBidPrefix(getActivePrefix),
      );
      if (r.status === 404) {
        status.textContent = tr("Module library is not available for this bid yet.");
        root.appendChild(
          el("div", {
            text: tr("Publish or open Reuse galaxy to promote formless kits."),
            style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:8px`,
          }),
        );
        const paths = el("div", { style: "display:flex;flex-wrap:wrap;gap:6px" });
        paths.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
        paths.appendChild(pathwayButton("Open Reuse galaxy →", { id: "reuse_galaxy" }));
        root.appendChild(paths);
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const families = await _readJsonOrThrow(r);
      const list = Array.isArray(families) ? families : [];
      const formless = list.filter(_isFormless);
      status.textContent = _lastPromoteNote;
      _lastPromoteNote = "";

      if (formless.length === 0) {
        root.appendChild(
          el("div", {
            text: tr("No formless component groups in the library yet."),
            style: "font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;margin-bottom:4px",
          }),
        );
        root.appendChild(
          el("div", {
            text: tr(
              "Empty is honest — Request reprocess / Open the bid, then promote kits from the assembly catalogue (or open Platform Command masterlist).",
            ),
            style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:8px`,
          }),
        );
      } else {
        root.appendChild(
          el("div", {
            text: tr("Formless component groups") + `: ${formless.length}`,
            style: "font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;margin-bottom:6px",
          }),
        );
      }

      if (formless.length) {
        const ul = el("ul", { style: "margin:0 0 8px;padding-left:18px;font-size:var(--lux-fs-xs, 0.8rem)" });
        for (const f of formless.slice(0, 8)) {
          const parts = Array.isArray(f.member_parts) ? f.member_parts.length : 0;
          ul.appendChild(
            el("li", {
              text: `${f.family_name || f.family_code || f.assembly_type_id || "kit"} · ${parts} part type(s) · ${f.status || "draft"}`,
            }),
          );
        }
        if (formless.length > 8) {
          ul.appendChild(el("li", { text: tr("…and more in the module library") }));
        }
        root.appendChild(ul);
      }

      const actions = el("div", { style: "display:flex;flex-wrap:wrap;gap:8px;align-items:center" });
      if (formless.length === 0) {
        // Empty copy names Process/Open + the masterlist — carry those doors.
        actions.appendChild(
          pathwayButton("Request reprocess / Open in Versions →", { id: "versions" }, { primary: true }),
        );
        actions.appendChild(pathwayButton("Open Platform Command →", { id: "manufacturing" }));
      }
      actions.appendChild(pathwayButton("Open Reuse galaxy →", { id: "reuse_galaxy" }));
      actions.appendChild(pathwayButton("Open Vendor Links →", { id: "vendor_links" }));

      const asmUrl = String(getAssemblyCatalogueUrl() || "").trim();
      if (asmUrl) {
        const promoteBtn = el("button", {
          text: tr("Promote recurring kits"),
          style:
            "background:#2a2d35;border:1px solid #3a3d45;color:#e8e8e8;padding:4px 10px;" +
            "border-radius:4px;cursor:pointer;font-size:var(--lux-fs-xs, 0.8rem)",
        });
        promoteBtn.type = "button";
        const promoteStatus = el("span", { style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}` });
        promoteBtn.addEventListener("click", async () => {
          promoteBtn.disabled = true;
          promoteStatus.textContent = tr("Promoting…");
          try {
            const csvRes = await fetchWithDeadline(asmUrl, { mode: "cors", cache: "no-store" });
            if (!csvRes.ok) throw new Error(`catalogue HTTP ${csvRes.status}`);
            const types = assemblyTypesFromCsv(await csvRes.text()).filter(
              (t) => t.reuse_class === "catalogue" || t.reuse_class === "reusable",
            );
            if (!types.length) {
              promoteStatus.textContent = tr("No recurring kits in the assembly catalogue.");
              return;
            }
            const pr = await _gw(
              `/v1/module-library/${encodeURIComponent(project)}/${encodeURIComponent(bid)}/promote-assemblies`,
              { method: "POST", body: JSON.stringify({ assembly_types: types }) },
              () => resolveActiveBidPrefix(getActivePrefix),
            );
            if (!pr.ok) {
              const detail = await pr.text().catch(() => "");
              throw new Error(`HTTP ${pr.status}${detail ? `: ${detail.slice(0, 120)}` : ""}`);
            }
            const body = await _readJsonOrThrow(pr);
            const n = Array.isArray(body.promoted) ? body.promoted.length : 0;
            promoteStatus.textContent =
              n === 0
                ? tr("Already up to date — no new kits to promote.")
                : tr("Promoted: {n}").replace("{n}", String(n));
            try {
              if (n > 0) {
                noteFffWipStreams({
                  library_present: true,
                  formless_kits: n,
                });
              }
            } catch {
              /* cache is a nicety */
            }
            if (n === 0) {
              // Nothing changed — do not refresh (a refresh wipes this tip's
              // host) and do not bounce the panel. Name the honest next hop.
              const tip = el("div", { style: "margin-top:6px" });
              showNextStep(tip, { id: "empty_formless_after_promote", primary: false });
              actions.appendChild(tip);
              return;
            }
            _lastPromoteNote =
              tr("Promoted: {n}").replace("{n}", String(n)) +
              " — " +
              tr("Formations identified (pre-Detail). Loop Monitor opens next.");
            await refresh();
            try {
              window.eventBus?.publish?.("request:open_panel", {
                id: "loop_monitor",
                reason: "formless_promoted",
              });
            } catch {
              /* pulse is best-effort */
            }
          } catch (e) {
            promoteStatus.textContent = (e && e.message) || tr("Couldn't promote it. Try again.");
          } finally {
            promoteBtn.disabled = false;
          }
        });
        actions.appendChild(promoteBtn);
        actions.appendChild(promoteStatus);
      } else {
        // Bid is open but this publish has no assemblyCatalogueCsv — Promote
        // cannot run until re-publish wires the artefact (not "no bid").
        root.appendChild(
          el("div", {
            text: tr("No assembly catalogue URL — re-publish or open Reuse galaxy to Promote."),
            style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:6px`,
          }),
        );
        actions.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
      }

      root.appendChild(actions);
    } catch (e) {
      if (e?.code === "bid_moved") return;
      status.textContent = "";
      const msg = String(e?.message || e);
      const soft = /web page|not valid JSON|not available/i.test(msg);
      root.appendChild(
        el("div", {
          text: soft
            ? tr("No formless groups yet — empty until the runtime mints the library.")
            : `${tr("Failed to load component groups:")} ${msg}`,
          style: soft
            ? `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:8px`
            : "color:#f88;font-size:var(--lux-fs-xs, 0.8rem);margin-bottom:8px",
        }),
      );
      if (/gateway not configured/i.test(msg)) {
        root.appendChild(pathwayButton("Open Chat settings →", { id: "chat" }));
      } else {
        root.appendChild(pathwayButton("Open Versions →", { id: "versions" }, { primary: true }));
        root.appendChild(
          pathwayButton("Clear FFF WIP on Platform Command →", { id: "manufacturing" }),
        );
        root.appendChild(pathwayButton("Open Reuse galaxy →", { id: "reuse_galaxy" }));
      }
    }
  }

  void refresh();
  return { refresh };
}
