/**
 * Three-pane Sprint 9 — Co-Pilot transform actions in the Right pane (`THREE_PANE_LAYOUT.md` §17).
 *
 * Connects Co-Pilot quick prompts (`where am I`, `what awaits me`, RCD/STEP/document_control/gate
 * queries) so they focus the matching transformation card (`[data-panes-transform-focused="1"]`)
 * in the Right pane and publish `panes:transform_preview` to preview its target in the Middle pane
 * with zero unapproved writes and zero invented counts.
 */
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { tr } from "./i18n.js";
import { setPanesLeftScope } from "./panes_left_control.js";
import { buildRightTransformQueue } from "./panes_right_transforms.js";

export const COPILOT_TRANSFORM_MAP = Object.freeze(
  [
    [
      "priced_boq_moved",
      "decision_space",
      "Priced BOQ quantities moved",
      "all",
      "boq",
      [/\bpriced\s+boq\b/i, /\bmoved\s+quantit/i, /\bboq\s+quantit.*moved/i],
    ],
    [
      "production_handoff_ready",
      "decision_space",
      "Production handoff ready",
      "Form",
      "boq",
      [/\bproduction\s+handoff\b/i, /\bsign\s+handoff\b/i, /\bschedule\s+handoff\b/i],
    ],
    [
      "mai_reuse_pending",
      "decision_space",
      "Reuse recommendations awaiting review",
      "Form",
      "step",
      [/\breuse\s+recommendation/i, /\bvalidate\s+reuse\b/i, /\bqualified\s+reuse\b/i],
    ],
    [
      "component_family_ready",
      "decision_space",
      "Component families ready",
      "all",
      "boq",
      [/\bcomponent\s+famil/i, /\bfamil.*\b(promote|draft\s*rfq|parts\s+bank)\b/i, /\bdraft\s+rfq\b/i],
    ],
    [
      "mai_blocker_focus",
      "decision_space",
      "MAI journey blocker",
      "all",
      "boq",
      [/\bblocker/i, /\bblocked\b/i, /\bstuck\b/i, /\bunfiled\b/i, /\bfcd\s+group/i, /\bopen\s+rows\b/i],
    ],
    [
      "fix_datum_lock",
      "rcd",
      "Fix datum lock (RCD²)",
      "Fix",
      "step",
      [/\bfix\s+datum\b/i, /\bdatum\s+lock\b/i, /\brcd2\b/i, /\brcd²(?!\w)/i],
    ],
    [
      "tolerance_gap_formless",
      "formed_formless",
      "Formless tolerance kit needed",
      "Formless",
      "boq",
      [/\btolerance\s+gap\b/i, /\bsite\s+slack\b/i, /\bformless\s+kit\b/i, /\babsorb\s+tolerance\b/i],
    ],
    [
      "parts_bank_reuse",
      "parts_bank",
      "Parts Bank reuse candidates",
      "Form",
      "step",
      [/\bparts\s+bank\b/i, /\bcross[- ]library\b/i, /\breuse\s+candidate/i, /\bking\s+partition\b/i],
    ],
    [
      "vendor_catalog_fit",
      "vendors",
      "Vendor catalog fit review",
      "Form",
      "boq",
      [/\bvendor\s+fit\b/i, /\bwho\s+can\s+supply\b/i, /\bcatalog\s+sku/i, /\bdeclared\s+envelope\b/i],
    ],
    [
      "osm_unbound_interface",
      "procurement",
      "OSM interface binding",
      "Fix",
      "boq",
      [/\bosm\b/i, /\bowner\s+supplied\b/i, /\bosm_unbound\b/i],
    ],
    [
      "revision_stale_reconcile",
      "decision_space",
      "Revision-stale decisions",
      "all",
      "pdf",
      [/\brevision\s+stale\b/i, /\bstale\s+decision/i, /\bevaluator_input_changed\b/i, /\breconcile\s+revision/i],
    ],
    [
      "return_pack_ready",
      "deliverables",
      "Return pack ready to issue",
      "all",
      "boq",
      [/\breturn\s+pack\b/i, /\bfactory\s+transmittal\b/i, /\bissue\s+pack\b/i],
    ],
    [
      "rcd_proposals",
      "rcd",
      "RCD¹ baseline proposals",
      "Form",
      "pdf",
      [/\brcd\b/i, /\breference condition/i, /\bbaseline proposal/i, /\brcd_baseline_proposals/i],
    ],
    [
      "step_leaf_minting",
      "components",
      "Unminted STEP leaves",
      "Fix",
      "step",
      [/\bstep\s+leaf/i, /\bstep\s+leaves/i, /\bmint\s+step/i, /\bunminted\s+step/i, /\bstep_leaf_minting\b/i, /\bstep\s+library\b/i],
    ],
    [
      "document_control_review",
      "docs",
      "Drawings list review",
      "Formless",
      "pdf",
      [/\bdocument_control\b/i, /\bdocument\s+control\b/i, /\bdrawing\s+register\b/i, /\bdrawings\s+list\b/i],
    ],
    [
      "reprocess_diff",
      "manufacturing",
      "Reprocess diff review",
      "all",
      "boq",
      [/\bwhat\s+awaits\s+me\b/i, /\bwaiting\s+for\s+you\b/i, /\breprocess\b/i, /\bticket/i],
    ],
    [
      "decision_interpret",
      "decision_space",
      "Decision Space Interpret drafts",
      "Form",
      "boq",
      [/\bwhere\s+am\s+i\b/i, /\bwhat\s+is\s+next\b/i, /\bwhat's\s+next\b/i, /\brelease\s+gate\b/i, /\bno-go\b/i, /\bdecision\s+space\b/i, /\binterpret\b/i],
    ],
  ].map(([transformId, panelId, title, modality, source, patterns]) => ({
    transformId,
    panelId,
    title,
    modality,
    source,
    patterns,
  })),
);

function authoredToken(list, raw) {
  const want = String(raw || "").trim();
  if (!want) return "";
  for (const item of Array.isArray(list) ? list : []) {
    if (typeof item === "string" && item.trim() === want) return item.trim();
    if (item && typeof item === "object") {
      const id = String(item.id || "").trim();
      const label = String(item.label || item.name || "").trim();
      if (want === id || want === label) return id || label;
    }
  }
  return "";
}

/**
 * Resolve "focus GUESTROOM KING" or "filter sheet A-101" against authored
 * places and sheets. An unknown room is not invented. Sets the left scope.
 * @param {string} text
 * @param {{ places?: Array, sheets?: Array, document?: Document }} [opts]
 */
export function parseCopilotSpatialScopeQuery(text, opts = {}) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  const sheetMatch = s.match(/^(?:filter|focus|show)\s+sheet\s+(.+)$/i);
  if (sheetMatch) {
    const sheet = authoredToken(opts.sheets, sheetMatch[1]);
    if (!sheet) return null;
    setPanesLeftScope({ sheet }, doc);
    return { matched: true, sheet, place: null };
  }
  const placeMatch = s.match(/^focus\s+(.+)$/i);
  if (placeMatch) {
    const place = authoredToken(opts.places, placeMatch[1]);
    if (!place) return null;
    setPanesLeftScope({ place }, doc);
    return { matched: true, place, sheet: null };
  }
  return null;
}

/**
 * Match a Co-Pilot quick prompt or query to a Right-pane transformation card family.
 * @param {string} text
 * @returns {{ transformId: string, panelId: string, title: string, modality: string, source: string } | null}
 */
export function matchCopilotTransformQuery(text) {
  const s = String(text || "").trim();
  if (!s) return null;
  for (const entry of COPILOT_TRANSFORM_MAP) {
    if (entry.transformId === s || entry.panelId === s || entry.patterns.some((re) => re.test(s))) {
      return {
        transformId: entry.transformId,
        panelId: entry.panelId,
        title: tr(entry.title),
        modality: entry.modality,
        source: entry.source,
      };
    }
  }
  return null;
}

export function focusAndPreviewCopilotTransform(queryOrId, opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  const pub =
    typeof opts.publish === "function"
      ? opts.publish
      : (topic, payload) => {
          try {
            const win = doc?.defaultView || (typeof window !== "undefined" ? window : null);
            (win?.eventBus || eventBus)?.publish?.(topic, payload);
          } catch {
            /* best-effort */
          }
        };
  const spatial = parseCopilotSpatialScopeQuery(queryOrId, opts);
  if (spatial?.matched) {
    const preview = {
      id: spatial.place ? "place_scope" : "sheet_scope",
      title: spatial.place || spatial.sheet,
      place: spatial.place || undefined,
      sheet: spatial.sheet || undefined,
      targetIds: [],
      panelId: spatial.sheet ? "docs" : "components",
    };
    pub(TOPICS.PANES_TRANSFORM_PREVIEW, preview);
    return { focused: false, transformId: null, preview, spatial };
  }
  const match = matchCopilotTransformQuery(queryOrId);
  if (!match) return { focused: false, transformId: null, preview: null };

  const cards = buildRightTransformQueue(opts.state || {});
  const liveCard = cards.find((c) => c.id === match.transformId) || null;
  const preview = liveCard || {
    id: match.transformId,
    title: match.title,
    panelId: match.panelId,
    modality: match.modality,
    source: match.source,
  };

  let focused = false;
  if (doc?.querySelectorAll) {
    for (const el of Array.from(doc.querySelectorAll("[data-panes-transform]"))) {
      if (el.getAttribute("data-panes-transform") === match.transformId) {
        el.setAttribute("data-panes-transform-focused", "1");
        focused = true;
      } else {
        el.removeAttribute("data-panes-transform-focused");
      }
    }
  }

  pub(TOPICS.PANES_TRANSFORM_PREVIEW, preview);

  return {
    focused,
    transformId: match.transformId,
    preview,
  };
}
