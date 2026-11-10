/**
 * Scene proposal glance — the same Decision Space seed on the xeokit canvas
 * (ORG_XEOKIT_HARNESS_FACE). Read-only. Pathway to Decision Space.
 * Never Accept, never Validate, never an edit, never a guessed object.
 *
 * Existing payload only: GET /v1/decision-space/entries (the same list
 * Decision Space paints). A canvas pick binds the glance to that live row
 * (exact id / GlobalId / section_path). Unmatched pick is an honest empty.
 * Exact-match highlights ride highlightSceneTargets — look-only, never a fly.
 */
import { tr } from "./i18n.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { owningBidApiPrefix, resolveBidApiPrefix } from "./bid_api_prefix.js";
import { isBidBoundPrefix } from "./bid_prefix.js";
import { optInOn } from "./lib/opt_in.js";
import { bidIsOpened } from "./open_stamps.js";
import { resolveSceneTargets, highlightSceneTargets } from "./viewer_climb_steer.js";
import { pathwayButton } from "./pathway_button.js";
import { bidContext } from "./state/stores.js";
import { publish as publishBus, subscribe as subscribeBus } from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { bindDecisionSpaceFocus } from "./decision_space_focus.js";
import { seedSceneProposal } from "./viewer_climb_seed.js";
import {
  applyUndecidedMesh,
  SEE_DESIGN_SPACE_EMPTY,
  undecidedMeshPaint,
  undecidedSceneTargets,
} from "./viewer_climb_mesh.js";
import { ensureHarnessTypography } from "./harness_typography.js";
import { watchWorkPanels } from "./teaching_overlay_lane.js";
import { mountAsOfButton } from "./viewer_climb_as_of.js";
import { bindSceneMeshRefresh } from "./scene/scene_event_refresh.js";
import { refreshStaleZone } from "./viewer_stale_zone.js";
import { fetchCalibration } from "./calibration_fetch.js";
import { decisionConfidenceWithBasis } from "./decision_confidence_basis.js";
import { fffFaceLine, paintFffFaceLine, readFffFace } from "./fff_face_read.js";

export const SCENE_PROPOSE_STYLE_ID = "luxon-scene-proposal-glance-styles";

/**
 * Canvas corridor — never sit on the Understand RCD list (left:12px did).
 * Pane width matches spine-stages + laptop density (ui_density.js), not 42vw.
 * Yield while a floating work panel (STEP library · RCD drawer) owns the view.
 * Yield while Issue is the open stage — Return's result lives there.
 */
const PANE_W =
  "min(560px, calc(100vw - var(--luxon-shell-rail-w, 380px) - 48px))";

export const SCENE_PROPOSE_CSS = `
  #scene_proposal_glance.scene-proposal-glance {
    position: fixed;
    left: calc(var(--luxon-shell-gutter, 12px) + ${PANE_W} + 8px);
    top: calc(var(--luxon-float-top, 80px) + 12px);
    z-index: 4;
    box-sizing: border-box;
    max-width: min(320px, calc(100vw - ${PANE_W} - var(--luxon-shell-rail-w, 380px) - 56px));
    max-height: min(42vh, calc(100vh - var(--luxon-float-top, 80px) - var(--luxon-shell-bottom-h, 48px) - 80px));
    overflow-x: hidden;
    overflow-y: auto;
  }
  body:not(.has-spine) #scene_proposal_glance.scene-proposal-glance {
    left: 12px;
    top: calc(var(--luxon-shell-dock-top, 72px) + 12px);
    max-width: min(320px, 46vw);
  }
  body:has(#luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted)) #scene_proposal_glance.scene-proposal-glance,
  body.luxon-work-panel-open #scene_proposal_glance.scene-proposal-glance,
  body:has(.spine-pane[data-stage="issue"]:not([hidden])) #scene_proposal_glance.scene-proposal-glance {
    display: none !important;
  }
`;

export function ensureSceneProposeStyles(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.head || doc.getElementById(SCENE_PROPOSE_STYLE_ID)) return false;
  const style = doc.createElement("style");
  style.id = SCENE_PROPOSE_STYLE_ID;
  style.textContent = SCENE_PROPOSE_CSS;
  doc.head.appendChild(style);
  return true;
}

/** Sealed: propose on the canvas is a glance, not a second gate. */
export const SCENE_PROPOSE_FACE =
  "The GLM shows the same Decision Space proposal on the xeokit canvas — interpreter · rationale · confidence. Accept stays on Decision Space. Looking at a detail does not seed. Seed is the button. Never a second gate, never an edit, never a guessed object.";

const OPEN_STATES = new Set(["proposed", "open"]);

const NAMED_LIST_KEYS = ["objectIds", "object_ids"];
const NAMED_ONE_KEYS = [
  "objectId",
  "object_id",
  "componentId",
  "component_id",
  "globalId",
  "global_id",
  "ifc_global_id",
  "GlobalId",
  "section_path",
  "entity_id",
];
const PICK_KEYS = [
  "id",
  "objectId",
  "object_id",
  "entityId",
  "globalId",
  "global_id",
  "ifc_global_id",
  "section_path",
];

/**
 * Exact ids a Decision Space row names — never a title or a guess.
 * @param {object|null|undefined} raw
 * @returns {string[]}
 */
function collectNamedIds(raw) {
  if (!raw || typeof raw !== "object") return [];
  const out = [];
  for (const key of NAMED_LIST_KEYS) {
    if (Array.isArray(raw[key])) out.push(...raw[key].map(String));
  }
  for (const key of NAMED_ONE_KEYS) {
    const v = raw[key];
    if (v != null && String(v).trim()) out.push(String(v).trim());
  }
  return out;
}

/**
 * @param {object|null|undefined} entry
 * @returns {string[]}
 */
export function namedEntryTargets(entry) {
  const payload = entry && entry.payload && typeof entry.payload === "object" ? entry.payload : {};
  return [...new Set([...collectNamedIds(entry), ...collectNamedIds(payload)])].filter((id) =>
    String(id).trim(),
  );
}

/**
 * Exact pick keys only — never `name`.
 * @param {object|null|undefined} pick
 * @returns {string[]}
 */
export function scenePickKeys(pick) {
  if (!pick || typeof pick !== "object") return [];
  const out = [];
  for (const key of PICK_KEYS) {
    const v = pick[key];
    if (v != null && String(v).trim()) out.push(String(v).trim());
  }
  return [...new Set(out)];
}

/**
 * @param {object|null|undefined} entry
 * @param {object|null|undefined} pick
 * @returns {boolean}
 */
export function entryMatchesPick(entry, pick) {
  const keys = scenePickKeys(pick);
  if (!keys.length) return false;
  const named = new Set(namedEntryTargets(entry));
  if (keys.some((k) => named.has(k))) return true;
  const dedup = String(entry?.payload?.dedup_key || "").trim();
  return keys.some((k) => dedup === `scene:${k}`);
}

const HOST_CSS =
  "padding:8px 10px;border-radius:8px;" +
  "border:1px solid var(--lux-border,#3a3f48);background:rgba(18,20,26,.88);" +
  "color:var(--lux-text,#e8eaed);" +
  "pointer-events:auto";

/**
 * Live row in list order. With a pick, the first exact-match live row;
 * a named miss returns null (honest unmatched — do not keep the first row).
 * Decided rows stay on Decision Space.
 * @param {object[]|null|undefined} entries
 * @param {object|null|undefined} [pick]
 * @returns {object|null}
 */
export function pickSceneProposal(entries, pick) {
  const list = Array.isArray(entries) ? entries : [];
  const live = list.filter((e) =>
    OPEN_STATES.has(String(e?.state || "").trim().toLowerCase()),
  );
  if (scenePickKeys(pick).length) {
    return (
      live.find((e) => entryMatchesPick(e, pick)) ||
      list.find((e) => entryMatchesPick(e, pick)) ||
      null
    );
  }
  return live[0] || null;
}

/**
 * @param {object|null|undefined} entry
 * @returns {string}
 */
export function sceneProposalTitle(entry) {
  const p = (entry && entry.payload) || {};
  return String(
    p.description || p.recommended_label || p.section_path || entry?.entry_kind || "—",
  );
}

/**
 * @param {object|null|undefined} entry
 * @returns {string}
 */
export function sceneProposalRationale(entry) {
  const p = (entry && entry.payload) || {};
  return String(p.rationale || p.proposal_rationale || "").trim();
}

/**
 * Same basis reading Decision Space uses — never a percent.
 * @param {object|unknown|null|undefined} entryOrConf
 * @param {object|null|undefined} [calibration]
 * @returns {string}
 */
export function sceneProposalConfidence(entryOrConf, calibration) {
  const entry =
    entryOrConf && typeof entryOrConf === "object"
      ? entryOrConf
      : { confidence: entryOrConf };
  return decisionConfidenceWithBasis(entry, calibration);
}

function leftoverGlanceFrom(opts) {
  const fromMu = String(
    (opts && opts.glance && opts.glance.from) || (opts && opts.mu && opts.mu.source) || "",
  ).trim();
  return fromMu ? `From: ${fromMu}` : "";
}

/**
 * Glance model from one Decision Space entry + live scene ids.
 * @param {object|null|undefined} entry
 * @param {string[]|null|undefined} sceneObjectIds
 * @param {object|null|undefined} [calibration]
 * @param {{ mu?: { fff?: string }, glance?: { from?: string } }|null|undefined} [opts]
 * @returns {object|null}
 */
export function sceneProposalGlance(entry, sceneObjectIds, calibration, opts) {
  if (!entry || typeof entry !== "object") return null;
  const payload = entry.payload && typeof entry.payload === "object" ? entry.payload : {};
  const targets = resolveSceneTargets(sceneObjectIds || [], { ...entry, ...payload });
  const state = String(entry.state || "");
  const fff = readFffFace(entry, opts);
  return {
    entry,
    entryId: String(entry.entry_id || ""),
    kind: String(entry.entry_kind || ""),
    state,
    live: OPEN_STATES.has(state.trim().toLowerCase()),
    title: sceneProposalTitle(entry),
    interpreter: String(entry.interpreter || "—"),
    rationale: sceneProposalRationale(entry),
    confidence: sceneProposalConfidence(entry, calibration),
    targets,
    fff: fff.f,
    fffSource: fff.source,
    fffLine: fffFaceLine(fff),
    from: leftoverGlanceFrom(opts),
  };
}

/** R-1 richness is a scene chunk — never static into the entry. */
function paintOpenRichnessSoon(host, glance, doc) {
  if (!host || !doc?.createElement) return;
  const apply = (line) => {
    const text = String(line || "").trim();
    if (!text) return;
    if (host.querySelector("[data-open-richness]")) return;
    const el = doc.createElement("div");
    el.dataset.openRichness = "1";
    el.dataset.rcdSos = "1";
    el.style.cssText = "margin:0 0 6px;color:var(--lux-text-muted,#9aa1ad)";
    el.textContent = text;
    const fff = host.querySelector("[data-fff-face]");
    if (fff?.nextSibling) host.insertBefore(el, fff.nextSibling);
    else if (fff) fff.after(el);
    else host.appendChild(el);
  };
  if (glance?.richnessLine) {
    apply(glance.richnessLine);
    return;
  }
  void import("./open_richness_face.js")
    .then((m) =>
      apply(m.openRichnessLine(m.readOpenRichness(glance?.entry, { mu: glance?.mu }))),
    )
    .catch(() => {});
}

function paintDesignSpaceLine(host, glance, doc) {
  if (glance.designSpaceCount == null) return;
  const line = doc.createElement("div");
  line.dataset.sceneDesignSpace = "1";
  line.style.cssText = "color:var(--lux-text-muted,#9aa1ad);margin:0 0 6px";
  const n = Number(glance.designSpaceCount);
  line.textContent =
    n === 0
      ? tr(SEE_DESIGN_SPACE_EMPTY)
      : tr("Design space: {n} undecided object(s).").replace("{n}", String(n));
  host.appendChild(line);
}

/**
 * Paint the glance. Pathway only — never an Accept / Validate control.
 * Unmatched pick: honest empty + pathway to seed on the list door.
 * @param {HTMLElement|null} host
 * @param {object|null} glance
 * @param {{ document?: Document }} [opts]
 */
export function paintSceneProposalGlance(host, glance, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  host.replaceChildren();
  delete host.dataset.sceneProposalId;
  if (!glance) {
    host.hidden = true;
    delete host.dataset.sceneProposal;
    return host;
  }
  host.hidden = false;
  host.dataset.sceneProposal = glance.unmatched
    ? "unmatched"
    : glance.live === false
      ? "decided"
      : "1";
  if (glance.entryId) host.dataset.sceneProposalId = glance.entryId;

  const kicker = doc.createElement("div");
  kicker.dataset.sceneProposalKicker = "1";
  kicker.style.cssText = "font-weight:700;margin:0 0 4px;letter-spacing:.04em;text-transform:uppercase;color:var(--lux-text-muted,#9aa1ad)";
  kicker.textContent = tr("Proposal");
  host.appendChild(kicker);
  paintFffFaceLine(host, glance, doc);
  const fromLine = String(glance.from || "").trim();
  if (fromLine) {
    const fromEl = doc.createElement("div");
    fromEl.dataset.decisionFrom = "1";
    fromEl.style.cssText = "margin:0 0 6px;color:var(--lux-text-muted,#9aa1ad)";
    fromEl.textContent = fromLine;
    host.appendChild(fromEl);
  }
  paintOpenRichnessSoon(host, glance, doc);

  if (glance.unmatched) {
    const miss = doc.createElement("div");
    miss.dataset.sceneProposalUnmatched = "1";
    miss.style.cssText = "font-weight:600;margin:0 0 6px";
    miss.textContent = tr("This object is not on a live proposal.");
    host.appendChild(miss);
    paintDesignSpaceLine(host, glance, doc);
    if (glance.seedError) {
      const err = doc.createElement("div");
      err.dataset.sceneProposalSeedError = "1";
      err.style.cssText = "color:var(--lux-text-muted,#9aa1ad);margin:0 0 6px";
      err.textContent = glance.seedError;
      host.appendChild(err);
      if (glance.seedErrorKind === "role") {
        err.appendChild(pathwayButton("Open Help →", { id: "help" }, { document: doc }));
      } else if (glance.seedErrorKind === "gateway") {
        err.appendChild(pathwayButton("Open Chat settings →", { id: "chat" }, { document: doc }));
      }
    }
    const hold = doc.createElement("div");
    hold.dataset.sceneProposalHold = "1";
    hold.style.cssText = "color:var(--lux-text-muted,#9aa1ad);margin:0 0 4px";
    hold.textContent = tr("Accept stays on Decision Space.");
    host.appendChild(hold);
    if (typeof opts.onSeed === "function") {
      const seedBtn = doc.createElement("button");
      seedBtn.type = "button";
      seedBtn.dataset.sceneSeed = "1";
      seedBtn.className = "luxon-pathway-btn";
      seedBtn.textContent = tr("Seed this object →");
      seedBtn.addEventListener("click", () => {
        try {
          opts.onSeed();
        } catch {
          /* seed click is best-effort */
        }
      });
      host.appendChild(seedBtn);
    }
    host.appendChild(
      pathwayButton("Open Decision Space →", { id: "decision_space" }, { document: doc }),
    );
    return host;
  }

  if (glance.live === false) {
    kicker.textContent = tr("Decided");
    const miss = doc.createElement("div");
    miss.dataset.sceneProposalDecided = "1";
    miss.style.cssText = "font-weight:600;margin:0 0 6px";
    miss.textContent = tr("Decided — the mesh no longer accommodates this object.");
    host.appendChild(miss);
    paintDesignSpaceLine(host, glance, doc);
    const hold = doc.createElement("div");
    hold.dataset.sceneProposalHold = "1";
    hold.style.cssText = "color:var(--lux-text-muted,#9aa1ad);margin:0 0 4px";
    hold.textContent = tr("Accept stays on Decision Space.");
    host.appendChild(hold);
    const openPayload = { id: "decision_space" };
    if (glance.entryId) openPayload.entry_id = glance.entryId;
    host.appendChild(
      pathwayButton("Open Decision Space →", openPayload, { document: doc }),
    );
    return host;
  }

  const title = doc.createElement("div");
  title.dataset.sceneProposalTitle = "1";
  title.style.cssText = "font-weight:600;margin:0 0 4px";
  title.textContent = glance.title;
  host.appendChild(title);

  const meta = doc.createElement("div");
  meta.dataset.sceneProposalMeta = "1";
  meta.style.cssText = "color:var(--lux-text-muted,#9aa1ad);margin:0 0 4px";
  meta.textContent = glance.confidence;
  host.appendChild(meta);

  if (glance.rationale) {
    const why = doc.createElement("div");
    why.dataset.sceneProposalRationale = "1";
    why.style.cssText = "margin:0 0 6px";
    why.textContent = glance.rationale;
    host.appendChild(why);
  }

  if (glance.targets && glance.targets.length) {
    const hit = doc.createElement("div");
    hit.dataset.sceneProposalTargets = "1";
    hit.style.cssText = "color:var(--lux-text-muted,#9aa1ad);margin:0 0 6px";
    hit.textContent = tr("{n} exact object(s) in the scene").replace(
      "{n}",
      String(glance.targets.length),
    );
    host.appendChild(hit);
  }

  paintDesignSpaceLine(host, glance, doc);

  const hold = doc.createElement("div");
  hold.dataset.sceneProposalHold = "1";
  hold.style.cssText = "color:var(--lux-text-muted,#9aa1ad);margin:0 0 4px";
  hold.textContent = tr("Accept stays on Decision Space.");
  host.appendChild(hold);

  const openPayload = { id: "decision_space" };
  if (glance.entryId) openPayload.entry_id = glance.entryId;
  host.appendChild(
    pathwayButton("Open Decision Space →", openPayload, { document: doc }),
  );
  return host;
}

/**
 * @param {string} prefix
 * @param {{ fetchImpl?: typeof fetch, listEntries?: Function }} [opts]
 * @returns {Promise<{ entries: object[], disabled: boolean }|null>}
 */
export async function fetchSceneProposals(prefix, opts = {}) {
  const kp = String(prefix || "").trim();
  if (!kp || !isBidBoundPrefix(kp)) return null;
  if (typeof opts.listEntries === "function") {
    try {
      return await opts.listEntries(kp);
    } catch {
      return null;
    }
  }
  const doFetch = opts.fetchImpl || (typeof fetch !== "undefined" ? fetch : null);
  if (!doFetch) return null;
  try {
    const auth = await resolveGatewayAuth();
    if (!auth.configured) return null;
    const url =
      auth.gatewayUrl.replace(/\/+$/, "") +
      `/v1/decision-space/entries?prefix=${encodeURIComponent(kp)}`;
    const r = await doFetch(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (r.status === 404) return { entries: [], disabled: true };
    if (!r.ok) return null;
    const body = await r.json();
    return { entries: Array.isArray(body?.entries) ? body.entries : [], disabled: false };
  } catch {
    return null;
  }
}

function seeLeaves(doc, mesh, hudP) {
  void import("./viewer_climb_see_paint.js").then((m) => m.paintSeeLeaves(doc, mesh, hudP)).catch(() => {});
}

function sceneObjectIdsFromViewer(win) {
  try {
    const objects = win && win.__luxon_viewer__ && win.__luxon_viewer__.scene
      ? win.__luxon_viewer__.scene.objects
      : null;
    return objects ? Object.keys(objects) : [];
  } catch {
    return [];
  }
}

function viewerFromWin(win) {
  try {
    return (win && win.__luxon_viewer__) || null;
  } catch {
    return null;
  }
}

/**
 * Exact pick from a xeokit hit — id + GlobalId + section_path when present.
 * Never a name guess.
 * @param {object|null} viewer
 * @param {unknown} coords
 * @returns {{ id: string, globalId: string, section_path: string, ifc_type: string }}
 */
export function pickFromViewerHit(viewer, coords) {
  const empty = { id: "", globalId: "", section_path: "", ifc_type: "" };
  try {
    const hit = viewer && viewer.scene && viewer.scene.pick ? viewer.scene.pick({ canvasPos: coords }) : null;
    if (!hit || !hit.entity) return empty;
    const id = String(hit.entity.id || "").trim();
    const ms = (viewer.metaScene && viewer.metaScene.metaObjects && viewer.metaScene.metaObjects[id]) || {};
    const globalId = String(ms.globalId || ms.GlobalId || ms.externalId || ms.ExternalId || "").trim();
    const section_path = String(ms.section_path || "").trim();
    const ifc_type = String(ms.type || ms.ifc_type || "").trim();
    return { id, globalId, section_path, ifc_type };
  } catch {
    return empty;
  }
}

const wiredViewers = new WeakSet();

function wireViewerPick(viewer, onPick) {
  if (!viewer || !viewer.scene || !viewer.scene.input || typeof viewer.scene.input.on !== "function") {
    return false;
  }
  if (wiredViewers.has(viewer)) return true;
  wiredViewers.add(viewer);
  viewer.scene.input.on("mouseclicked", (coords) => {
    onPick(pickFromViewerHit(viewer, coords));
  });
  return true;
}

/**
 * Mount the glance beside the live canvas. Idempotent. Fail-soft.
 * @param {{
 *   document?: Document,
 *   getPrefix?: () => string,
 *   getSceneObjectIds?: () => string[],
 *   getPick?: () => object,
 *   getViewer?: () => object|null,
 *   listEntries?: Function,
 *   fetchImpl?: typeof fetch,
 * }} [opts]
 */
export function attachSceneProposalGlance(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc || !doc.createElement) return { refresh: async () => {}, el: null };
  ensureHarnessTypography(doc);
  ensureSceneProposeStyles(doc);
  const canvas = doc.getElementById("xeokit_canvas");
  const parent = (canvas && canvas.parentElement) || doc.body;
  let host = doc.getElementById("scene_proposal_glance");
  if (!host) {
    host = doc.createElement("div");
    host.id = "scene_proposal_glance";
    host.className = "scene-proposal-glance";
    host.setAttribute("aria-label", tr("Proposal"));
    host.style.cssText = HOST_CSS;
    host.hidden = true;
    if (canvas && canvas.nextSibling) parent.insertBefore(host, canvas.nextSibling);
    else parent.appendChild(host);
  }

  const getPrefix = typeof opts.getPrefix === "function"
    ? () => owningBidApiPrefix(opts.getPrefix())
    : () => resolveBidApiPrefix("");
  const getIds =
    typeof opts.getSceneObjectIds === "function"
      ? opts.getSceneObjectIds
      : () => sceneObjectIdsFromViewer(typeof window !== "undefined" ? window : null);
  const getViewer =
    typeof opts.getViewer === "function"
      ? opts.getViewer
      : () => viewerFromWin(typeof window !== "undefined" ? window : null);

  let livePick = {};
  const getPick =
    typeof opts.getPick === "function" ? opts.getPick : () => livePick;

  function seedErrorText(res) {
    if (res?.error === "role") return tr("Seed needs the operator role on this bid.");
    if (res?.error === "disabled") return tr("Decisions are turned off for this site. Ask your admin to turn them on.");
    if (res?.error === "gateway") return tr("Gateway not configured.");
    return tr("Seed failed — open Decision Space to interpret.");
  }

  let lastDesignSpaceCount = null;

  async function seedThenRefresh() {
    const pick = getPick();
    const res = await (typeof opts.seedScene === "function"
      ? opts.seedScene(getPrefix(), pick)
      : seedSceneProposal(getPrefix(), pick, { fetchImpl: opts.fetchImpl }));
    if (res && res.ok) {
      try {
        publishBus(TOPICS.DECISION_ROW_ADDED, {
          source: "see_decide",
          kind: "decision_space_seeded",
          entry_id: res.entry?.entry_id || null,
          key_prefix: getPrefix() || null,
          at: Date.now(),
        });
      } catch {
        /* pulse is best-effort */
      }
      await refresh();
      return;
    }
    const failed = {
      unmatched: true,
      seedError: seedErrorText(res),
      seedErrorKind: res?.error || "",
    };
    if (lastDesignSpaceCount != null) failed.designSpaceCount = lastDesignSpaceCount;
    paintSceneProposalGlance(host, failed, {
      document: doc,
      onSeed: () => void seedThenRefresh(),
    });
  }

  const applyMesh =
    typeof opts.applyMesh === "function" ? opts.applyMesh : applyUndecidedMesh;

  let seq = 0;
  const asOf = mountAsOfButton({
    document: doc,
    getPrefix,
    onRefresh: () => void refresh(),
  });
  // A stale map read on the picker re-tints the scene without a click (look-only).
  try {
    subscribeBus("stale_map:read", () =>
      refreshStaleZone({ viewer: getViewer(), sceneObjectIds: getIds(), host: doc.getElementById("xeokit_canvas")?.parentElement || host, document: doc }),
    );
  } catch {
    /* bus is best-effort */
  }
  async function refresh() {
    asOf.syncEnabled?.();
    const hudP = import("./viewer_state_hud.js").then((m) =>
      m.refreshStateHud({
        host: doc.getElementById("xeokit_canvas")?.parentElement || host,
        prefix: getPrefix(),
        document: doc,
        fetchState: opts.fetchRuntimeState,
        gatewayJson: opts.gatewayJson,
        opened: bidIsOpened(bidContext.get?.()),
      }),
    );
    const my = ++seq;
    const [pack, calibration] = await Promise.all([
      fetchSceneProposals(getPrefix(), {
        fetchImpl: opts.fetchImpl,
        listEntries: opts.listEntries,
      }),
      fetchCalibration(getPrefix(), { fetch: opts.fetchImpl }).catch(() => ({
        kind: "calibration.v1",
        unread: true,
      })),
    ]);
    if (my !== seq) return;
    if (!pack || pack.disabled) {
      lastDesignSpaceCount = null;
      paintSceneProposalGlance(host, null, { document: doc });
      highlightSceneTargets(getViewer(), []);
      applyMesh(getViewer(), null);
      seeLeaves(doc, { unread: true }, hudP);
      return;
    }
    const undecided = undecidedSceneTargets(pack.entries, getIds());
    lastDesignSpaceCount = undecided.length;
    const pick = getPick();
    const entry = pickSceneProposal(pack.entries, pick);
    const unmatched = Boolean(scenePickKeys(pick).length && !entry);
    if (unmatched) {
      applyMesh(getViewer(), undecidedMeshPaint(undecided, true));
      paintSceneProposalGlance(
        host,
        { unmatched: true, designSpaceCount: undecided.length },
        { document: doc, onSeed: () => void seedThenRefresh() },
      );
      highlightSceneTargets(getViewer(), []);
      seeLeaves(doc, { targets: undecided, entries: pack.entries, sceneIds: getIds() }, hudP);
      return;
    }
    const glance = sceneProposalGlance(entry, getIds(), calibration);
    if (glance) glance.designSpaceCount = undecided.length;
    // Ghosting the whole mint with no glance to explain it is a silent
    // dead end — when nothing paints, the mesh reading clears too.
    // 0 live scene ids also clears: as-built is always as of.
    applyMesh(getViewer(), undecidedMeshPaint(undecided, Boolean(glance)));
    paintSceneProposalGlance(host, glance, { document: doc });
    highlightSceneTargets(getViewer(), (glance && glance.targets) || []);
    seeLeaves(doc, { targets: undecided, entries: pack.entries, sceneIds: getIds() }, hudP);
    // Stale zoning (RECONCILIATION_LOOP.md §4a): after the as-of mesh, tint what a newer revision touched.
    refreshStaleZone({ viewer: getViewer(), sceneObjectIds: getIds(), host: doc.getElementById("xeokit_canvas")?.parentElement || host, document: doc });
    // NS-229 audit 11-09 (B9): behind the page opt-in, the As-of re-read
    // also paints decisions as they stood at the event log's seq; off: nothing.
    // H6: check the shared opt-in inline BEFORE import() so flag-off fetches nothing.
    if (!optInOn("as_of_past")) return;
    try {
      const asOfPast = await import("./scene/as_of_seq.js");
      if (asOfPast.asOfPastEnabled()) {
        const log = asOfPast.asOfSeqLog();
        const latestSeq = log.length ? log[log.length - 1].seq : null;
        const decided = (pack?.entries || [])
          .map((entry) => ({ id: String(entry?.entry_id || entry?.id || entry?.decision_id || "").trim() }))
          .filter((row) => row.id);
        asOfPast.paintAsOfPastIfEnabled(
          doc.getElementById("xeokit_canvas")?.parentElement || host,
          [], log, decided, { document: doc, seq: latestSeq },
        );
      }
    } catch { /* the past as-of face is best-effort */ }
  }

  function onPick(next) {
    livePick = next && typeof next === "object" ? next : {};
    void refresh();
  }
  host.__luxonOnPick = onPick;

  if (host.dataset.sceneProposalBound !== "1") {
    host.dataset.sceneProposalBound = "1";
    try {
      bindDecisionSpaceFocus();
    } catch {
      /* focus bind is best-effort */
    }
    try {
      bidContext.subscribe?.(() => {
        void refresh();
      });
    } catch {
      /* store optional in tests */
    }
    try {
      subscribeBus(TOPICS.VIEWER_GEOMETRY_CHANGED, () => {
        wireViewerPick(getViewer(), onPick);
        void refresh();
      });
      subscribeBus(TOPICS.DECISION_ROW_ADDED, () => {
        void refresh();
      });
      subscribeBus(TOPICS.INGEST_ROW_ADDED, () => {
        void refresh();
      });
      bindSceneMeshRefresh({
        subscribe: subscribeBus,
        topic: TOPICS.BID_EVENT,
        getPrefix,
        refresh: () => void refresh(),
      });
    } catch {
      /* bus optional in tests */
    }
    wireViewerPick(getViewer(), onPick);
    try {
      watchWorkPanels(doc);
    } catch {
      /* flag is best-effort — CSS still insets */
    }
  }
  void refresh();
  return { refresh, el: host, onPick, asOfBtn: asOf.el };
}

export default {
  SCENE_PROPOSE_FACE,
  SCENE_PROPOSE_CSS,
  ensureSceneProposeStyles,
  namedEntryTargets,
  scenePickKeys,
  entryMatchesPick,
  pickSceneProposal,
  sceneProposalTitle,
  sceneProposalRationale,
  sceneProposalConfidence,
  sceneProposalGlance,
  paintSceneProposalGlance,
  fetchSceneProposals,
  pickFromViewerHit,
  attachSceneProposalGlance,
};
