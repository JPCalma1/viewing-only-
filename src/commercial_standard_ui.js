/**
 * Commercial standard (FIDIC) UI helpers — EA / Run Governance panel card.
 *
 * Split out of ``ea_panel.js`` (a frozen god-file) so the FIDIC commercial-
 * standard surface is a thin mount call there and all logic lives here, exactly
 * like ``vendor_accreditation_ui.js`` relates to ``vendor_catalog_panel.js``. No
 * new panel/drawer is registered (the UI-surface budget is unchanged) — these
 * are pure render + gateway-client helpers the Governance section composes.
 *
 * It renders: the project's commercial terms card (standard, key Appendix-to-
 * Tender parameters, priority of documents), the curated FIDIC clause library,
 * a General Notes preview carrying the ``fidic_subclause`` tag, and — for admins
 * — the set/accept human-gate controls.
 *
 * Data sources, in order of preference:
 *   1. the live gateway (``GET /v1/commercial-standards`` + ``…/commercial-terms``),
 *      flag-gated behind OPENCLAW_COMMERCIAL_STANDARD_ENABLED, and
 *   2. the publish snapshot CSVs (``commercial_terms.csv`` /
 *      ``fidic_clause_library.csv``) when the gateway is unconfigured/disabled.
 * Missing gateway + missing CSVs paint the honest empty / flag-off face.
 * A thrown fetch is a fail face, never a silent blank.
 * See ``app/openclaw/commercial_standard.py`` + ``COMMERCIAL_SUBMISSION_SPEC.md``.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { parseDelimited } from "./lib/csv.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { laneArtifactUrl, mountBidReviewLanes } from "./bid_review_panel.js";
import { pathwayButton } from "./pathway_button.js";
import { paintFailStatus } from "./status_pathway.js";
import { tr } from "./i18n.js";

const enc = (s) => encodeURIComponent(String(s || ""));
const CARD_MARK = "commercial-standard";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

async function _gw(path, init = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth || !auth.configured) throw new Error("Gateway not configured.");
  const url = auth.gatewayUrl.replace(/\/+$/, "") + path;
  const r = await fetchWithDeadline(url, {
    mode: "cors",
    cache: "no-store",
    ...init,
    headers: {
      Authorization: auth.authorization,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

// --- gateway clients --------------------------------------------------------

export async function getCommercialStandards() {
  return _gw("/v1/commercial-standards");
}

export async function getCommercialTerms(project) {
  return _gw(`/v1/projects/${enc(project)}/commercial-terms`);
}

export async function putCommercialTerms(project, patch) {
  return _gw(`/v1/projects/${enc(project)}/commercial-terms`, {
    method: "PUT",
    body: JSON.stringify(patch || {}),
  });
}

export async function decideCommercialTerms(project, action, notes = "") {
  return _gw(`/v1/projects/${enc(project)}/commercial-terms/decision`, {
    method: "POST",
    body: JSON.stringify({ action, notes }),
  });
}

/**
 * Apply the ``contract_terms_proposals.csv`` review lane (the PDF-only contract
 * extractor) as a DRAFT patch. Server collapses ``proposals`` to a best-guess
 * overlay; the approver then runs the accept gate. Never auto-accepts.
 */
export async function applyCommercialTermsProposals(project, body) {
  return _gw(`/v1/projects/${enc(project)}/commercial-terms/apply-proposals`, {
    method: "POST",
    body: JSON.stringify(body || {}),
  });
}

// --- render helpers ---------------------------------------------------------

const _STATUS_KIND = { accepted: "ok", superseded: "muted", draft: "warn" };

/** A small acceptance-state chip for the commercial terms (data-kind ok|warn|muted). */
export function termsStatusBadge(status) {
  const s = String(status || "draft").trim().toLowerCase();
  return el("span", {
    cls: "luxon-pill",
    text: s,
    attrs: { "data-vacc": "", "data-kind": _STATUS_KIND[s] || "muted", "data-status": s },
  });
}

// Appendix-to-Tender parameters worth surfacing, in render order.
const _PARAM_ROWS = [
  ["governing_law", "Governing law"],
  ["language", "Language"],
  ["currency", "Currency"],
  ["time_for_completion_days", "Time for completion (days)"],
  ["defects_notification_period_days", "Defects notification (days)"],
  ["advance_payment_pct", "Advance payment (%)"],
  ["retention_pct", "Retention (%)"],
  ["retention_limit_pct", "Retention limit (%)"],
  ["delay_damages_per_day", "Delay damages / day"],
  ["delay_damages_cap_pct", "Delay damages cap (%)"],
  ["performance_security_pct", "Performance security (%)"],
];

function _priorityList(priority) {
  const items = Array.isArray(priority)
    ? priority
    : String(priority || "")
        .split(/\s*>\s*/)
        .filter(Boolean);
  if (!items.length) return null;
  const ol = el("ol", { cls: "vcat-priority" });
  for (const it of items) ol.appendChild(el("li", { text: String(it) }));
  return ol;
}

/** The commercial terms card: standard, status, parameter grid + document priority. */
export function commercialTermsCard(termsObj) {
  const terms = (termsObj && termsObj.terms) || {};
  const wrap = el("div", { cls: "vcat-accreditation" });
  const head = el("div", { cls: "vcat-acc-head" }, [el("strong", { text: "Commercial standard: " })]);
  head.appendChild(
    el("span", { cls: "luxon-pill", text: termsObj?.standard_title || terms.standard_id || "—", attrs: { "data-vcat": "" } }),
  );
  head.appendChild(termsStatusBadge(terms.status));
  if (termsObj && termsObj.present === false) {
    head.appendChild(el("span", { cls: "luxon-pill", text: "no terms authored yet", attrs: { "data-vcat": "", "data-kind": "muted" } }));
  }
  wrap.appendChild(head);

  const grid = el("div", { cls: "vcat-param-grid" });
  let shown = 0;
  for (const [key, label] of _PARAM_ROWS) {
    const v = terms[key];
    if (v == null || String(v).trim() === "") continue;
    grid.appendChild(el("span", { cls: "vcat-param-k", text: label }));
    grid.appendChild(el("span", { cls: "vcat-param-v", text: String(v) }));
    shown += 1;
  }
  if (shown) wrap.appendChild(grid);

  const list = _priorityList(terms.priority_of_documents);
  if (list) {
    wrap.appendChild(el("div", { cls: "vcat-acc-subhead", text: "Priority of documents (cl. 1.5)" }));
    wrap.appendChild(list);
  }
  return wrap;
}

/** Collapsible clause-library table (the curated FIDIC taxonomy). */
export function clauseLibraryView(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const details = el("details", { cls: "vcat-form" }, [
    el("summary", { text: `FIDIC clause library (${list.length})` }),
  ]);
  if (!list.length) return details;
  const table = el("table", { cls: "vcat-table" });
  const thead = el("tr", {}, [
    el("th", { text: "Ref" }),
    el("th", { text: "Title" }),
    el("th", { text: "Group" }),
    el("th", { text: "Role" }),
  ]);
  table.appendChild(el("thead", {}, [thead]));
  const tbody = el("tbody");
  for (const r of list) {
    tbody.appendChild(
      el("tr", {}, [
        el("td", { text: String(r.ref || "") }),
        el("td", { text: String(r.title || "") }),
        el("td", { text: String(r.group || "") }),
        el("td", { text: String(r.commercial_role || "") }),
      ]),
    );
  }
  table.appendChild(tbody);
  details.appendChild(table);
  return details;
}

/** General Notes preview carrying the fidic_subclause tag (review snapshot). */
export function generalNotesPreview(rows, { limit = 20 } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const details = el("details", { cls: "vcat-form" }, [
    el("summary", { text: `General notes — FIDIC tagged (${list.length})` }),
  ]);
  if (!list.length) return details;
  const table = el("table", { cls: "vcat-table" });
  table.appendChild(
    el("thead", {}, [
      el("tr", {}, [
        el("th", { text: "Section" }),
        el("th", { text: "Note" }),
        el("th", { text: "Type" }),
        el("th", { text: "Sub-clause" }),
      ]),
    ]),
  );
  const tbody = el("tbody");
  for (const r of list.slice(0, limit)) {
    const note = String(r.note_text || "");
    tbody.appendChild(
      el("tr", {}, [
        el("td", { text: String(r.ref_section || r.category || "") }),
        el("td", { text: note.length > 90 ? `${note.slice(0, 90)}…` : note }),
        el("td", { text: String(r.qualification_type || "") }),
        el("td", {}, [
          r.fidic_subclause
            ? el("span", { cls: "luxon-pill", text: String(r.fidic_subclause), attrs: { "data-vcat": "", "data-kind": "ok" } })
            : el("span", { cls: "vcat-unlinked", text: "—" }),
        ]),
      ]),
    );
  }
  table.appendChild(tbody);
  details.appendChild(table);
  return details;
}

const _DECISIONS = [
  ["accept", "Accept", "approve"],
  ["supersede", "Supersede", "waive"],
  ["reopen", "Reopen", "waive"],
];

function _adminForm(termsObj, ctx) {
  const terms = (termsObj && termsObj.terms) || {};
  const form = el("details", { cls: "vcat-form" }, [el("summary", { text: "Manage commercial terms (admin)" })]);
  const inputs = {};
  const fields = [
    ["governing_law", "Governing law", "text"],
    ["currency", "Currency", "text"],
    ["time_for_completion_days", "Time for completion (days)", "number"],
    ["defects_notification_period_days", "Defects notification (days)", "number"],
    ["advance_payment_pct", "Advance payment (%)", "number"],
    ["retention_pct", "Retention (%)", "number"],
    ["delay_damages_per_day", "Delay damages / day", "number"],
    ["performance_security_pct", "Performance security (%)", "number"],
  ];
  for (const [key, label, type] of fields) {
    const input = el("input", { cls: "vcat-input", attrs: { type, placeholder: label } });
    if (terms[key] != null && String(terms[key]) !== "") input.value = String(terms[key]);
    inputs[key] = input;
    form.appendChild(input);
  }

  const saveBtn = el("button", { cls: "step-dec-btn", text: "Save terms", attrs: { type: "button" } });
  saveBtn.addEventListener("click", () => {
    const patch = {};
    for (const [key, , type] of fields) {
      const raw = inputs[key].value.trim();
      if (raw === "") continue;
      patch[key] = type === "number" ? Number(raw) : raw;
    }
    ctx.run(() => putCommercialTerms(ctx.project, patch), "Commercial terms saved.");
  });
  form.appendChild(saveBtn);

  // Apply the PDF-only contract-terms review lane as a DRAFT (then Accept). Only
  // shown when that lane produced rows for this publish.
  if (Array.isArray(ctx.proposalRows) && ctx.proposalRows.length) {
    const n = ctx.proposalRows.length;
    const applyBtn = el("button", {
      cls: "step-dec-btn",
      text: `Apply ${n} detected term${n === 1 ? "" : "s"} (draft)`,
      title:
        "Ingest contract_terms_proposals.csv as a DRAFT patch, then run Accept below. Never auto-accepts.",
      attrs: { type: "button" },
    });
    applyBtn.addEventListener("click", () =>
      ctx.run(
        () => applyCommercialTermsProposals(ctx.project, { proposals: ctx.proposalRows }),
        "Applied detected contract terms as draft — review, then Accept to finalise.",
      ),
    );
    form.appendChild(applyBtn);
  }

  const gate = el("div", { cls: "vcat-vendor-actions" });
  for (const [action, label, variant] of _DECISIONS) {
    const b = el("button", { cls: `step-dec-btn step-dec-btn-${variant}`, text: label, attrs: { type: "button" } });
    b.addEventListener("click", () => ctx.run(() => decideCommercialTerms(ctx.project, action), `Commercial terms: ${action}.`));
    gate.appendChild(b);
  }
  form.appendChild(gate);
  return form;
}

/** Compose the full card from already-resolved data (pure; no fetch). */
export function renderCommercialStandard(host, data, ctx = {}) {
  if (!host) return null;
  const prev = host.querySelector(`[data-card="${CARD_MARK}"]`);
  if (prev) prev.remove();
  const clauseRows = (data && data.clauseRows) || [];
  const notesRows = (data && data.notesRows) || [];
  const termsObj = (data && data.termsObj) || null;
  if (!termsObj && !clauseRows.length) {
    // Sweep 2026-09-01: the silent blank hid whether the feature was off or
    // simply empty. Say which, with the fix (golden rule 4).
    const face = el("div", {
      cls: "vcat-accreditation ea-commercial-card",
      attrs: { "data-card": CARD_MARK },
    });
    face.appendChild(el("div", { cls: "vcat-acc-subhead", text: "Commercial standard (FIDIC)" }));
    face.appendChild(
      el("p", {
        cls: "vcat-hint",
        text: data && data.flagOff
          ? tr("Commercial standard is turned off. An admin can turn it on; published CSVs still appear here.")
          : tr("No commercial terms yet — Request reprocess on a bid with contract documents, or an admin seeds the standard."),
      }),
    );
    face.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
    host.appendChild(face);
    return face;
  }

  const card = el("div", {
    cls: "vcat-accreditation ea-commercial-card",
    attrs: { "data-card": CARD_MARK },
  });
  card.appendChild(el("div", { cls: "vcat-acc-subhead", text: "Commercial standard (FIDIC)" }));
  if (termsObj) card.appendChild(commercialTermsCard(termsObj));
  card.appendChild(clauseLibraryView(clauseRows));
  if (notesRows.length) card.appendChild(generalNotesPreview(notesRows));
  if (ctx.canAdmin && ctx.project) card.appendChild(_adminForm(termsObj, ctx));
  host.appendChild(card);
  return card;
}

async function _fetchCsvRows(url) {
  if (!url) return [];
  try {
    const r = await fetchWithDeadline(url, { mode: "cors", cache: "no-store" });
    if (!r.ok) return [];
    return parseDelimited(await r.text(), { maxRows: 5000 }).rows || [];
  } catch {
    return [];
  }
}

/**
 * Fetch (gateway first, publish CSV fallback) and render the card into ``host``.
 * Thrown fetch paints a fail face (not a silent blank). ``ctx`` = { project,
 * canAdmin, urls, onNotify }.
 */
export async function mountCommercialStandard(host, ctx = {}) {
  if (!host) return;
  const urls = ctx.urls || {};
  const run = async (fn, okMsg) => {
    try {
      await fn();
      if (typeof ctx.onNotify === "function") ctx.onNotify("info", okMsg);
      await mountCommercialStandard(host, ctx);
    } catch (e) {
      if (typeof ctx.onNotify === "function") ctx.onNotify("error", e?.message || String(e));
    }
  };
  const renderCtx = { project: ctx.project || "", canAdmin: Boolean(ctx.canAdmin), run };

  try {
    let clauseRows = [];
    let termsObj = null;
    let flagOff = false;
    let loadError = null;

    // 1) live gateway (flag-gated). Standards is global; terms is per-project.
    const standards = await getCommercialStandards().catch((e) => {
      if (String(e?.message || "").includes("HTTP 404")) {
        flagOff = true;
        return null;
      }
      loadError = e;
      return null;
    });
    if (standards) {
      clauseRows = standards.clause_library || [];
      if (ctx.project) {
        const tp = await getCommercialTerms(ctx.project).catch(() => null);
        if (tp) {
          termsObj = { terms: tp.terms || {}, standard_title: tp.standard_title || "", present: tp.present };
          if (Array.isArray(tp.clause_library) && tp.clause_library.length) clauseRows = tp.clause_library;
        }
      }
    }

    // 2) publish CSV fallback when the gateway gave us nothing.
    if (!clauseRows.length) clauseRows = await _fetchCsvRows(urls.fidicClauseLibraryCsv);
    if (!termsObj) {
      const termRows = await _fetchCsvRows(urls.commercialTermsCsv);
      if (termRows.length) {
        termsObj = { terms: termRows[0], standard_title: termRows[0].standard_title || "", present: true };
      }
    }

    if (loadError && !clauseRows.length && !termsObj) {
      throw loadError;
    }
    const notesRows = await _fetchCsvRows(urls.generalNotesCsv);
    // Contract-terms review lane drives the admin "Apply detected terms" gate.
    // Derive its URL as a sibling of the publish CSVs already in `urls` (no new
    // manifest key needed). Only admins act on it, so only fetch for them.
    if (renderCtx.canAdmin && renderCtx.project) {
      renderCtx.proposalRows = await _fetchCsvRows(
        laneArtifactUrl(urls, "contractTermsProposalsCsv", "contract_terms_proposals.csv"),
      );
    }
    renderCommercialStandard(host, { clauseRows, termsObj, notesRows, flagOff }, renderCtx);
    // The four advisory review lanes (contract / takeoff / sustainability / RCD)
    // + readiness, mounted below the commercial card. This is the one non-frozen
    // hook into the Governance host (ea_panel.js / main.js are budget-frozen).
    void mountBidReviewLanes(host, { urls });
  } catch (e) {
    const face = el("div", {
      cls: "vcat-accreditation ea-commercial-card",
      attrs: { "data-card": CARD_MARK },
    });
    face.appendChild(el("div", { cls: "vcat-acc-subhead", text: "Commercial standard (FIDIC)" }));
    const line = el("p", { cls: "vcat-hint" });
    paintFailStatus(line, tr("Could not load commercial terms"), e);
    face.appendChild(line);
    host.appendChild(face);
  }
}
