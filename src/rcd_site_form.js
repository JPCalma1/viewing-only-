/**
 * RCD² site-instance author form (operator) — writes POST /v1/rcd/site-instances.
 * Tabular capture of where family STEP is applied (layout × repetition × C/W/F).
 * Never invents grids; empty termination rules are honest until authored.
 */

import { tr } from "./i18n.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { pathwayButton } from "./pathway_button.js";
import { finishReadings, mountFinishReading, mountRoomReadings, roomReadings } from "./rcd_finish_reading.js";
import { isRcdSiteRowReady, summarizeRcdSiteRows } from "./rcd_site_readiness.js";
import { explainAction } from "./action_explain.js";
import { paintRcd2ModelLine } from "./rcd_site_model_line.js";
import { markRowRead } from "./row_grammar.js";

function _el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "className") node.className = v;
    else if (k === "textContent") node.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v != null) node.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

const EMPTY_ROW = Object.freeze({
  family_id: "",
  layout_key: "",
  compound_step_rel_path: "",
  repetition_count: "",
  ceiling_rule: "",
  wall_rule: "",
  floor_rule: "",
  notes: "",
});

const FIELDS = Object.freeze([
  ["family_id", "Family id"],
  ["layout_key", "Layout key"],
  ["compound_step_rel_path", "Compound STEP path"],
  ["repetition_count", "Repetition"],
  ["ceiling_rule", "Ceiling rule"],
  ["wall_rule", "Wall rule"],
  ["floor_rule", "Floor rule"],
  ["notes", "Notes"],
]);

// Ids the harness already has (ONM bind seeds them) — pick, don't re-type.
// Only the authored work (terminations · repetition · notes) stays open.
const ID_FIELDS = new Set(["family_id", "layout_key", "compound_step_rel_path"]);

/**
 * @param {object} opts
 * @param {HTMLElement} opts.parent
 * @param {string} opts.projectSlug
 * @param {object[]} [opts.rows]
 * @param {() => void} [opts.onSaved]
 * @param {(msg: string, kind?: string) => void} [opts.setStatus]
 */
export function mountRcdSiteInstanceForm({ parent, projectSlug, rows = [], onSaved, setStatus, paramRows = [] }) {
  const opts = { paramRows };
  let lastRule = null;
  const box = _el("div", { className: "rcd-site-form" });
  const statusEl = _el("p", { className: "rcd-site-form-status rcd-ingest-hint" });
  statusEl.hidden = true;

  function showStatus(msg, kind = "info") {
    const text = String(msg || "").trim();
    statusEl.hidden = !text;
    statusEl.textContent = text;
    statusEl.dataset.kind = kind;
    setStatus?.(text, kind);
  }

  const list = Array.isArray(rows) ? rows.slice() : [];
  const sum = summarizeRcdSiteRows(list);

  box.appendChild(
    _el("p", {
      className: "rcd-ingest-hint",
      textContent: tr(
        "RCD² table = every place this family STEP is applied (layout × qty × ceiling/wall/floor). Seeded from ONM bind — fill terminations before production. Seeded ≠ ready.",
      ),
    }),
  );
  // One sentence for what RCD² is, stamped as of the Open it reflects
  // (founder reading 2026-09-07) — not the long apology it replaced.
  paintRcd2ModelLine(box);
  box.appendChild(
    _el("p", {
      className: "rcd-ground",
      textContent: tr("Ready {ready}/{total} site instance row(s)")
        .replace("{ready}", String(sum.readyCount))
        .replace("{total}", String(sum.count)),
    }),
  );
  box.appendChild(statusEl);

  /** @type {Record<string, HTMLInputElement>} */
  const inputs = {};
  let selectedIdx = list.length ? 0 : -1;

  function fillInputs(row) {
    const src = row && typeof row === "object" ? row : EMPTY_ROW;
    for (const [key] of FIELDS) {
      if (inputs[key]) inputs[key].value = String(src[key] || "");
    }
  }

  if (list.length) {
    const table = _el("table", { className: "rcd-site-table versions-table" });
    const thead = _el("thead");
    thead.appendChild(
      _el("tr", {}, [
        _el("th", { textContent: tr("Select") }),
        _el("th", { textContent: tr("Family") }),
        _el("th", { textContent: tr("Layout") }),
        _el("th", { textContent: tr("Rep") }),
        _el("th", { textContent: tr("C / W / F") }),
        _el("th", { textContent: tr("Ready") }),
      ]),
    );
    table.appendChild(thead);
    const tbody = _el("tbody");
    list.forEach((r, idx) => {
      const ready = isRcdSiteRowReady(r);
      const trEl = _el("tr", {
        className: ready ? "rcd-site-row--ready" : "rcd-site-row--draft",
      });
      // Row grammar (A4): a seeded shell is a machine row until a person writes rep + C/W/F.
      markRowRead(trEl, ready ? "human" : "machine");
      const selTd = _el("td");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "rcd-site-row";
      radio.checked = idx === selectedIdx;
      radio.addEventListener("change", () => {
        selectedIdx = idx;
        fillInputs(list[idx]);
      });
      selTd.appendChild(radio);
      trEl.appendChild(selTd);
      trEl.appendChild(_el("td", { textContent: String(r.family_id || "—") }));
      trEl.appendChild(_el("td", { textContent: String(r.layout_key || "—") }));
      trEl.appendChild(_el("td", { textContent: String(r.repetition_count || "—") }));
      trEl.appendChild(
        _el("td", {
          textContent: `${r.ceiling_rule || "—"} / ${r.wall_rule || "—"} / ${r.floor_rule || "—"}`,
        }),
      );
      trEl.appendChild(
        _el("td", {
          textContent: ready ? tr("ready") : tr("needs terminations"),
        }),
      );
      trEl.addEventListener("click", (ev) => {
        if (ev.target === radio) return;
        radio.checked = true;
        selectedIdx = idx;
        fillInputs(list[idx]);
      });
      tbody.appendChild(trEl);
    });
    table.appendChild(tbody);
    box.appendChild(table);
  } else {
    box.appendChild(
      _el("p", {
        className: "rcd-ingest-hint",
        textContent: tr(
          "No site-instance rows yet — bind an ONM family to seed layouts (pick, don't type). Do not invent room grids.",
        ),
      }),
    );
    const seedPath = _el("div", { className: "rcd-pathways" });
    seedPath.appendChild(pathwayButton(tr("Open ONM →"), { id: "onm" }, { primary: true }));
    box.appendChild(seedPath);
    // Field UAT D3: empty C/W/F inputs made RCD look like a typed form.
    // No seed → no blank inputs. ONM is the next click.
    parent.appendChild(box);
    return box;
  }

  // Ids live behind an advanced disclosure: the seeded table above is the id
  // source (radio pick). Terminations + repetition + notes stay in the open.
  const idDetails = _el("details", { className: "rcd-site-form-ids" });
  idDetails.appendChild(
    _el("summary", {
      textContent: tr("Add another layout by hand (advanced — ids come from ONM)"),
    }),
  );
  for (const [key, label] of FIELDS) {
    const wrap = _el("label", { className: "rcd-ingest-field" });
    wrap.appendChild(_el("span", { className: "rcd-ingest-label", textContent: tr(label) }));
    const inp = document.createElement("input");
    inp.type = "text";
    inp.dataset.field = key;
    if (key === "ceiling_rule" || key === "wall_rule" || key === "floor_rule") {
      inp.placeholder = tr("rule, or na + reason in notes");
      inp.addEventListener("focus", () => {
        lastRule = inp; // D2: the finish-schedule reading lands here on the person's click
      });
    }
    inputs[key] = inp;
    wrap.appendChild(inp);
    if (ID_FIELDS.has(key)) idDetails.appendChild(wrap);
    else box.appendChild(wrap);
  }
  box.appendChild(idDetails);
  fillInputs(selectedIdx >= 0 ? list[selectedIdx] : EMPTY_ROW);
  // RCD_VACUUM.md · per-room readings from the finish schedule — one click fills the three rules
  // of the selected row (a machine row until the person saves); never auto-filled.
  mountRoomReadings(box, roomReadings(opts.paramRows), {
    onUseRoom: (r) => {
      if (inputs.floor_rule && r.floor) inputs.floor_rule.value = r.floor;
      if (inputs.wall_rule && r.wall) inputs.wall_rule.value = r.wall;
      if (inputs.ceiling_rule && r.ceiling) inputs.ceiling_rule.value = r.ceiling;
      for (const k of ["floor_rule", "wall_rule", "ceiling_rule"]) if (inputs[k]) inputs[k].dataset.fromSchedule = "1";
      if (inputs.layout_key && !inputs.layout_key.value) inputs.layout_key.value = r.room.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      (inputs.ceiling_rule || inputs.wall_rule)?.focus();
    },
  });
  // D2 · RCD² finish-schedule reading — beside the form, never in it; the click is the person's.
  mountFinishReading(box, finishReadings(opts.paramRows), {
    onUse: (statement) => {
      const target = lastRule || inputs.wall_rule;
      if (!target) return;
      target.value = statement;
      target.dataset.fromSchedule = "1";
      target.focus();
    },
  });

  const roleHint = _el("div", { className: "rcd-pathways" });
  roleHint.hidden = true;
  roleHint.appendChild(pathwayButton("Open Chat settings →", { id: "chat" }));
  roleHint.appendChild(pathwayButton("Open Help →", { id: "help" }));
  box.appendChild(roleHint);

  const saveBtn = _el("button", {
    type: "button",
    textContent: tr("Save RCD² row"),
    title: explainAction("rcd2_save"),
    onClick: async () => {
      roleHint.hidden = true;
      const slug = String(projectSlug || "").trim();
      if (!slug) {
        showStatus(tr("Open a bid first — no bid is open."), "warn");
        return;
      }
      const row = {};
      for (const [key] of FIELDS) row[key] = String(inputs[key].value || "").trim();
      if (!row.family_id && !row.layout_key) {
        showStatus(
          tr("Pick a seeded row above (or open the advanced ids) — family id or layout key is required."),
          "warn",
        );
        idDetails.open = true;
        return;
      }
      // Soft gate: warn once on an unready row (empty C/W/F, or na without a
      // reason in notes) — save proceeds on the second click. Never a block.
      if (!isRcdSiteRowReady(row) && saveBtn.dataset.confirmedDraft !== "1") {
        saveBtn.dataset.confirmedDraft = "1";
        showStatus(
          tr("Terminations incomplete — fill C/W/F (or write na + the reason in notes). Save again to store as a draft row."),
          "warn",
        );
        return;
      }
      delete saveBtn.dataset.confirmedDraft;
      showStatus(tr("Saving RCD² site instances…"), "info");
      try {
        const auth = await resolveGatewayAuth();
        if (!auth.configured) {
          showStatus(tr("Connect a gateway in Settings first."), "warn");
          roleHint.hidden = false;
          return;
        }
        const base = auth.gatewayUrl.replace(/\/+$/, "");
        const r = await fetchWithDeadline(`${base}/v1/rcd/site-instances`, {
          method: "POST",
          mode: "cors",
          cache: "no-store",
          headers: {
            Authorization: auth.authorization,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ project_slug: slug, rows: [row], mode: "append" }),
        });
        if (r.status === 401 || r.status === 403) {
          showStatus(
            tr(
              "Operator role required to author RCD² — sign in with an MDCC account that has operator access on this project.",
            ),
            "warn",
          );
          roleHint.hidden = false;
          return;
        }
        if (!r.ok) {
          const t = await r.text().catch(() => "");
          showStatus(`${tr("Couldn't save. Check your connection and try again.")} ${t.slice(0, 120)}`, "error");
          // §28 R1 — a refused save reports itself to the failure feed.
          void import("./viewer_failures.js").then((m) =>
            m.reportViewerFailure({ surface: "save", reason: "Couldn't save", http: r.status }),
          ).catch(() => {});
          return;
        }
        const body = await r.json();
        const readyN = Number(body?.siteInstances?.ready_count ?? body?.ready_count);
        showStatus(
          Number.isFinite(readyN)
            ? tr("RCD² saved — ready {n} row(s).").replace("{n}", String(readyN))
            : tr("RCD² site instance saved."),
          "info",
        );
        onSaved?.(body);
      } catch (e) {
        showStatus(e?.message || String(e), "error");
      }
    },
  });
  box.appendChild(saveBtn);
  parent.appendChild(box);
  return box;
}
