/**
 * Four decide-loop tabs (+ Help) expressed as FFF depth stages
 * (Feed · Formations · Detail). Sealed faces live in sos_doctrine.js —
 * this module is the chrome map so Menu / tips / Help / Chat cannot drift.
 *
 * Decide is the human gate — not a fourth depth. Help is the map.
 * Yellow What's next is the GPS. SOS rungs are not these four digits.
 */

import {
  STAGING_AREAS_BRIDGE,
  STAGING_AREAS_FACE,
  STAGING_AREAS_ONE_LINER,
  STAGING_QUESTION_BRIDGE,
  STAGING_QUESTION_FACE,
  ORIENTATION_UPLIFT_BRIDGE,
  ORIENTATION_UPLIFT_FACE,
  RUNTIME_GPS_BRIDGE,
  RUNTIME_GPS_FACE,
  RESOLUTION_LANE_BRIDGE,
  RESOLUTION_LANE_FACE,
  RESOLUTION_LANE_ONE_LINER,
} from "./sos_doctrine.js";
import { STAGING_COLOR_FACE, depthColor, stageColor } from "./spine_stage_colors.js";
import {
  HELP_ASK_HERE,
  HELP_DO_HERE,
  HELP_JOB_LINE,
  HELP_MENU_HINT,
  HELP_SHORT_HINT,
} from "./oe_utterance_coach.js";

/**
 * @typedef {{
 *   id: string,
 *   title: string,
 *   depth: "feed"|"formations"|"detail"|null,
 *   depthLabel: string,
 *   shortHint: string,
 *   menuHint: string,
 *   jobLine: string,
 *   purpose: string,
 *   doHere: string,
 *   notHere: string,
 *   leftover: string,
 *   prevents: string,
 *   askCategory: string,
 *   askHere: string,
 *   click: string,
 * }} StageArea
 */

/** @type {Readonly<Record<string, StageArea>>} */
export const STAGE_AREAS = Object.freeze({
  bring_in: Object.freeze({
    id: "bring_in",
    title: "Bring in",
    depth: "feed",
    depthLabel: "Feed",
    shortHint:
      "Feed — From SharePoint or Live Bid Package → Request reprocess → Approve → Open in Versions. Chat cannot ingest. Vendors / Factories are not the parts list.",
    menuHint:
      "Feed — From SharePoint (employee files) or Live Bid Package → Request reprocess → Approve → Open. Files keep original names. Chat cannot ingest. After Open, leftover Process receipts do not mean click Process again.",
    jobLine:
      "Open a bid: SharePoint or Upload → Request reprocess → Approve → Open in Versions. Leftover Process does not re-lock; Promote can unlock Formations while mint continues.",
    purpose:
      "Feed — get the bid in: employee SharePoint or computer files, Request reprocess (dry), Approve (live snapshot), Open (load this bid).",
    doHere:
      "From SharePoint or Live Bid Package → Request reprocess → Review / Approve on Platform Command → Versions → Open. Files keep original names.",
    notHere:
      "Vendors / Factories are who supplies — not the parts list. Do not mint types here. Feed is not Formations.",
    leftover:
      "After Open, leftover Process receipts in the manifest do not re-lock Process. A leftover CPC folder is not a stage.",
    prevents:
      "Treating leftover Process as a re-lock; skipping Open; inventing types from canvas.",
    askCategory: "Ingest",
    askHere:
      "Ingest: is the bid in? dry running? Approve? Open? Honest empty? Not SKU.",
    click: "From SharePoint · Live Bid Package · Versions",
  }),
  understand: Object.freeze({
    id: "understand",
    title: "Understand",
    depth: "formations",
    depthLabel: "Formations",
    shortHint:
      "STEP library (Feed mint can continue) · Promote names Formations (Loop Monitor). Empty until you Open a bid.",
    menuHint:
      "STEP library (Feed mint can continue) · Promote names Formations (Loop Monitor). Empty until you Open a bid.",
    jobLine:
      "STEP library (Feed mint can continue) · Promote names Formations (Loop Monitor). Empty until you Open a bid.",
    purpose:
      "Formations — Form · Formless · Fix take shape: STEP types or authored Promote.",
    doHere:
      "After Open: STEP library (part_types — a .stp preview is not types) → Loop Monitor (Pattern / Promote). Authored Promote identifies Formations — not Platform Command. ONM panel lives here; ONM bind is Detail.",
    notHere:
      "Docs / BOQ / Archive support; they are not the climb. Canvas preview is not types. Promote is not Detail. Do not invent FIT.",
    leftover:
      "Loop Monitor CPC / PPA chips are leftover labels — not a taught stage. Clear FFF WIP on Platform Command.",
    prevents:
      "Empty-panel panic; jumping to Approve without types; treating Docs as the climb.",
    askCategory: "Shape",
    askHere:
      "Shape: types? Pattern? FFF taking shape? Invented FIT? Not Approve.",
    click: "STEP library · Loop Monitor · ONM · RCD",
  }),
  decide: Object.freeze({
    id: "decide",
    title: "Decide",
    depth: null,
    depthLabel: "Human gate — not a depth",
    shortHint:
      "Open anytime — Decision Space holds what this bid waits on. Empty until a bid is Open. Accept / reject with one reason. Vendor Links is in Menu after types exist. Leftover Governance is Chat-only. Withdraw is Issue — not this tab.",
    menuHint:
      "Human gate — not a fourth depth. Accept / Reject in Decision Space; Vendor Links after Formations exist. Approve / Withdraw is Issue (Detail). Governance is Chat-only. Clear open problems on Issue · Platform Command.",
    jobLine:
      "Decide what holds this bid in Decision Space. Accept or reject with one reason.",
    purpose:
      "Human Accept / Reject / Defer after Formations exist — not a depth stage and not Approve.",
    doHere:
      "Decision Space ranks the next human move and shows what holds the bid. Vendor Links once STEP types exist (Menu). Soft gates warn, never block.",
    notHere:
      "Do not mint types here. Approve / Withdraw is Issue (Detail). Governance is Chat-only — not a second Menu home. Do not invent a fourth depth.",
    leftover:
      "EA / Governance stays mountable from Chat go-to; hidden from the flyout on purpose.",
    prevents:
      "Linking SKUs before types; confusing Decide with Approve; inventing silent Go.",
    askCategory: "Gate",
    askHere:
      "Gate: Accept / Reject / Defer? Types first? This is not Withdraw.",
    click: "Decision Space · Vendor Links",
  }),
  issue: Object.freeze({
    id: "issue",
    title: "Issue · Platform Command",
    depth: "detail",
    depthLabel: "Detail",
    shortHint:
      "Detail — Platform Command — clear open problems here. STEP Decisions, POs, deliverables stay empty until you Open a bid with parts. Outputs = look · Withdraw = release.",
    menuHint:
      "Detail — start at Platform Command: clear FFF WIP (Form · Formless · Fix). ONM bind · POs · Outputs (look) · Withdraw (release). When Detail is honest, operations produce — that is the end. CPC / PPA leftover chips are not the climb. Looking ≠ releasing.",
    jobLine:
      "Issue from Platform Command when the assembly is ready. A person still Approves.",
    purpose:
      "Detail — engineered / as-built: FFF WIP, ONM bind, Withdraw Approve. Operations produce — that is the end.",
    doHere:
      "Platform Command first — follow Do this #1. ONM bind. Create draft / Approve in Withdraw when Ready for Approve. You still click Approve.",
    notHere:
      "Do not Create draft with an empty parts bank. Outputs ≠ Withdraw. PPA / CPC leftover is not the climb. Optimization is not the next lifecycle phase.",
    leftover:
      "CPC leftover chips on Loop Monitor / Outputs; PPA is planner API at most — not a taught stage.",
    prevents:
      "Releasing an empty package; looking ≠ releasing; bouncing back to Platform Command after Do this #1 names another panel.",
    askCategory: "Clearance",
    askHere:
      "Clearance: Do this #1? FFF WIP quiet? Look vs release? Person clicked Approve?",
    click: "Platform Command · Withdraw · Outputs · Purchase Orders",
  }),
  help: Object.freeze({
    id: "help",
    title: "Help & AI",
    depth: null,
    depthLabel: "Map — not a stage",
    shortHint: HELP_SHORT_HINT,
    menuHint: HELP_MENU_HINT,
    jobLine: HELP_JOB_LINE,
    purpose:
      "Explain Feed · Formations · Detail. Chat co-pilot OE uses the live stage tab as the action point. Yellow What's next owns the click.",
    doHere: HELP_DO_HERE,
    notHere:
      "Help first-run is a sibling 9-step tour — not the climb. Do not invent a sixth SOS rung or a fourth depth from Chat.",
    leftover:
      "First-run checklist is a control tour. Yellow What's next stays the GPS.",
    prevents:
      "Following the Help tour instead of the GPS; inventing a sixth SOS rung.",
    askCategory: "Map",
    askHere: HELP_ASK_HERE,
    click: "Help · Chat",
  }),
});

/** Spine tab order (Help is Menu-only). */
export const STAGE_AREA_SPINE_IDS = Object.freeze([
  "bring_in",
  "understand",
  "decide",
  "issue",
]);

/** Menu group order including Help & AI. */
export const STAGE_AREA_MENU_IDS = Object.freeze([
  ...STAGE_AREA_SPINE_IDS,
  "help",
]);

/**
 * @param {string} id
 * @returns {StageArea|null}
 */
export function stageArea(id) {
  return STAGE_AREAS[String(id || "").trim()] || null;
}

/**
 * Muted second line on the per-stage readiness strip.
 * @param {string} id
 * @returns {string}
 */
export function stageAreaJobLine(id) {
  return stageArea(id)?.jobLine || "";
}

/**
 * Chat / handbook text — doctrine face first, then every area.
 * @returns {string}
 */
export function formatStageAreasHelp() {
  const lines = [
    STAGING_AREAS_FACE,
    "",
    STAGING_COLOR_FACE,
    "",
    STAGING_QUESTION_FACE,
    "",
    STAGING_QUESTION_BRIDGE,
    "",
    RESOLUTION_LANE_FACE,
    "",
    RESOLUTION_LANE_ONE_LINER,
    "",
    RESOLUTION_LANE_BRIDGE,
    "",
    ORIENTATION_UPLIFT_FACE,
    "",
    ORIENTATION_UPLIFT_BRIDGE,
    "",
    RUNTIME_GPS_FACE,
    "",
    RUNTIME_GPS_BRIDGE,
    "",
    STAGING_AREAS_ONE_LINER,
    "",
    STAGING_AREAS_BRIDGE,
    "",
  ];
  for (const id of STAGE_AREA_MENU_IDS) {
    const a = STAGE_AREAS[id];
    lines.push(`${a.title} (${a.depthLabel}) — ${a.purpose}`);
    lines.push(`  Do: ${a.doHere}`);
    lines.push(`  Don't: ${a.notHere}`);
    lines.push(`  Leftover: ${a.leftover}`);
    lines.push(`  Prevents: ${a.prevents}`);
    lines.push(`  Ask (${a.askCategory}): ${a.askHere}`);
    lines.push(`  Click: ${a.click}`);
    lines.push("");
  }
  return lines.join("\n").trim();
}

/**
 * Compact Help fold — doctrine face + job / prevents per area.
 * @param {HTMLElement} host
 * @param {{ document?: Document, tr?: (s: string) => string }} [opts]
 */
export function appendStageAreasHelp(host, opts = {}) {
  const doc = opts.document || host?.ownerDocument || document;
  const tr = opts.tr || ((s) => s);
  if (!host) return;

  const details = doc.createElement("details");
  details.dataset.sosDyn = "1";
  details.dataset.helpStageAreas = "1";
  details.open = true;
  details.style.cssText = "margin:8px 0;font-size:var(--lux-fs-xs, 0.8rem);color:#b9c1cc";

  const summary = doc.createElement("summary");
  summary.style.cssText = "cursor:pointer;color:#9ecbff";
  summary.textContent = tr("Tabs = Feed · Formations · Detail");
  details.appendChild(summary);

  const face = doc.createElement("p");
  face.dataset.stagingAreasFace = "1";
  face.style.cssText = "margin:6px 0 8px;line-height:1.45;font-weight:600;color:#e8eef8";
  face.textContent = tr(STAGING_AREAS_FACE);
  face.title = tr(STAGING_AREAS_BRIDGE);
  details.appendChild(face);

  const color = doc.createElement("p");
  color.dataset.stagingColorFace = "1";
  color.style.cssText = "margin:0 0 8px;line-height:1.45;color:#c8d0da";
  color.textContent = tr(STAGING_COLOR_FACE);
  details.appendChild(color);

  const askFace = doc.createElement("p");
  askFace.dataset.stagingQuestionFace = "1";
  askFace.style.cssText = "margin:0 0 8px;line-height:1.45;color:#c8d0da";
  askFace.textContent = tr(STAGING_QUESTION_FACE);
  askFace.title = tr(STAGING_QUESTION_BRIDGE);
  details.appendChild(askFace);

  const lane = doc.createElement("p");
  lane.dataset.resolutionLane = "1";
  lane.style.cssText = "margin:0 0 8px;line-height:1.45;color:#c8d0da";
  lane.textContent = tr(RESOLUTION_LANE_FACE);
  lane.title = tr(RESOLUTION_LANE_BRIDGE);
  details.appendChild(lane);

  const orient = doc.createElement("p");
  orient.dataset.orientationUplift = "1";
  orient.style.cssText = "margin:0 0 8px;line-height:1.45;color:#c8d0da";
  orient.textContent = tr(ORIENTATION_UPLIFT_FACE);
  orient.title = tr(ORIENTATION_UPLIFT_BRIDGE);
  details.appendChild(orient);

  const gps = doc.createElement("p");
  gps.dataset.runtimeGps = "1";
  gps.style.cssText = "margin:0 0 8px;line-height:1.45;color:#c8d0da";
  gps.textContent = tr(RUNTIME_GPS_FACE);
  gps.title = tr(RUNTIME_GPS_BRIDGE);
  details.appendChild(gps);

  for (const id of STAGE_AREA_MENU_IDS) {
    const a = STAGE_AREAS[id];
    const card = doc.createElement("div");
    card.dataset.stageArea = id;
    if (a.depth) card.dataset.fffDepth = a.depth;
    const hue = a.depth ? depthColor(a.depth) : a.id === "decide" ? stageColor("decide") : null;
    card.style.cssText =
      "margin:0 0 8px;padding:6px 8px;border:1px solid #3a4250;border-radius:6px;background:rgba(0,0,0,0.18)" +
      (hue ? `;border-left:3px solid ${hue.accent}` : "");
    if (hue) card.dataset.stageHue = hue.accent;
    const h = doc.createElement("div");
    h.style.cssText = "font-weight:600;color:#e8eef8;margin:0 0 2px";
    h.textContent = `${tr(a.title)} · ${tr(a.depthLabel)}`;
    const job = doc.createElement("div");
    job.style.margin = "0 0 2px";
    job.textContent = tr(a.jobLine);
    const prev = doc.createElement("div");
    prev.style.color = "#c8d0da";
    prev.textContent = `${tr("Prevents")}: ${tr(a.prevents)}`;
    const ask = doc.createElement("div");
    ask.dataset.stageAsk = a.askCategory;
    ask.style.color = "#c8d0da";
    ask.textContent = `${tr("Ask")} (${tr(a.askCategory)}): ${tr(a.askHere)}`;
    card.append(h, job, prev, ask);
    details.appendChild(card);
  }

  host.appendChild(details);
}
