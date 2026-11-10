/**
 * Reference Condition Data (RCD) drawer panel — the project's design baseline,
 * promoted to a first-class, locatable surface in EVERY shell.
 *
 * Until now the RCD only rendered as a read-only card inside the spine shell
 * (an opt-in cohort), so classic-shell operators had no way to "locate and
 * manage RCDs". This panel fixes that: it lives in the Understand group of the
 * Menu, reads the SAME live `rcdDescriptor` store the spine card uses (set from
 * `manifest.viewer.rcd` on every publish), and renders the full baseline —
 * status, constraint groups, the fabrication limits it retunes, the reference
 * model, and assumptions awaiting review.
 *
 * It is read-only by design (the RCD ingest/version pipeline is owned by the
 * backend), but it is never a dead end: it carries pathways to Versions (where
 * a baseline rides in with a publish), Document Control (drawing status &
 * history) and Decision Space (the decisions this baseline grounds).
 */

import { rcdDescriptor as _rcdStore, setRcd, dfmaState } from "./state/stores.js";
import { rcdGroundingText, rcdFootLabels, RCD_PARAM_GROUPS, rcdStatusPaintKey } from "./rcd_model.js";
import { pathwayButton } from "./pathway_button.js";
import { attachClimbStrip } from "./climb_strip.js";
import { showNextStep } from "./next_steps/index.js";
import { paintSignedInLoadFailure } from "./gateway_connect_reason.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { bidScopedFetch, noteOpenBid } from "./bid_scoped_fetch.js";
import { mountRcdSiteInstanceForm } from "./rcd_site_form.js";
import { mountRcdRegisterBridge } from "./rcd_register_bridge.js";
import {
  checkTerminationContracts,
  formatTerminationContractLine,
} from "./rcd_termination_contract.js";
import { isSosPatternGreen } from "./sos_doctrine.js";
import { tr } from "./i18n.js";
import { appendWorkDoor } from "./door_has_work.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";
import { explainAction } from "./action_explain.js";
import { fffWipEmptyPathwayHint } from "./platform_fff_wip.js";
import {
  resolveBidSlugFromPrefix,
  resolveProjectSlugFromPrefix,
} from "./project_slug.js";
import { pullOpenedBidRcd } from "./rcd_view_guard.js";
import { appendRcdBidContext } from "./rcd_identity_face.js";
import { mountPatternClimbStrip } from "./pattern_climb_handoff.js";
import { appendRcdHowTo, appendRcdScrapePathways, openRcdIngestForm } from "./rcd_proposal_apply.js";
import { appendRcdEmptyHonesty, RCD_EMPTY_NO_PROPOSALS_LINE } from "./rcd_empty_honesty.js";
import { appendRcdDraftTable } from "./rcd_draft_table.js";
import { mountRcdVacuumReceipt } from "./rcd_vacuum_receipt.js";
import { installRcdUnderstandRehost } from "./rcd_understand_rehost.js";
import { subscribeBidContext } from "./state/bid_sync.js";

const RCD_GROUP_IDS = RCD_PARAM_GROUPS.map((g) => g.id);

/** Project slug for ONM/RCD packages + ACL (flat MDCC → mdcc, not run-id). */
function slugFromPrefix(prefix) {
  return resolveProjectSlugFromPrefix(prefix);
}

/** Bid slug (`_legacy` under flat run-id prefixes). */
function bidFromPrefix(prefix) {
  return resolveBidSlugFromPrefix(prefix);
}

/**
 * POST field learnings (loop phase 6) to the gateway, which propagates them
 * into the RCD baseline. Throws with a readable message on failure; a 404
 * means the feature flag is off, surfaced as its own message.
 */
export async function recordFieldLearnings(project, bid, payload) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error(tr("Connect a gateway in Settings first."));
  const base = auth.gatewayUrl.replace(/\/+$/, "");
  const url = `${base}/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/field-learnings`;
  const r = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (r.status === 404) {
    throw new Error(tr("Field learning is not enabled on this gateway yet."));
  }
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

/**
 * POST an RCD package to the gateway ingest route, returning the fresh
 * descriptor the backend echoes. Throws with a readable message on failure.
 */
export async function ingestRcdPackage(payload) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error(tr("Connect a gateway in Settings first."));
  const url = auth.gatewayUrl.replace(/\/+$/, "") + "/v1/rcd/ingest";
  const r = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

/**
 * Reconstruct an ingest payload from a picked set of RCD files. Recognizes
 * `rcd_manifest.json`, `csv/rcd_<group>.csv`, and `audit/rcd_assumptions.jsonl`.
 * The form's version/status win over the manifest file so the admin's explicit
 * choice is authoritative.
 */
export async function buildIngestPayloadFromFiles(files, { version, approvalStatus } = {}) {
  const csv = {};
  let manifest = {};
  let assumptions = null;
  const list = files ? Array.from(files) : [];
  for (const file of list) {
    const name = String(file.name || "");
    let text = "";
    try {
      text = await file.text();
    } catch {
      continue;
    }
    if (name === "rcd_manifest.json") {
      try {
        manifest = JSON.parse(text) || {};
      } catch {
        /* ignore a malformed manifest file; the form still sets version/status */
      }
      continue;
    }
    const csvMatch = name.match(/^rcd_([a-z_]+)\.csv$/i);
    if (csvMatch && RCD_GROUP_IDS.includes(csvMatch[1])) {
      csv[csvMatch[1]] = text;
      continue;
    }
    if (name === "rcd_assumptions.jsonl") {
      assumptions = text
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          try {
            return JSON.parse(l);
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    }
  }
  const finalManifest = { ...manifest };
  if (version) finalManifest.version = version;
  finalManifest.approvalStatus = approvalStatus || finalManifest.approvalStatus || "draft";
  const payload = { manifest: finalManifest };
  if (Object.keys(csv).length) payload.csv = csv;
  if (assumptions && assumptions.length) payload.assumptions = assumptions;
  return payload;
}

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

const STATUS_CLASS = Object.freeze({
  approved: "rcd-status--approved",
  approved_hollow: "rcd-status--draft",
  draft_hollow: "rcd-status--draft",
  draft: "rcd-status--draft",
  superseded: "rcd-status--superseded",
});

// The real ingest/update procedure (REFERENCE_CONDITION_DATA.md §5, §8 + the
// shipped backend in rcd_baseline.py). Kept as discrete strings so each step
// translates cleanly and the panel answers "how do I get a baseline in / change
// it" without pretending the viewer itself writes the baseline.
// Plain-language "what this status means for you" — turns a bare word
// (approved/draft/…) into the consequence an engineer actually cares about.
const STATUS_MEANING = Object.freeze({
  approved:
    "Grounding the runtime — its fabrication limits are active. This status was recorded by a person at ingest; the platform never approves a baseline on its own.",
  approved_hollow:
    "Approved, but the tables are empty. A person recorded this status. Next: fill the tables so the limits can apply.",
  draft_hollow:
    "Draft, and the tables are empty. Next: fill the tables, then approve.",
  draft: "Present but not approved — it is not grounding the runtime yet.",
  superseded: "Replaced by a newer version — kept for audit.",
  none: "No baseline yet — guidance runs on live posture only.",
});

/** A small external-link button that opens a URL in a new tab (best-effort). */
function externalLink(label, url) {
  const btn = el("button", { cls: "rcd-ref-link", text: label });
  btn.type = "button";
  btn.addEventListener("click", () => {
    try {
      window.open(url, "_blank", "noopener");
    } catch {
      /* best-effort */
    }
  });
  return btn;
}

/**
 * Mount the RCD panel.
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLButtonElement} [opts.toggleBtn]
 * @param {{ get: () => any, subscribe: (fn: (v:any)=>void) => (()=>void) }} [opts.rcdStore]
 * @returns {{ open(): void, refresh(): void, unmount(): void }}
 */
export function mountRcdPanel(opts = {}) {
  const { panelEl, toggleBtn } = opts;
  const rcdStore = opts.rcdStore || _rcdStore;
  const hasRole = typeof opts.hasRole === "function" ? opts.hasRole : () => false;
  const getActivePrefix =
    typeof opts.getActivePrefix === "function" ? opts.getActivePrefix : () => "";
  const ingest = typeof opts.ingest === "function" ? opts.ingest : ingestRcdPackage;
  const recordLearnings =
    typeof opts.recordLearnings === "function" ? opts.recordLearnings : recordFieldLearnings;
  if (!panelEl) return { open() {}, refresh() {}, unmount() {} };

  // Carries a one-shot success message across the store-driven re-render that
  // follows a successful ingest (setRcd re-renders the whole panel).
  let pendingNotice = "";

  function ingestField(labelText, control) {
    const wrap = el("label", { cls: "rcd-ingest-field" });
    wrap.appendChild(el("span", { cls: "rcd-ingest-label", text: labelText }));
    wrap.appendChild(control);
    return wrap;
  }

  /** Admin-only: author/replace the baseline straight from the window. */
  function appendIngestForm(parent) {
    const details = el("details", { cls: "rcd-ingest" });
    const summary = document.createElement("summary");
    summary.textContent = tr("Ingest or update baseline (operator)");
    details.appendChild(summary);

    const projInput = document.createElement("input");
    projInput.type = "text";
    projInput.value = slugFromPrefix(getActivePrefix());
    projInput.placeholder = "project-slug";

    const verInput = document.createElement("input");
    verInput.type = "text";
    try {
      verInput.value = new Date().toISOString();
    } catch {
      verInput.value = "";
    }

    const statusSel = document.createElement("select");
    for (const v of ["draft", "approved", "superseded"]) {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = tr(v);
      statusSel.appendChild(o);
    }

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.multiple = true;

    const status = el("p", { cls: "rcd-ingest-status" });
    const saveBtn = el("button", { cls: "rcd-ingest-save", text: tr("Save baseline") });
    saveBtn.type = "button";
    saveBtn.title = explainAction("rcd_save_baseline");

    saveBtn.addEventListener("click", async () => {
      const project = projInput.value.trim();
      if (!project) {
        showNextStep(status, {
          id: "open_bid_first",
          message: tr("Open a bid first — no bid is open."),
        });
        return;
      }
      saveBtn.disabled = true;
      status.textContent = tr("Saving…");
      try {
        const payload = await buildIngestPayloadFromFiles(fileInput.files, {
          version: verInput.value.trim(),
          approvalStatus: statusSel.value,
        });
        payload.project_slug = project;
        const res = await ingest(payload);
        const descriptor = res && res.descriptor ? res.descriptor : null;
        if (descriptor && Object.keys(descriptor).length) {
          pendingNotice = tr("Baseline saved.");
          setRcd(descriptor); // re-renders the panel with the fresh baseline
        } else {
          status.textContent = tr("Saved, but no baseline signal was returned.");
        }
      } catch (e) {
        const msg = (e && e.message) || tr("Couldn't save. Check your connection and try again.");
        void import("./viewer_failures.js").then((m) => m.reportViewerFailure({ surface: "save", reason: "Couldn't save" })).catch(() => {}); // §28 R1
        if (/connect|not configured|settings first/i.test(msg)) {
          showNextStep(status, { id: "not_connected", message: msg });
          status.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
        } else {
          paintSignedInLoadFailure(status, e, () => saveBtn.click());
        }
      } finally {
        saveBtn.disabled = false;
      }
    });

    const form = el("div", { cls: "rcd-ingest-form" }, [
      ingestField(tr("Project"), projInput),
      ingestField(tr("Version"), verInput),
      ingestField(tr("Approval status"), statusSel),
      ingestField(tr("Attach design-intent files (optional)"), fileInput),
      saveBtn,
      status,
    ]);
    details.appendChild(form);

    details.appendChild(
      el("p", {
        cls: "rcd-ingest-hint",
        text: tr(
          "Attach the design-intent manifest and its CSV files to load the full package, or set the version and status above to record an approval. It is saved to the project baseline.",
        ),
      }),
    );

    if (pendingNotice) {
      status.textContent = pendingNotice;
      pendingNotice = "";
    }
    parent.appendChild(details);
  }

  /** Approver-only: record a field/manufacturing discovery back into RCD —
   * the live mouth of loop phase 6 (field learning → updated baseline). */
  function appendFieldLearningForm(parent) {
    const details = el("details", { cls: "rcd-ingest rcd-field-learning" });
    const summary = document.createElement("summary");
    summary.textContent = tr("Record field learning (operator)");
    details.appendChild(summary);

    const typeSel = document.createElement("select");
    for (const [v, label] of [
      ["constraint_violation", "Constraint violation"],
      ["typical_layout_update", "Typical layout update"],
    ]) {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = tr(label);
      typeSel.appendChild(o);
    }

    const descInput = document.createElement("input");
    descInput.type = "text";
    descInput.placeholder = tr("What was discovered in the field or factory?");

    const sourceSel = document.createElement("select");
    for (const v of ["field", "factory", "rfi", "supplier"]) {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = tr(v);
      sourceSel.appendChild(o);
    }

    const status = el("p", { cls: "rcd-ingest-status" });
    const sendBtn = el("button", { cls: "rcd-ingest-save", text: tr("Record learning") });
    sendBtn.type = "button";

    sendBtn.addEventListener("click", async () => {
      const description = descInput.value.trim();
      if (!description) {
        status.textContent = tr("Describe the discovery first.");
        return;
      }
      const prefix = getActivePrefix();
      const project = slugFromPrefix(prefix);
      const bid = bidFromPrefix(prefix);
      if (!project || !bid) {
        showNextStep(status, {
          id: "open_bid_first",
          message: tr(
            "Open a bid snapshot first — the learning is recorded against it.",
          ),
        });
        return;
      }
      sendBtn.disabled = true;
      status.textContent = tr("Recording…");
      try {
        const res = await recordLearnings(project, bid, {
          source: sourceSel.value,
          learnings: [{ type: typeSel.value, description }],
        });
        status.textContent = tr("Recorded in the field-learning log. It informs the next baseline. It does not approve or replace the live list.");
        descInput.value = "";
        void res;
      } catch (e) {
        const msg = (e && e.message) || tr("Couldn't record this. Try again.");
        if (/connect|not configured|settings first/i.test(msg)) {
          showNextStep(status, { id: "not_connected", message: msg });
        } else {
          paintSignedInLoadFailure(status, e, () => sendBtn.click());
        }
      } finally {
        sendBtn.disabled = false;
      }
    });

    const form = el("div", { cls: "rcd-ingest-form" }, [
      ingestField(tr("Learning type"), typeSel),
      ingestField(tr("Description"), descInput),
      ingestField(tr("Source"), sourceSel),
      sendBtn,
      status,
    ]);
    details.appendChild(form);
    details.appendChild(
      el("p", {
        cls: "rcd-ingest-hint",
        text: tr(
          "The discovery is saved into the baseline so the next layout starts from it.",
        ),
      }),
    );
    parent.appendChild(details);
  }

  function render(rcd) {
    panelEl.innerHTML = "";
    const present = Boolean(rcd && rcd.present);

    panelEl.appendChild(el("h4", { text: tr("Reference Conditions (RCD)") }));
    appendRcdBidContext(panelEl, rcd, el);
    panelEl.appendChild(
      el("p", {
        cls: "rcd-subtitle",
        text: tr(
          "This list is the design intent and the site conditions for this bid. Later updates stay on the same list.",
        ),
      }),
    );
    mountPatternClimbStrip(panelEl, { current: "rcd" });
    // Harness map S7: the bid's climb note (render rebuilds panelEl, so the
    // strip re-mounts per render and refreshes itself).
    attachClimbStrip({ host: panelEl, getPrefix: getActivePrefix }).refresh();
    // CAD references (RCD¹) ↔ STEP/FIT (RCD²) — Master Drawing & Model Register.
    // Rows derive from this baseline + the live SOS reading; no invented status.
    let sosLadderNow = null;
    try { sosLadderNow = dfmaState.get()?.sosLadder || null; } catch { /* optional */ }
    mountRcdRegisterBridge(panelEl, { pathwayButton, rcd, sosLadder: sosLadderNow });

    const statusKey = rcdStatusPaintKey(rcd);
    const statusLabel = present ? rcd.status || "unversioned" : "none ingested";
    const head = el("div", { cls: "rcd-head" });
    head.appendChild(
      el("span", {
        cls: `rcd-status ${STATUS_CLASS[statusKey] || "rcd-status--none"}`,
        text: tr(statusLabel),
      }),
    );
    panelEl.appendChild(head);
    const meaningKey = present ? (STATUS_MEANING[statusKey] ? statusKey : "draft") : "none";
    panelEl.appendChild(el("p", { cls: "rcd-meaning", text: tr(STATUS_MEANING[meaningKey]) }));
    panelEl.appendChild(el("p", { cls: "rcd-ground", text: rcdGroundingText(rcd) }));
    // Vacuum receipt — what Process filled vs what stays authored (field UAT D3b/D3c).
    void mountRcdVacuumReceipt(panelEl, { prefix: getActivePrefix() || "", pathwayButton });

    if (present) {
      panelEl.appendChild(el("div", { cls: "rcd-section-title", text: tr("Baseline parameters") }));
      const list = el("ul", { cls: "rcd-params" });
      for (const param of rcd.params) {
        const li = el("li", {
          cls: param.count > 0 ? "rcd-param" : "rcd-param rcd-param--empty",
        });
        // p.label is a fixed catalogue label; tr() translates it at runtime when
        // a FIL entry exists (added in lockstep), else it shows the English key.
        li.appendChild(el("span", { cls: "rcd-param-label", text: tr(param.label) }));
        li.appendChild(el("span", { cls: "rcd-param-count", text: String(param.count) }));
        list.appendChild(li);
      }
      panelEl.appendChild(list);
      if (Array.isArray(rcd.paramRows) && rcd.paramRows.length) {
        appendRcdDraftTable(panelEl, { el, tr, rows: rcd.paramRows, prefix: getActivePrefix() });
      }

      if (statusKey === "approved_hollow" || statusKey === "draft_hollow") {
        const hollow = el("div", { cls: "rcd-pathways" });
        hollow.dataset.rcdHollow = "1";
        appendRcdEmptyHonesty({ host: hollow, el, pathwayButton, tr });
        appendRcdScrapePathways({
          host: hollow,
          el,
          pathwayButton,
          tr,
          hasOperator: hasRole("operator"),
          autoApply: true,
          bidReviewPrimary: false,
          manifestUrl: rcd?.manifestUrl || "",
          getPrefix: getActivePrefix,
          onIngestClick: () => openRcdIngestForm(panelEl),
        });
        panelEl.appendChild(hollow);
      }

      // RCD² = tabular place family STEP for every site instance (terminations).
      panelEl.appendChild(el("div", { cls: "rcd-section-title", text: tr("Site rows") }));
      const si = rcd && rcd.siteInstances && typeof rcd.siteInstances === "object" ? rcd.siteInstances : null;
      const siCount = si && Number.isFinite(Number(si.count)) ? Number(si.count) : 0;
      const siReady =
        si && Number.isFinite(Number(si.readyCount ?? si.ready_count))
          ? Number(si.readyCount ?? si.ready_count)
          : 0;
      const siAuthored = Boolean(si?.authored);
      const siAllReady = Boolean(si?.ready) || (siCount > 0 && siReady === siCount);
      panelEl.appendChild(
        el("p", {
          cls: "rcd-meaning",
          text: siAllReady
            ? tr("Every site row has a family, a layout, a count, and ceiling, wall, or floor (or na and a reason).")
            : siAuthored
              ? tr(
                  "Some site rows are not ready. Next: fill ceiling, wall, and floor. A naming-list seed is not a finished row.",
                )
              : tr(
                  "Each site row is a layout, a count, and ceiling, wall, or floor. The naming list seeds the rows. Next: fill those cells here.",
                ),
        }),
      );
      panelEl.appendChild(
        el("p", {
          cls: "rcd-ground",
          text: si?.present
            ? tr("Ready {ready}/{total} site instance row(s)")
                .replace("{ready}", String(siReady))
                .replace("{total}", String(siCount))
            : `${tr("Site instance rows")}: 0 (${tr("No site rows yet. Next: bind a family on the naming list.")})`,
        }),
      );
      // Terminations as interface contracts: individually-ready rows can still
      // disagree (same family × layout terminating two ways). Authored rows only.
      const contract = checkTerminationContracts(Array.isArray(si?.rows) ? si.rows : []);
      if (contract.count) {
        panelEl.appendChild(
          el("p", {
            cls: contract.contractsClean ? "rcd-ground" : "rcd-meaning",
            text: formatTerminationContractLine(contract),
          }),
        );
        if (contract.issues.length) {
          const issueList = el("ul", { cls: "rcd-params" });
          issueList.dataset.terminationIssues = String(contract.issues.length);
          for (const issue of contract.issues.slice(0, 4)) {
            issueList.appendChild(el("li", { cls: "rcd-param rcd-param--empty", text: issue.message }));
          }
          panelEl.appendChild(issueList);
        }
      }

      const rcd2Path = el("div", { cls: "rcd-pathways" });
      let patternGreen = false;
      try { patternGreen = isSosPatternGreen(dfmaState.get()?.sosLadder); } catch { /* optional */ }
      if (patternGreen) {
        rcd2Path.appendChild(pathwayButton(tr("Open the naming list →"), { id: "onm" }));
        rcd2Path.appendChild(
          pathwayButton(tr(fffWipEmptyPathwayHint()?.label || "Clear unfinished work on Platform Command →"), {
            id: "manufacturing",
          }),
        );
      } else {
        rcd2Path.appendChild(pathwayButton("Finish pattern first → Loop Monitor", { id: "loop_monitor" }));
        rcd2Path.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
      }
      panelEl.appendChild(rcd2Path);

      if (hasRole("operator")) {
        const slug = slugFromPrefix(getActivePrefix() || "");
        const formHost = el("div", { cls: "rcd-site-form-host" });
        panelEl.appendChild(formHost);
        mountRcdSiteInstanceForm({
          parent: formHost,
          projectSlug: slug,
          rows: Array.isArray(si?.rows) ? si.rows : [],
          paramRows: Array.isArray(rcd?.paramRows) ? rcd.paramRows : [], // D2: finish-schedule reading beside the form
          onSaved: (data) => {
            if (data?.descriptor) setRcd(data.descriptor);
            else pullLiveRcd();
          },
        });
      } else {
        panelEl.appendChild(
          el("p", {
            cls: "rcd-ingest-hint",
            text: tr(
              "An operator has to fill the site rows. Next: sign in with an MDCC account that has operator access on this project.",
            ),
          }),
        );
        const rolePath = el("div", { cls: "rcd-pathways" });
        rolePath.appendChild(pathwayButton("Open Chat settings →", { id: "chat" }));
        rolePath.appendChild(pathwayButton("Open Help →", { id: "help" }));
        panelEl.appendChild(rolePath);
      }

      if (rcd.totalFabricationOverrides > 0) {
        panelEl.appendChild(
          el("div", { cls: "rcd-section-title", text: tr("Fabrication limits retuned") }),
        );
        const fab = el("div", { cls: "rcd-fab" });
        for (const [name, bound] of Object.entries(rcd.fabricationOverrides)) {
          fab.appendChild(el("span", { cls: "luxon-pill", text: `${name}: ${bound}` }));
        }
        panelEl.appendChild(fab);
      }

      // RS-1: structured reference geometry the baseline carries (STEP -> the
      // RCD->STEP target, or the legacy IFC shell) — the runtime's source for the
      // reference scene. Surfaced as a chip (kind + RCD version); the open-link
      // below stays the IFC deep-link until a STEP serving URL lands (RS-2).
      const refGeom = rcd.referenceGeometry;
      if (refGeom && refGeom.present) {
        panelEl.appendChild(el("div", { cls: "rcd-section-title", text: tr("Reference geometry") }));
        const geomRow = el("div", { cls: "rcd-fab" });
        const kindLabel = String(refGeom.kind || "").toUpperCase() || "—";
        geomRow.appendChild(
          el("span", {
            cls: "luxon-pill",
            text: refGeom.rcdVersion ? `${kindLabel} · ${refGeom.rcdVersion}` : kindLabel,
            title: refGeom.relPath || "",
          }),
        );
        panelEl.appendChild(geomRow);
      }

      // Real deep-links into the copy-forwarded baseline (emitted by the
      // backend when a publish has a public base) — open the ACTUAL manifest
      // (version, checksums, CSV list) and reference model, not just counts.
      const links = el("div", { cls: "rcd-links" });
      if (rcd.manifestUrl) links.appendChild(externalLink(tr("Open the design-intent file"), rcd.manifestUrl));
      if (rcd.referenceModelUrl) {
        links.appendChild(externalLink(tr("Open reference model"), rcd.referenceModelUrl));
      }
      if (links.childNodes.length) panelEl.appendChild(links);

      const footLabels = rcdFootLabels(rcd);
      if (footLabels.length) {
        const foot = el("div", { cls: "rcd-foot" });
        for (const label of footLabels) foot.appendChild(el("span", { text: label }));
        panelEl.appendChild(foot);
      }
    } else {
      panelEl.appendChild(
        el("p", {
          cls: "rcd-empty",
          text: rcd?.evidence?.line || tr(RCD_EMPTY_NO_PROPOSALS_LINE),
        }),
      );
      // Lead with Process draft / filled table — not the blank RCD² form.
      const emptyPath = el("div", { cls: "rcd-pathways" });
      emptyPath.dataset.rcdEmptyScrape = "1";
      appendRcdScrapePathways({
        host: emptyPath,
        el,
        pathwayButton,
        tr,
        hasOperator: hasRole("operator"),
        autoApply: true,
        bidReviewPrimary: false,
        manifestUrl: rcd?.manifestUrl || "",
        getPrefix: getActivePrefix,
        onIngestClick: () => openRcdIngestForm(panelEl),
      });
      panelEl.appendChild(emptyPath);
      // RCD² is seeded by ONM bind and lives independently of the baseline
      // publish — never hide seeded rows behind a missing RCD¹ (field UAT:
      // ONM said "rows ready — open RCD" and RCD showed nothing). Blank
      // C/W/F inputs stay off until a seeded row exists.
      const siHost = el("div", { cls: "rcd-site-form-host" });
      siHost.dataset.rcd2NoBaseline = "1";
      panelEl.appendChild(siHost);
      void _mountSiteInstancesWithoutBaseline(siHost);
    }

    // Always answer "how do I get a baseline in / update it" — most useful in
    // the empty state, still handy when one is present (to publish a new version).
    appendRcdHowTo(panelEl, el, tr);

    // Runtime authorship: operators get the in-browser ingest/update form.
    // Approver stays for PO confirm / STEP sign-off; SOS writes are operator.
    if (hasRole("operator")) {
      appendIngestForm(panelEl);
      appendFieldLearningForm(panelEl);
    }

    // Never a dead end: always carry the paths the baseline relates to.
    const pathways = el("div", { cls: "rcd-pathways" });
    const fffHint = fffWipEmptyPathwayHint();
    if (fffHint) {
      pathways.appendChild(
        pathwayButton(tr(fffHint.label), fffHint.payload, {
          next: true,
          primary: true,
        }),
      );
    }
    const openedBid = snapshotAlreadyOpen();
    pathways.appendChild(pathwayButton(tr(openedBid ? "Open Decision Space →" : "Request reprocess / Open in Versions →"), { id: openedBid ? "decision_space" : "versions" }));
    pathways.appendChild(
      pathwayButton(tr("Open Loop Monitor →"), { id: "loop_monitor" }),
    );
    pathways.appendChild(pathwayButton(tr("Open the naming list (ONM) →"), { id: "onm" }));
    pathways.appendChild(
      pathwayButton(tr("Do this: Create draft in Withdraw → Approve"), { id: "withdraw" }, {
        next: !fffHint,
        primary: !fffHint,
      }),
    );
    appendWorkDoor(pathways, "docs", "Open Document Control →");
    pathways.appendChild(pathwayButton("Open Decision Space →", { id: "decision_space" }));
    panelEl.appendChild(pathways);
  }

  function paintSiteInstanceFail(host, { configured = true, err = null } = {}) {
    if (!host) return;
    if (!configured) {
      showNextStep(host, { id: "not_connected" });
      host.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
      return;
    }
    paintSignedInLoadFailure(
      host,
      err || new Error(tr("Could not load the site rows. Next: open the naming list, or open Help.")),
      () => {
        void _mountSiteInstancesWithoutBaseline(host);
      },
    );
  }

  async function _mountSiteInstancesWithoutBaseline(host) {
    const slug = slugFromPrefix(getActivePrefix() || "");
    if (!slug || !host?.isConnected) return;
    let si = null;
    try {
      const auth = await resolveGatewayAuth();
      if (!auth.configured) {
        paintSiteInstanceFail(host, { configured: false });
        return;
      }
      const base = auth.gatewayUrl.replace(/\/+$/, "");
      const r = await fetchWithDeadline(
        `${base}/v1/rcd/site-instances?project=${encodeURIComponent(slug)}`,
        { mode: "cors", cache: "no-store", headers: { Authorization: auth.authorization } },
      );
      if (!r.ok) {
        paintSiteInstanceFail(host, { configured: true, err: new Error(`HTTP ${r.status}`) });
        return;
      }
      const data = await r.json();
      si = data?.siteInstances && typeof data.siteInstances === "object" ? data.siteInstances : null;
    } catch {
      paintSiteInstanceFail(host, { configured: true });
      return;
    }
    const rows = Array.isArray(si?.rows) ? si.rows : [];
    if (!rows.length && !hasRole("operator")) return;
    if (!host.isConnected) return;
    host.appendChild(el("div", { cls: "rcd-section-title", text: tr("Site rows") + (si?.not_synced ? ` · ${tr("not synced ({code})").replace("{code}", si.not_synced)}` : "") }));
    host.appendChild(
      el("p", {
        cls: "rcd-meaning",
        text: tr(
          "The naming list fills this table. It does not need the bid baseline. Next: fill ceiling, wall, and floor here. Publish the baseline separately.",
        ),
      }),
    );
    if (hasRole("operator") && rows.length) {
      mountRcdSiteInstanceForm({
        parent: host,
        projectSlug: slug,
        rows,
        onSaved: (data) => {
          if (data?.descriptor) setRcd(data.descriptor);
          else pullLiveRcd();
        },
      });
    } else if (hasRole("operator")) {
      host.appendChild(
        el("p", {
          cls: "rcd-ingest-hint",
          text: tr(
            "No site rows yet. Next: bind a family on the naming list to seed layouts. Pick a layout. Do not type a room grid.",
          ),
        }),
      );
      const seedPath = el("div", { cls: "rcd-pathways" });
      seedPath.appendChild(pathwayButton(tr("Open the naming list →"), { id: "onm" }, { primary: true }));
      host.appendChild(seedPath);
    } else if (rows.length) {
      host.appendChild(
        el("p", {
          cls: "rcd-ground",
          text: tr("Ready {ready}/{total} site instance row(s)")
            .replace("{ready}", String(Number(si?.ready_count ?? si?.readyCount) || 0))
            .replace("{total}", String(rows.length)),
        }),
      );
    }
  }

  let _rcdPull = 0;
  async function pullLiveRcd() {
    const gen = ++_rcdPull;
    const prefix = String(getActivePrefix() || "").trim();
    const liveBid = () => String(getActivePrefix() || "").trim();
    noteOpenBid(liveBid);
    try {
      const result = await pullOpenedBidRcd({
        prefix,
        slug: slugFromPrefix(prefix),
        fetchImpl: (url, init) => bidScopedFetch(url, init || {}, liveBid),
        resolveAuth: resolveGatewayAuth,
        stillCurrent: () => gen === _rcdPull,
        current: rcdStore.get ? rcdStore.get() : null,
      });
      if (!result || gen !== _rcdPull || result.action === "keep") return;
      setRcd(result.descriptor);
    } catch {
      /* live pull is best-effort; store/manifest still render */
    }
  }

  render(rcdStore.get ? rcdStore.get() : null);
  const rehost = installRcdUnderstandRehost(panelEl);
  let unsub = null;
  try {
    unsub = rcdStore.subscribe((rcd) => render(rcd));
  } catch {
    /* store is best-effort; the manual refresh() still works */
  }

  toggleBtn?.addEventListener("click", () => {
    panelEl.classList.toggle("visible");
    if (panelEl.classList.contains("visible")) {
      render(rcdStore.get ? rcdStore.get() : null);
      pullLiveRcd();
    }
  });

  subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh() {
      render(rcdStore.get ? rcdStore.get() : null);
      pullLiveRcd();
    },
    also: ["decision:row_added", "ingest:row_added"],
  });

  return {
    open() {
      panelEl.classList.add("visible");
      render(rcdStore.get ? rcdStore.get() : null);
      pullLiveRcd();
    },
    refresh() {
      render(rcdStore.get ? rcdStore.get() : null);
      pullLiveRcd();
    },
    unmount() {
      try {
        rehost?.dispose?.();
      } catch {
        /* ignore */
      }
      try {
        unsub?.();
      } catch {
        /* ignore */
      }
    },
  };
}
