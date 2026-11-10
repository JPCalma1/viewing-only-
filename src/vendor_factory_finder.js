/**
 * Advisory factory finder UI for the Vendor Catalog panel (Feedback 5.0).
 * Pending Review does not block this search — only catalogue publish does.
 */

import { pathwayButton } from "./pathway_button.js";
import { paintFault } from "./ui/fault.js";
import {
  buildFactoryRequirement,
  formatCoverage,
  matchBadge,
  stageLabel,
} from "./factory_match_ui.js";
import { factoryMatch } from "./factory_match_fetch.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

async function _guarded(btn, run) {
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    await Promise.resolve(run());
  } finally {
    btn.disabled = false;
  }
}

/** Paint advisory ranks. Leftover catalogues are not a false nobody. */
export function paintFactoryMatchResults(host, body, documentRef = document) {
  host.innerHTML = "";
  if (body?.disabled) {
    const fault = paintFault({
      does: "Vendor Catalog is disabled on this gateway.",
      basis: "feature off",
      pathway: pathwayButton("Open Chat settings →", { id: "chat" }),
      document: documentRef,
    });
    if (fault) host.appendChild(fault);
    return;
  }
  const matches = Array.isArray(body?.matches) ? body.matches : [];
  if (body?.unproven) {
    host.appendChild(
      el("div", {
        cls: "vcat-options-unproven",
        text: String(body.line || "Leftover catalogues not proven unmatched."),
        attrs: { "data-factory-match-unproven": "" },
      }),
    );
  }
  if (!matches.length) {
    if (!body?.unproven) {
      host.appendChild(
        el("div", {
          cls: "vcat-options-empty",
          text: "No onboarded factories match (add fabricators in the catalog).",
        }),
      );
    }
    host.appendChild(pathwayButton("Open Factories →", { id: "factories" }));
    return;
  }
  for (const m of matches) host.appendChild(renderMatchRow(m));
}

/** One ranked candidate row from the advisory factory match. */
export function renderMatchRow(m) {
  const row = el("div", { cls: "vcat-match-row" });
  row.style.cssText =
    "display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:6px 8px;border-top:1px solid #2a3140;font-size:var(--lux-fs-xs, 0.8rem)";
  const badge = matchBadge(m);
  const tone = m.eligible
    ? "#1f3a2c;color:#b7f0d2"
    : m.envelope_ok === false
      ? "#3a2323;color:#ffb4b4"
      : "#3a3520;color:#ffe08a";
  const b = el("span", { cls: badge.cls, text: badge.text });
  b.style.cssText = `padding:1px 7px;border-radius:999px;font-weight:700;font-size:var(--lux-fs-xs, 0.8rem);background:${tone}`;
  row.appendChild(b);
  row.appendChild(el("span", { cls: "vcat-vendor-name", text: m.display_name || m.vendor_id }));
  row.appendChild(el("span", { text: stageLabel(m.onboarding_stage) }));
  row.appendChild(el("span", { text: formatCoverage(m) }));
  const meta = [];
  if (m.capacity_tag) meta.push(`capacity ${m.capacity_tag}`);
  if (m.lead_time_days_default != null) meta.push(`${m.lead_time_days_default}d lead`);
  const miss = (m.missing_processes || []).concat(m.missing_materials || []);
  if (miss.length) meta.push(`missing: ${miss.join(", ")}`);
  if (meta.length) {
    const metaEl = el("span", { cls: "vcat-match-meta", text: meta.join(" · ") });
    metaEl.style.cssText = "color:#9aa6b8";
    row.appendChild(metaEl);
  }
  return row;
}

/** FO-3 advisory factory finder: a requirement form → ranked candidate factories. */
export function buildFactoryFinder() {
  const wrap = el("details", { cls: "vcat-form vcat-factory-finder" });
  wrap.appendChild(el("summary", { text: "Find factories for a part (advisory)" }));
  wrap.appendChild(
    el("div", {
      cls: "vcat-hint",
      text:
        "Advisory match only — you can run this while a vendor registration is still Pending Review. Admin approval is required to publish that vendor’s catalogue, not to search factories.",
    }),
  );
  const mk = (ph, type) => el("input", { cls: "vcat-input", attrs: { type, placeholder: ph } });
  const field = (label, input) =>
    el("label", { cls: "vcat-field" }, [el("span", { text: label }), input]);
  const lenIn = mk("e.g. 1200", "number");
  const widIn = mk("e.g. 300", "number");
  const hgtIn = mk("e.g. 150", "number");
  const wgtIn = mk("e.g. 45", "number");
  const procIn = mk("Processes (comma-separated)", "text");
  const matIn = mk("Materials (comma-separated)", "text");
  const onlyIn = el("input", { attrs: { type: "checkbox" } });
  const onlyLabel = el("label", { cls: "vcat-check" }, [onlyIn, " eligible only"]);
  const btn = el("button", {
    cls: "step-dec-btn step-dec-btn-approve",
    text: "Match",
    attrs: { type: "button" },
  });
  const results = el("div", { cls: "vcat-match-results" });
  wrap.appendChild(field("Length (mm)", lenIn));
  wrap.appendChild(field("Width (mm)", widIn));
  wrap.appendChild(field("Height (mm)", hgtIn));
  wrap.appendChild(field("Weight (kg)", wgtIn));
  wrap.appendChild(field("Processes", procIn));
  wrap.appendChild(field("Materials", matIn));
  wrap.appendChild(onlyLabel);
  wrap.appendChild(btn);
  wrap.appendChild(results);
  btn.addEventListener("click", () =>
    _guarded(btn, async () => {
      const requirement = buildFactoryRequirement({
        length_mm: lenIn.value,
        width_mm: widIn.value,
        height_mm: hgtIn.value,
        weight_kg: wgtIn.value,
        processes: procIn.value,
        materials: matIn.value,
        eligible_only: onlyIn.checked,
      });
      results.innerHTML = "";
      results.appendChild(el("div", { cls: "vcat-options-loading", text: "Matching…" }));
      try {
        const body = await factoryMatch(requirement);
        paintFactoryMatchResults(results, body, document);
      } catch (e) {
        results.innerHTML = "";
        results.appendChild(
          el("div", {
            cls: "vcat-options-empty",
            text: `Match failed: ${e?.message || e}`,
          }),
        );
      }
    }),
  );
  return wrap;
}
