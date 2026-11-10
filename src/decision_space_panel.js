/** Decision Space panel. The gateway authorizes every transition; this file only paints. */

import { postDecisionTransition } from "./decision_space_transition.js";
import { truthChip } from "./truth_chip.js";
import { paintPrecedentBadge } from "./decision_space_precedent_badge.js";
import { paintLegendDecode } from "./decision_space_legend.js";
import { paintDecisionGroups } from "./decision_groups_panel.js";
import { onSettingsChange } from "./gateway_settings.js";
import { gatewayFetch } from "./gateway/client.js";
import { bidScopedFetch, isBidMoved, noteOpenBid } from "./bid_scoped_fetch.js";
import { keyForRetryableWrite, settleRetryableWrite } from "./idempotency_header.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { followPanelBidEvents } from "./panel_bid_events.js";
import { pathwayButton } from "./pathway_button.js";
import { paintFailStatus } from "./status_pathway.js";
import { makeConfirmFactoryPackHandler } from "./reference_scene_confirm.js";
import { renderReferenceScenes } from "./reference_scene_ui.js";
import { mountDiagnosticsDrawer } from "./decision_space_diagnostics_drawer.js";
import { resolveOpenSnapshotPrefix } from "./active_bid_prefix.js";
import { isBidBoundPrefix } from "./bid_prefix.js";
import { decisionSpacePrefix } from "./decision_space_review_bid.js";
import * as eventBus from "./event_bus.js";
import {
  appendDecisionSpaceEmpty,
  decisionSpaceEmptyFabrication,
} from "./decision_space_empty.js";
import { refreshCatchJoinOn } from "./tuesday_rail_catch_join.js";
import { paintVacant } from "./ui/vacant.js";
import { paintFault } from "./ui/fault.js";
import { readFffFace } from "./fff_face_read.js";
import { decisionConfidenceWithBasis } from "./decision_confidence_basis.js";
import { fetchCalibration } from "./calibration_fetch.js";
import { refreshGeometryLedgerFace } from "./geometry_ledger_face.js";
import { openDecisionEntryIds, renderEntryDetail, restoreDecisionEntry, shortDecisionId as _shortId } from "./decision_space_detail.js";
import { joinDecisionEntriesFromCatalogue } from "./decision_source_join.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { paintReconstructionItems } from "./pdf_reconstruction_open.js";
import { loadCatalogue } from "./workspace/catalogue_source.js";
import {
  decisionActionDone,
  decisionActionReasonPrompt,
  decisionActionReasonCancelled,
} from "./decision_action_prompt.js";
import {
  decisionEntryListTitle,
  decisionKindLabel,
  formatDecisionListSummary,
} from "./decision_space_duplicate_readings.js";
import { referencedForDecisionSpace } from "./decision_space_circuit_src.js";
import { setPendingApprove } from "./decision_pending_approve.js";
import {
  paintFffSummaryBar,
  focusFirstOpenEntry,
  maybeAutoSeedEmpty,
} from "./decision_space_fff_header.js";
import { announceDecisionProgress } from "./decision_progress_banner.js";
import { mountDecisionToolbar } from "./decision_space_toolbar_leaf.js";
import { evidenceBasisLine, paintRowInlineActions } from "./decision_row_inline_actions.js";
import { paintFamilyCards } from "./component_family_card.js";
import { sweepRevisionStale } from "./revision_stale_sweep.js";
import { paintStepDecLuxonPill } from "./step_dec_luxon_pill.js";
import { paintHeldBy } from "./decision_space_held_by.js";
import { parseSpacesPrefix } from "./lib/spaces_prefix.js";

export const DECISION_KINDS = Object.freeze([
  "procurement_requirement",
  "manufacturing_strategy",
  "assembly_candidate",
  "optimization_proposal",
]);

// ---- pure helpers (DOM-free, unit-tested) --------------------------------

/** State → pill class + label. Mirrors the server lifecycle states. */
export function decisionStatePill(state) {
  const s = String(state || "").trim().toLowerCase();
  if (s === "committed") return { cls: "step-dec-pill step-dec-pill-decided", text: "committed" };
  if (s === "validated") return { cls: "step-dec-pill step-dec-pill-decided", text: "validated" };
  if (s === "proposed") return { cls: "step-dec-pill step-dec-pill-proposed", text: "proposed" };
  if (s === "open") return { cls: "step-dec-pill step-dec-pill-proposed", text: "open" };
  if (s === "rejected") return { cls: "step-dec-pill", text: "rejected" };
  if (s === "superseded") return { cls: "step-dec-pill", text: "superseded" };
  if (s === "cancelled") return { cls: "step-dec-pill", text: "cancelled" };
  return { cls: "step-dec-pill", text: s || "—" };
}

/** A short, kind-aware human title for an entry. */
export function decisionEntryTitle(entry) {
  const p = (entry && entry.payload) || {};
  switch (entry && entry.entry_kind) {
    case "procurement_requirement":
      return String(p.description || p.boq_line_id || "(requirement)");
    case "manufacturing_strategy":
      return `${p.ifc_type || "(type)"} — ${p.make_or_buy || "?"}`;
    case "assembly_candidate":
      return `${p.section_path || "(section)"} (${p.member_count ?? 0} members)`;
    case "optimization_proposal":
      return String(p.recommended_label || "optimization");
    default:
      return String(p.dedup_key || (entry && entry.entry_id) || "(entry)");
  }
}

/** Compact provenance string: source + engineering status. */
export function decisionProvenance(entry) {
  const src = String((entry && entry.source_status) || "?");
  const eng = String((entry && entry.engineering_status) || "?");
  return `${src} · eng:${eng}`;
}

/** Confidence as a percent label, or "—" when absent/invalid. */
export function decisionConfidencePct(conf) {
  if (conf == null || conf === "") return "—";
  const n = Number(conf);
  if (!Number.isFinite(n)) return "—";
  return `${Math.round(Math.min(Math.max(n, 0), 1) * 100)}%`;
}

/** Gate tier carried on the entry payload ("auto"/"review"/"approve"), or "". */
export function decisionGateTier(entry) {
  const gate = entry && entry.payload && entry.payload.gate;
  return gate && gate.tier ? String(gate.tier) : "";
}

/** Roll counts by state + by kind for the summary line. */
export function summarizeDecisionEntries(entries) {
  const list = Array.isArray(entries) ? entries : [];
  const byState = {};
  const byKind = {};
  for (const e of list) {
    const st = String((e && e.state) || "?");
    const k = String((e && e.entry_kind) || "?");
    byState[st] = (byState[st] || 0) + 1;
    byKind[k] = (byKind[k] || 0) + 1;
  }
  return { total: list.length, byState, byKind };
}

// Action affordances live in decision_actions.js (server-policy mirror incl. the reopen lane); re-exported so existing importers keep one door.
import { decisionActionsFor } from "./decision_actions.js";
import { markRowRead, rowReadFor } from "./row_grammar.js";
export { decisionActionsFor };

// ---- gateway fetch wrappers ----------------------------------------------
let _decisionBid = () => "";
let _decisionReadScope = () => "";
function _gatewayFetch(path, init = {}, opts = {}) {
  const method = String(init.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return gatewayFetch(path, init, {
      getOpenBid: _decisionReadScope,
      panel: "decision_space",
      idempotencyKey: opts.idempotencyKey,
    });
  }
  return bidScopedFetch(path, init, _decisionReadScope);
}
async function _throwHttp(r) {
  const detail = await r.text().catch(() => "");
  throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
}

/** GET entries → { entries, disabled }. `disabled` true on 404 (flag off). */
export async function _listEntries(prefix, kind = "") {
  // Bare roots / _legacy umbrellas are not bids — the route 400's on them.
  if (!isBidBoundPrefix(prefix)) return { entries: [], disabled: false, droppedForeign: 0 };
  const q = `prefix=${encodeURIComponent(prefix)}${kind ? `&kind=${encodeURIComponent(kind)}` : ""}`;
  const r = await _gatewayFetch(`/v1/decision-space/entries?${q}`);
  if (r.status === 404) return { entries: [], disabled: true };
  if (!r.ok) await _throwHttp(r);
  const body = await r.json();
  return {
    entries: Array.isArray(body?.entries) ? body.entries : [],
    disabled: false,
    droppedForeign: Number(body?.dropped_foreign) || 0,
    unreceipted: Number(body?.unreceipted) || 0,
    leftoverSchema: Boolean(body?.leftover_schema),
  };
}

export async function _seed(prefix, kind) {
  const kindName = kind || "procurement_requirement";
  const fp = `ds-seed:${prefix}:${kindName}`;
  const r = await _gatewayFetch("/v1/decision-space/seed", {
    method: "POST",
    body: JSON.stringify({ key_prefix: prefix, kind: kindName }),
  }, { idempotencyKey: keyForRetryableWrite(fp) });
  settleRetryableWrite(fp, r.status);
  if (!r.ok) await _throwHttp(r);
  return r.json();
}

export async function _optimize(prefix) {
  const fp = `ds-optimize:${prefix}`;
  const r = await _gatewayFetch("/v1/decision-space/optimize", {
    method: "POST",
    body: JSON.stringify({ key_prefix: prefix }),
  }, { idempotencyKey: keyForRetryableWrite(fp) });
  settleRetryableWrite(fp, r.status);
  if (!r.ok) await _throwHttp(r);
  return r.json();
}

export async function _getFeedback(prefix) {
  const r = await _gatewayFetch(`/v1/decision-space/feedback?prefix=${encodeURIComponent(prefix)}`);
  if (r.status === 404) return null;
  if (!r.ok) await _throwHttp(r);
  return r.json();
}

/**
 * Transition an entry. Returns `{ ok, entry }` or, when the soft gate needs a
 * note (HTTP 409 `requires_override_notes`), `{ ok:false, requiresNotes:true }`.
 */
export async function _transition(entryId, prefix, toState, overrideNotes = "") {
  return postDecisionTransition(entryId, prefix, toState, overrideNotes, {
    gatewayFetch: _gatewayFetch,
    throwHttp: _throwHttp,
  });
}

export async function _draftRfq(entryId, prefix, overrideNotes = "") {
  const fp = `ds-draft-rfq:${prefix}:${entryId}:${overrideNotes || ""}`;
  const r = await _gatewayFetch(
    `/v1/decision-space/entries/${encodeURIComponent(entryId)}/draft-rfq?prefix=${encodeURIComponent(prefix)}`,
    { method: "POST", body: JSON.stringify({ override_notes: overrideNotes || "" }) },
    { idempotencyKey: keyForRetryableWrite(fp) },
  );
  settleRetryableWrite(fp, r.status);
  if (r.status === 409) {
    const j = await r.json().catch(() => ({}));
    return { ok: false, requiresNotes: j?.detail === "requires_override_notes", detail: j?.detail || "conflict" };
  }
  if (!r.ok) await _throwHttp(r);
  return { ok: true, ...(await r.json()) };
}

// ---- DOM ------------------------------------------------------------------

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

/** GET the decision-tree trace (RL-2) for an entry, or null (fail-open). */
async function _trace(entryId, prefix) {
  try {
    const r = await _gatewayFetch(
      `/v1/decision-space/entries/${encodeURIComponent(entryId)}/trace?prefix=${encodeURIComponent(prefix)}`,
    );
    if (!r || !r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

/**
 * Mount the Decision Space panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLButtonElement} [opts.toggleBtn]
 * @param {() => string} opts.getActivePrefix
 * @param {(role: string) => boolean} [opts.hasRole]
 * @returns {{ open(): void, refresh(): Promise<void> }}
 */
export function mountDecisionSpacePanel(opts) {
  const { panelEl, toggleBtn, getActivePrefix, hasRole } = opts || {};
  if (!panelEl) return { open() {}, refresh: async () => {} };
  _decisionBid = () => decisionSpacePrefix(getActivePrefix);
  _decisionReadScope = () => resolveOpenSnapshotPrefix(getActivePrefix) || _decisionBid();
  panelEl.innerHTML = "";
  const role = (r) => (typeof hasRole === "function" ? Boolean(hasRole(r)) : false);

  const header = el("div", { cls: "step-dec-header" });
  header.appendChild(el("h4", { text: "Decision Space" }));
  panelEl.appendChild(header);
  panelEl.appendChild(
    el("div", {
      cls: "step-dec-subtitle",
      text:
        "The runtime decision-space contract for this bid: interpreted decisions with provenance, " +
        "confidence, and a gate. Operators interpret and validate; spending stays approver-gated. " +
        "Two gates live here: Validate / Reject move the decision rows; the loop ribbon's Accept only previews a tool run — it never changes a row.",
    }),
  );

  let kindFilter = "";
  let _shownEntries = [];
  const status = el("div", { cls: "step-dec-status", attrs: { "aria-live": "polite", "aria-atomic": "true" } });
  const heldByHost = el("div", { cls: "ds-held-by-host" });
  // RS-3/5/6 face: reference scenes -> alignment -> derived BOQ for this bid.
  const refScenesHost = el("div", { cls: "ds-ref-scenes" });
  const body = el("div", { cls: "step-dec-body" });

  function _setStatus(text, kind = "info", pathways = null) {
    status.textContent = text || "";
    status.dataset.kind = kind;
    if (kind === "error") paintFailStatus(status, "", text);
    if (Array.isArray(pathways)) {
      for (const [label, payload] of pathways) {
        status.appendChild(pathwayButton(label, payload));
      }
    }
  }

  async function refreshCatch(prefix) {
    return refreshCatchJoinOn(status.parentElement || panelEl, prefix, {
      id: "luxon-decision-space-catch-join",
      role: "decision-space-catch-join",
    });
  }

  const toolbar = mountDecisionToolbar({
    doc: panelEl.ownerDocument || document,
    kinds: DECISION_KINDS,
    canOperate: role("operator"),
    onFilter: (value) => {
      kindFilter = value;
      void refresh();
    },
    onSeed: _runSeed,
    onOptimize: _runOptimize,
  });
  const fffHost = el("div", { cls: "ds-fff-header" });
  const diag = mountDiagnosticsDrawer({
    doc: panelEl.ownerDocument || document,
    gatewayFetch: _gatewayFetch,
    getPrefix: () => _decisionBid(),
    getFffLine: () => fffHost.querySelector("[data-role=fff-summary-counts]")?.textContent || "",
  });
  panelEl.append(fffHost, toolbar.el, status, body, refScenesHost, diag.el);
  status.after(heldByHost);

  // RS face: the server loads the bid's fabrication products *with dimensions*
  // straight from its IFC (license-free property extraction) and runs the chain
  // generate STEP -> scene -> align -> derived BOQ. We post only the bid prefix.
  // Hidden when the catalog flag is off (endpoint 404 -> fail-open) or the bid
  // carries no fabrication geometry; otherwise the render shows the scenes, or an
  // honest "pending dimensions" line for products found without usable extents.
  async function _ensureReferenceScenes(prefix) {
    if (!prefix) {
      refScenesHost.replaceChildren();
      refScenesHost.style.display = "none";
      return;
    }
    // The reference-scenes endpoint runs the real license-free STEP generation
    // server-side — so light the ribbon's generate beat: this is the literal
    // "OpenClaw is working to generate" signal the operator sees.
    diag.signal("generating", "generate_step", "OpenClaw is generating STEP from this bid…");
    try {
      const refFp = `ds-ref-scenes:${prefix}`;
      const r = await _gatewayFetch("/v1/vendors/reference-scenes", {
        method: "POST",
        body: JSON.stringify({ key_prefix: prefix }),
      }, { idempotencyKey: keyForRetryableWrite(refFp) });
      settleRetryableWrite(refFp, r && r.status);
      if (!r || !r.ok) {
        diag.signal("idle");
        refScenesHost.replaceChildren();
        refScenesHost.style.display = "none";
        return;
      }
      const data = await r.json();
      const genCount = Number(data && data.generated) || 0;
      diag.signal("done", "", genCount ? `Generated ${genCount} reference scene(s).` : "No fabrication geometry in this bid — reference scenes skipped. Click a decision row below to Validate or Reject.");
      const scenes = Array.isArray(data && data.scenes) ? data.scenes : [];
      const skipped = Array.isArray(data && data.skipped) ? data.skipped : [];
      // Nothing to surface: this bid has no fabrication geometry to extract.
      if (!scenes.length && !skipped.length) {
        refScenesHost.replaceChildren();
        refScenesHost.style.display = "none";
        return;
      }
      refScenesHost.replaceChildren();
      refScenesHost.style.display = "";
      refScenesHost.appendChild(el("div", { cls: "step-dec-section-title", text: "Reference scenes (fabrication)" }));
      refScenesHost.appendChild(
        renderReferenceScenes(data, {
          onEmptyPathway: () => {
            try {
              eventBus.publish("request:open_panel", { id: "rcd", source: "reference_scene_empty" });
            } catch {
              /* best-effort */
            }
          },
          onConfirmFactoryPack: makeConfirmFactoryPackHandler({
            getPrefix: () => prefix,
            gatewayFetch: _gatewayFetch,
            setStatus: _setStatus,
          }),
          onUseInGate: (scene) => {
            const label = String(scene?.label || scene?.scene_id || "reference scene");
            _setStatus(`Using ${label} in the gate decision — opening Platform Command.`, "info");
            try {
              eventBus.publish("request:open_panel", {
                id: "manufacturing",
                source: "reference_scene",
                sceneId: scene?.scene_id || "",
              });
            } catch {
              /* pathway is best-effort */
            }
          },
        }),
      );
    } catch {
      diag.signal("idle");
      refScenesHost.replaceChildren();
      refScenesHost.style.display = "none";
    }
  }

  function renderEmpty(message, pathways, kind = "vacant", basis) {
    body.innerHTML = "";
    const doc = body.ownerDocument || document;
    const links = Array.isArray(pathways) && pathways.length
      ? pathways
      : [["Open Reference Conditions →", { id: "rcd" }]];
    const paint = kind === "fault" ? paintFault : paintVacant;
    const node = paint({
      does: message,
      basis: basis || (kind === "fault" ? "unread" : "honest vacant"),
      pathway: links.map(([label, payload]) =>
        pathwayButton(label, payload, { document: doc }),
      ),
      document: doc,
    });
    if (node) body.appendChild(node);
  }

  // S12 c3 — join the decision pulse: decision-space moves publish the same
  // `decision:row_added` contract EA/STEP use, so the strip, register and
  // timeline refresh instantly instead of waiting out their polls.
  function _publishDecisionPulse(kind, entryId, prefix) {
    try {
      eventBus.publish("decision:row_added", {
        source: "decision_space_panel",
        kind,
        entry_id: entryId || null,
        key_prefix: prefix || null,
        at: Date.now(),
      });
    } catch {
      /* pulse is best-effort */
    }
  }

  async function _runSeed(kind) {
    const prefix = _decisionBid();
    if (!prefix) return false;
    _setStatus(`Interpreting ${kind}…`);
    try {
      const res = await _seed(prefix, kind);
      _setStatus(`Interpreted: ${res.created} created, ${res.skipped?.length || 0} skipped, ${res.auto_committed || 0} auto-validated.`, "ok");
      if (res.created) _publishDecisionPulse("decision_space_seeded", null, prefix);
      await refresh();
      return true;
    } catch (e) {
      _setStatus(`Interpret failed: ${e?.message || e}`, "error", [
        ["Open Vendor Links →", { id: "vendor_links" }],
        ["Open RCD →", { id: "rcd" }],
      ]);
      return false;
    }
  }

  async function _runOptimize() {
    const prefix = _decisionBid();
    if (!prefix) return;
    _setStatus("Optimizing…");
    try {
      const res = await _optimize(prefix);
      if (res.created) _setStatus(`Optimization proposal created (${res.delta?.reuse_ratio != null ? `reuse Δ ${res.delta.reuse_ratio}` : "beats baseline"}).`, "ok");
      else _setStatus(res.message || "No configuration beats the baseline.", "info");
      if (res.created) _publishDecisionPulse("decision_space_optimized", null, prefix);
      await refresh();
    } catch (e) {
      _setStatus(`Optimize failed: ${e?.message || e}`, "error");
    }
  }

  async function _doCommitting(entry, action, notes) {
    const prefix = _decisionBid();
    const run = action.kind === "draft_rfq"
      ? () => _draftRfq(entry.entry_id, prefix, notes)
      : () => _transition(entry.entry_id, prefix, action.to, notes);
    _setStatus(`${action.label} ${_shortId(entry.entry_id)}…`);
    try {
      const res = await run();
      if (!res.ok && res.requiresNotes) {
        const note = window.prompt(
          "This entry carries soft-gate warnings. Enter an override note to proceed:",
        );
        if (!note || !note.trim()) {
          _setStatus("Cancelled — an override note is required for warned entries.", "info");
          return;
        }
        return _doCommitting(entry, action, note.trim());
      }
      if (!res.ok) {
        _setStatus(`${action.label} failed: ${res.detail}`, "error");
        return;
      }
      _setStatus(`${action.label} done.`, "ok");
      _publishDecisionPulse(`decision_space:${action.to || action.kind}`, entry.entry_id, prefix);
      await refresh();
    } catch (e) {
      _setStatus(`Failed: ${e?.message || e}`, "error");
    }
  }

  async function onAction(entry, action) {
    if (action.committing) return _doCommitting(entry, action, "");
    const prefix = _decisionBid();
    // Reasoned actions (Validate / Reject / Reopen) state why up front.
    // Reopen is also refused server-side without notes (409 requires_override_notes).
    let notes = "";
    if (action.reasoned) {
      const reason = window.prompt(decisionActionReasonPrompt(action.id, entry));
      if (!reason || !reason.trim()) {
        _setStatus(decisionActionReasonCancelled(action.id), "info");
        return;
      }
      notes = reason.trim();
    }
    _setStatus(`${action.label} ${_shortId(entry.entry_id)}…`);
    try {
      const res = await _transition(entry.entry_id, prefix, action.to, notes);
      if (!res.ok) {
        _setStatus(`${action.label} failed: ${res.detail}`, "error");
        return;
      }
      const said = decisionActionDone(action, res.entry);
      _publishDecisionPulse(`decision_space:${action.to}`, entry.entry_id, prefix);
      if (action.id === "validate" || action.id === "reject") {
        await _afterDecide(action.id, said);
      } else {
        await refresh();
        _setStatus(said, "ok");
      }
    } catch (e) {
      _setStatus(`Failed: ${e?.message || e}`, "error");
    }
  }

  function renderEntries(entries, { emptyFab = false, droppedForeign = 0, unreceipted = 0, leftoverSchema = false, referenced = null, calibration = null, isCurrent } = {}) {
    _shownEntries = entries;
    const prevScrollTop = body.scrollTop || 0;
    const openIds = openDecisionEntryIds(body);
    toolbar.setHasEntries(entries.length > 0 || Boolean(kindFilter));
    paintFffSummaryBar(fffHost, entries, { onValidateNext: () => focusFirstOpenEntry(panelEl), batch: { fetcher: _gatewayFetch, prefix: _decisionBid(), canDecide: role("operator"), setStatus: _setStatus, onDone: (result) => _afterDecide("validate_batch", result?.said), ask: (m) => window.prompt(m) } });
    body.innerHTML = "";
    body.appendChild(
      el("div", {
        cls: "step-dec-summary",
        text: formatDecisionListSummary(entries),
      }),
    );
    diag.paintStrips(entries, {
      referenced,
      droppedForeign,
      unreceipted,
      leftoverSchema,
      prefix: _decisionBid(),
    });
    paintReconstructionItems(body, getOpenManifest());
    paintDecisionGroups(body, { fetcher: _gatewayFetch, prefix: _decisionBid(), canDecide: role("operator"), canOperate: role("operator"), canApprove: role("approver"), setStatus: _setStatus, onDone: refresh, ask: (m) => window.prompt(m) });
    paintFamilyCards(body, { fetcher: _gatewayFetch, prefix: _decisionBid(), canApprove: role("approver"), canOperate: role("operator"), setStatus: _setStatus });
    if (!entries.length) {
      appendDecisionSpaceEmpty(body, {
        el,
        roleIsOperator: role("operator"),
        emptyFab: Boolean(emptyFab),
      });
      return;
    }

    const actionsCtx = {
      hasRole,
      onAction,
      prefix: _decisionBid(),
      fetchTrace: _trace,
      isCurrent,
      fetcher: _gatewayFetch,
      canDecide: role("approver"),
    };
    for (const entry of entries) {
      const wrap = el("div", {
        cls: "po-order",
        attrs: { "data-decision-entry": String(entry.entry_id || "") },
      });
      const pill = decisionStatePill(entry.state);
      const headRow = el("button", { cls: "po-order-head", attrs: { type: "button", "aria-expanded": "false" } });
      headRow.appendChild(el("span", { cls: "ds-kind", text: decisionKindLabel(entry) }));
      const listTitle = decisionEntryListTitle(entry);
      headRow.appendChild(el("span", { cls: "po-order-vendor", text: listTitle, title: listTitle }));
      // Row grammar (A4): the pill says who made this row — machine proposal vs a person's decision.
      headRow.appendChild(markRowRead(paintStepDecLuxonPill(pill), rowReadFor(entry.state)));
      headRow.appendChild(el("span", { cls: "vlink-why", text: decisionProvenance(entry) }));
      headRow.appendChild(el("span", { cls: "po-order-count", text: decisionConfidenceWithBasis(entry, calibration) }));
      wrap.appendChild(headRow);
      const truthPrefix = _decisionBid();
      wrap.appendChild(truthChip({ prefix: truthPrefix, subject: [truthPrefix, entry.entry_id, entry.entry_kind].filter(Boolean).join(" · ") }));
      paintRowInlineActions(wrap, entry, { hasRole, onAction });
      const fff = readFffFace(entry);
      const basisLine = evidenceBasisLine(entry);
      wrap.appendChild(
        el("div", {
          cls: "vlink-why ds-basis-line ds-evidence-line",
          text: basisLine,
          title: basisLine,
          attrs: {
            "data-decision-row": "1",
            "data-fff-face": fff.source,
            "data-fff-modality": fff.f || "unread",
          },
        }),
      );
      paintPrecedentBadge(wrap, entry, { fetcher: _gatewayFetch, prefix: _decisionBid(), canDecide: role("operator"), setStatus: _setStatus, onDone: () => _afterDecide("validate") });
      void paintLegendDecode(wrap, entry, { fetcher: _gatewayFetch, prefix: _decisionBid(), setStatus: _setStatus });

      const detail = el("div", { cls: "po-order-detail", attrs: { hidden: "hidden" } });
      headRow.addEventListener("click", () => {
        const show = detail.hidden;
        detail.hidden = !show;
        headRow.setAttribute("aria-expanded", String(show));
        if (show) renderEntryDetail(detail, entry, actionsCtx);
      });
      wrap.appendChild(detail);
      restoreDecisionEntry(detail, headRow, entry, actionsCtx, openIds);
      body.appendChild(wrap);
    }
    if (prevScrollTop > 0) {
      body.scrollTop = prevScrollTop;
    }
  }

  let _shownGen = 0;
  async function refresh() {
    liveUpdates.sync();
    noteOpenBid(_decisionReadScope);
    const gen = ++_shownGen;
    const prefix = _decisionBid();
    const live = () => gen === _shownGen && _decisionBid() === prefix;
    diag.ensure(prefix);
    if (!prefix || !isBidBoundPrefix(prefix)) {
      // Reason first: the status line sits above the loop ribbon, so the real blocker (no bid) is read before "runtime loop unavailable".
      _setStatus(
        "Open a published bid first — the decision space is kept per bid.",
        "info",
        [["Open Versions →", { id: "versions" }]],
      );
      body.innerHTML = "";
      heldByHost.replaceChildren();
      delete heldByHost.dataset.dsBulkStatus;
      diag.clear();
      await refreshCatch("");
      return;
    }
    void paintHeldBy(heldByHost, {
      prefix,
      project: parseSpacesPrefix(prefix).project,
      canApprove: role("approver"),
      gatewayFetch: _gatewayFetch,
      onDone: () => live() ? refresh() : undefined,
      isCurrent: live,
      document: panelEl.ownerDocument || document,
    });
    _setStatus("Loading decision space…");
    setPendingApprove((await sweepRevisionStale(_gatewayFetch, prefix)).pending);
    try {
      const [{ entries, disabled, droppedForeign, unreceipted, leftoverSchema }, referenced, calibration] = await Promise.all([
        _listEntries(prefix, kindFilter),
        referencedForDecisionSpace({
          prefix,
          gatewayJson: async (path) => {
            const r = await _gatewayFetch(path);
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
          },
        }),
        fetchCalibration(prefix).catch(() => ({ kind: "calibration.v1", unread: true })),
      ]);
      if (!live()) return;
      if (disabled) {
        renderEmpty(
          "Decisions are turned off for this site. Ask your admin to turn them on.",
          [["Open Chat settings →", { id: "chat" }]],
          "fault",
          "feature off",
        );
        _setStatus("");
        diag.clear();
        await refreshCatch(prefix);
        return;
      }
      let emptyFab = false;
      if (!entries.length) {
        // §12e train 6: only an unfiltered empty is unseeded — heal once; a filtered-empty never writes.
        if (!kindFilter && (await maybeAutoSeedEmpty({ prefix, roleIsOperator: role("operator"), runSeed: _runSeed }))) return;
        emptyFab = await decisionSpaceEmptyFabrication(prefix, _gatewayFetch);
      }
      const painted = await joinDecisionEntriesFromCatalogue(entries, {
        getManifest: getOpenManifest,
        loadCatalogue,
      });
      if (!live()) return;
      renderEntries(painted, { emptyFab, droppedForeign, unreceipted, leftoverSchema, referenced, calibration, isCurrent: live });
      void refreshGeometryLedgerFace(body, prefix);
      void _ensureReferenceScenes(prefix);
      _setStatus("");
      try {
        diag.renderFeedback(await _getFeedback(prefix));
      } catch {
        diag.renderFeedback(null);
      }
      if (!live()) return;
      await refreshCatch(prefix);
    } catch (e) {
      if (isBidMoved(e) || !live()) return;
      renderEmpty(
        `Failed to load decision space: ${e?.message || e}`,
        [
          ["Open Versions →", { id: "versions" }],
          ["Open Vendor Links →", { id: "vendor_links" }],
        ],
        "fault",
        "unread",
      );
      _setStatus("");
      diag.clear();
      await refreshCatch(prefix);
    }
  }

  async function _afterDecide(verb, said) {
    await refresh();
    return announceDecisionProgress({
      panelEl,
      entries: _shownEntries,
      verb,
      said,
      setStatus: _setStatus,
    });
  }

  let didLoad = false;
  toggleBtn?.addEventListener("click", async () => {
    panelEl.classList.toggle("visible");
    if (panelEl.classList.contains("visible")) {
      didLoad = true;
      await refresh();
    }
  });

  const stopSettings = onSettingsChange(() => {
    if (didLoad && panelEl.classList.contains("visible")) {
      void refresh();
    }
  });

  // Bid switch, sibling decisions and Process extracts. Never invents entries.
  const stopBid = subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh,
    also: ["decision:row_added", "ingest:row_added"],
  });
  const liveUpdates = followPanelBidEvents({ host: panelEl, getPrefix: _decisionBid, refresh,
    isVisible: () => panelEl.classList.contains("visible") });

  return {
    open() {
      panelEl.classList.add("visible");
      didLoad = true;
      void refresh();
    },
    refresh,
    dispose() { liveUpdates.dispose(); stopBid(); stopSettings(); _shownGen += 1; },
  };
}
