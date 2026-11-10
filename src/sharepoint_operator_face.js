/**
 * Operator-facing SharePoint copy + help matching.
 *
 * Field failure (2026-08-14): operators waited on Chat and cleared browser
 * data because SharePoint "hadn't entered the system". Chat cannot ingest
 * files. Clearing data only wipes pins and sign-in. Sign-in with Microsoft
 * is the live lane (delegated Graph). Practice files mean they are not
 * signed in yet — not that they should wait on Chat or IT.
 */
import { WORKSPACE_EXPANDABLE_ONE_LINER, WORKSPACE_FEED_FACE } from "./sos_doctrine.js";
import { INVITE_ORG_HELP } from "./invite_other_org.js";
import { AA_SEAT_ASKS } from "./aa_seat_talk.js";
import { SHAREPOINT_HELP_STEP3 } from "./agile_remint_face.js";
import { STAKEHOLDER_CIRCUIT_ASKS } from "./stakeholder_circuit_face.js";
import { BID_PASSPORT_ASKS } from "./bid_passport.js";

export const SHAREPOINT_HELP_TITLE = "SharePoint — pull files from your Microsoft account";

export const SHAREPOINT_HELP_KEYWORDS = Object.freeze([
  "sharepoint",
  "from sharepoint",
  "my sharepoint",
  "employee sharepoint",
  "onedrive",
  "one drive",
  "microsoft 365",
  "microsoft files",
  "mdcc email",
  "document library",
  "document libraries",
  "browse folders",
  "libraries folders files",
  "pull into bid",
  "workspace pull",
  "pin library",
  "pin folder",
  "bind to this bid",
  "bind pin",
  "workspace",
  "workspaces",
  "workspaces expandable",
  "expandable workspace",
  "expand the workspace",
  "not in the system",
  "not connected",
  "clear data",
  "clearing data",
  "practice files",
  "sample files",
  "constant feed",
  "keep feeding",
  "re-pull",
  "revised drawing",
  "hindi pa",
  "pumapasok",
  "di pa",
]);

export const SHAREPOINT_HELP_ANSWER =
  "SharePoint does not enter the bid through Chat. Waiting on the AI will not connect it. " +
  "Clearing browser data will not connect it — that only wipes your pins and sign-in.\n\n" +
  "Do this now:\n" +
  "1. Open Add Files — tap the From SharePoint card (first on the list).\n" +
  "2. Open my SharePoint, then browse libraries → folders → files.\n" +
  SHAREPOINT_HELP_STEP3 +
  "\n" +
  "4. If you only see practice / sample files, sign in with your MDCC Microsoft account first, " +
  "then Open my SharePoint again. Still practice? Use From my computer so work continues.\n\n" +
  "Where you click: Add Files → From SharePoint (first card), then Open my SharePoint.\n" +
  WORKSPACE_FEED_FACE +
  "\n" +
  WORKSPACE_EXPANDABLE_ONE_LINER;

const SHAREPOINTISH =
  /\b(sharepoint|onedrive|one drive|microsoft 365|m365|microsoft files|pumapasok|hindi pa|clear data)\b/;

/**
 * Fold apostrophes so "who's on the team" and "who is on the team" are one ask.
 * @param {string} q
 */
export function foldHelpAsk(q) {
  return String(q || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\bwhos\b/g, "who is")
    .replace(/\s+/g, " ")
    .trim();
}

function _askHits(q, phrases) {
  if (!phrases || !phrases.length) return false;
  const qn = foldHelpAsk(q);
  return phrases.some((k) => qn.includes(foldHelpAsk(k)));
}

/**
 * How-we-talk / SharePoint join phrases. Prefer `org_climb_talk` over workspace
 * how-to and over multi_project's bare "team" / "colleague" steal.
 * Field asks ("who is on this project", "invite a teammate") belong here —
 * not a Luxon roster, not Live board, not invite-org unless they said guest/org.
 */
export const SHAREPOINT_TALK_ASKS = Object.freeze([
  "sharepoint guide",
  "sharepoint for participants",
  "three scopes",
  "project folder",
  "vendor connect",
  "platform-sorted",
  "platform sorted",
  "feed rcd return",
  "project network",
  "sharepoint membership",
  "sharepoint model",
  "design office",
  "tapping sharepoint",
  "folder labels",
  "folder labelling",
  "project demarcation",
  "demarcation",
  "sharepoint circuit",
  "sharepoint-as-backend",
  "sharepoint as backend",
  "folder-based",
  "delegated tenancy",
  "project-db tenancy",
  "sharepoint join",
  "how teams meet",
  "find each other",
  "which sharepoint",
  "choose sharepoint",
  "choose the library",
  "people directory",
  "bind the library",
  "who is on this project",
  "who's on this project",
  "who is on the team",
  "who's on the team",
  "who is on this bid",
  "who's on this bid",
  "who is on this job",
  "who can work this job",
  "find teammates",
  "invite a teammate",
  "invite teammate",
  "add a teammate",
  "add teammate",
  "add a colleague",
  "invite a colleague",
  "team directory",
  "people finder",
  "self-serve finder",
  "discover projects",
  "sino ang kasama",
  "paano magkikita",
  "magkikita",
  "naghahanapan",
  "maghanapan",
  "hanapan ang team",
  "add someone to this project",
  "add someone",
  "add user",
  "invite user",
  "who belongs",
]);

/** Live board = presence now, never membership. */
export const LIVE_BOARD_ASKS = Object.freeze([
  "who is online",
  "who's online",
  "online now",
  "live board",
  "sino ang online",
]);

const INVITE_ORG_ROUTE_ASKS = INVITE_ORG_HELP.keywords;

/**
 * Prefer the SharePoint topic over generic "how to use the platform" / connect
 * when the question is clearly about Microsoft files or the stuck wait/clear loop.
 * Join / roster asks beat workspace and team-rhythm. Invite-org beats workspace
 * when they named guest/firm. Live board is who's online now — not a roster.
 * @param {Array<{ topic: { id: string }, score: number }>} hits
 * @param {string} q  already-normalised question
 */
export function pickBestHelpTopic(hits, q) {
  if (!Array.isArray(hits) || !hits.length) return null;
  const ranked = hits.slice().sort((a, b) => b.score - a.score);
  const qnEarly = String(q || "");
  if (_askHits(qnEarly, AA_SEAT_ASKS)) {
    const aa = ranked.find((h) => h.topic.id === "aa_seat");
    if (aa) return aa.topic;
  }
  if (
    _askHits(qnEarly, SHAREPOINT_TALK_ASKS) ||
    _askHits(qnEarly, STAKEHOLDER_CIRCUIT_ASKS) ||
    _askHits(qnEarly, BID_PASSPORT_ASKS)
  ) {
    const talk = ranked.find((h) => h.topic.id === "org_climb_talk");
    if (talk) return talk.topic;
  }
  if (_askHits(qnEarly, INVITE_ORG_ROUTE_ASKS)) {
    const inv = ranked.find((h) => h.topic.id === "invite_other_org");
    if (inv) return inv.topic;
  }
  if (_askHits(qnEarly, LIVE_BOARD_ASKS)) {
    const lb = ranked.find((h) => h.topic.id === "live_board");
    if (lb) return lb.topic;
  }
  if (
    /\breturn to sharepoint\b|\breturn (?:lane|writes?)\b/.test(qnEarly) &&
    !/\bfrom sharepoint\b/.test(qnEarly)
  ) {
    const del = ranked.find((h) => h.topic.id === "deliverables");
    if (del) return del.topic;
  }
  if (SHAREPOINTISH.test(q) || String(q).includes("from sharepoint")) {
    const ws = ranked.find((h) => h.topic.id === "workspace");
    if (ws) return ws.topic;
  }
  const qn = String(q || "");
  // Reuse questions share the word "promote" — keep them on the reuse topic.
  if (/\breuse\b/.test(qn) && !/\bpromote formless\b/.test(qn)) {
    const reuse = ranked.find((h) => h.topic.id === "reuse");
    if (reuse) return reuse.topic;
  }
  // Authored Promote already names Formations (pre-Detail) — Loop Monitor, not PC.
  if (/\bpromote\b/.test(qn)) {
    const promo = ranked.find((h) => h.topic.id === "promote_formations");
    if (promo) return promo.topic;
  }
  if (ranked[0].topic.id === "get_started" && ranked.length > 1) {
    return (ranked.find((h) => h.topic.id !== "get_started") || ranked[0]).topic;
  }
  return ranked[0].topic;
}

/** @param {object | null | undefined} provider */
export function workspaceProviderSource(provider) {
  if (provider && provider.source) return String(provider.source);
  if (provider && typeof provider.reset === "function") return "mock";
  if (provider && typeof provider.defaultSendBackFolder === "function") return "graph";
  return "mock";
}

/**
 * Picker chrome: live (delegated per-employee Graph, or gateway Graph) vs
 * practice (mock) when neither live lane is on.
 * @param {"delegated" | "graph" | "mock" | string} source
 */
export function sharepointPickerCopy(source) {
  const live = source === "graph" || source === "delegated";
  const personal = source === "delegated";
  return {
    live,
    title: live ? "Your Microsoft SharePoint" : "SharePoint (practice)",
    unsignedSub: personal
      ? "Your own OneDrive and team sites — your sign-in is the key"
      : live
        ? "Libraries on this Microsoft account"
        : "Practice browse — live SharePoint is not connected yet",
    connectTitle: live
      ? "Open the libraries on your Microsoft account"
      : "Practice files — live SharePoint is not connected yet",
    connectBody: personal
      ? "You signed in with your MDCC Microsoft account, so this shows YOUR OneDrive and the team sites you can open. Browse drawings, specs, and models, star a library you use often, then pull files into this bid."
      : live
        ? "Use the MDCC email you signed in with. Browse drawings, specs, and models, star a library you use often, then pull files into this bid."
        : "These are sample files so you can learn Pull. They are not your MDCC libraries. Do not wait on Chat and do not clear browser data. Use From my computer to keep working.",
    connectBtn: "Open my SharePoint",
    practiceBanner:
      "Practice files — not your live MDCC SharePoint. Use From my computer to keep working. Clearing data will not connect it.",
  };
}

export default {
  SHAREPOINT_HELP_TITLE,
  SHAREPOINT_HELP_KEYWORDS,
  SHAREPOINT_HELP_ANSWER,
  pickBestHelpTopic,
  workspaceProviderSource,
  sharepointPickerCopy,
};
