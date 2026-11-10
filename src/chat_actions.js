/**
 * chat_actions.js — the conversational "operating layer" for the chat panel.
 *
 * Two capabilities turn the read-only chat into something you can DRIVE the
 * platform with, without adding a second LLM stack or any write path:
 *
 *   1. parseChatIntent(text) — deterministic natural-language → navigation.
 *      "open governance", "take me to deliverables", "show vendors" resolve to
 *      a real `request:open_panel` target (one of the registered drawer
 *      panels). It is intentionally CONSERVATIVE: genuine questions ("which
 *      drawings were replaced?", "summarise the bid") return null and fall
 *      through to the LLM. This runs client-side and works even in mock/offline
 *      mode — you can navigate by talking before a gateway is ever connected,
 *      and it costs zero tokens.
 *
 *   2. renderAssistantReply(bodyEl, text, …) — turns the citation tokens the
 *      gateway already teaches the model to emit ([doc:…], [lane:…], [run:…])
 *      into clickable deep-links that publish `request:open_panel`. `[entity:…]`,
 *      `[scene:…]`, `[boq:…]`, and `[grp:…]` also steer the scene, the left
 *      scope, or a middle preview. `[pkg:…]` and `[mat:…]` stay static chips.
 *
 * Every navigation target is an existing, tested panel id and every action
 * goes through the shared eventBus deep-link contract, so behaviour stays
 * consistent with the rest of the shell. No DOM globals are required: callers
 * inject `document` + `publish` so this unit-tests without a browser.
 */

import { getActiveAccount } from "./auth.js";
import {
  extractCompassLinksFromText,
  MCP_COMPASS_CITE_CSS,
  paintMcpCompassCitations,
} from "./chat_mcp_compass_ux.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { assistantDisconnectState } from "./gateway_connect_reason.js";
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { PHONE_MAX_PX } from "./phone_layout.js";
import { activateWayfindingBid, parseProjectWayfindingIntent } from "./project_wayfinding.js";
import { surfaceAddress } from "./layout/surfaces.js";

/**
 * Natural-language navigation map. Each entry points at a real, registered
 * drawer panel id (see drawer.js). `buttonLabel` matches the "Open X →"
 * pathway convention so it picks up the Filipino dictionary like every other
 * pathway affordance.
 *
 * @typedef {{ id: string, panelLabel: string, buttonLabel: string, keywords: string[] }} NavIntent
 * @type {NavIntent[]}
 */
export const NAV_INTENTS = [
  {
    id: "ea",
    panelLabel: "Release sign-off (founder)",
    buttonLabel: "Open Release sign-off (founder) →",
    keywords: [
      "governance",
      "approvals",
      "approval gate",
      "ea console",
      "run governance",
    ],
  },
  {
    id: "withdraw",
    panelLabel: "Deliverables",
    buttonLabel: "Open Deliverables →",
    keywords: ["deliverables", "deliverable", "release package", "sign-off", "sign off", "handover", "issue package"],
  },
  {
    id: "procurement",
    panelLabel: "Purchase Orders",
    buttonLabel: "Open Purchase Orders →",
    keywords: ["purchase orders", "purchase order", "purchase order log", "rfq", "procurement order"],
  },
  {
    id: "manufacturing",
    panelLabel: "Platform Command",
    buttonLabel: "Open Platform Command →",
    keywords: [
      "platform command",
      "command centre",
      "command center",
      "shared problem board",
      "problem board",
      "fff wip",
      "fff",
      "form formless fix",
      "manufacturing",
      "manufacturing dashboard",
      "fabrication readiness",
      "production schedule",
      "factory alignment",
      "production governance",
      "sos production",
      "sos 5",
      // Note: do not use "sos ⑤" — _norm strips the circled digit to bare "sos".
      "sos rung 5",
    ],
  },
  {
    id: "vendor_catalog",
    panelLabel: "Vendors",
    buttonLabel: "Open Vendors →",
    keywords: ["vendors", "vendor", "suppliers", "supplier", "vendor catalog", "vendor catalogue", "manufacturers", "fabricators"],
  },
  {
    id: "decision_space",
    panelLabel: "Decision Space",
    buttonLabel: "Open Decision Space →",
    keywords: ["decide", "decision space", "decision-space", "alternatives", "trade-off", "trade off", "tradeoffs", "runtime loop", "tool loop", "runtime tools", "ribbon", "next best action"],
  },
  {
    id: "vendor_links",
    panelLabel: "Vendor Links",
    buttonLabel: "Open Vendor Links →",
    keywords: ["vendor links", "vendor link", "link vendors", "auto-link", "auto link", "product links", "link products to parts"],
  },
  {
    id: "docs",
    panelLabel: "Document Control",
    buttonLabel: "Open Document Control →",
    keywords: ["document control", "documents", "drawing register", "revisions", "superseded drawings", "doc control"],
  },
  {
    id: "components",
    panelLabel: "STEP library",
    buttonLabel: "Open STEP library →",
    keywords: [
      "step library",
      "components",
      "parts list",
      "library growth",
      "across projects",
      "bill of materials",
      "fabrication order",
      "parts bank",
    ],
  },
  {
    id: "loop_monitor",
    panelLabel: "Loop Monitor",
    buttonLabel: "Open Loop Monitor →",
    keywords: [
      "loop monitor",
      "pattern family",
      "sos 2",
      // Note: do not use "sos ②" — _norm strips the circled digit to bare "sos".
      "sos rung 2",
      "component mapping",
      "family posture",
      "promote formless",
      "formless kits",
      "promote kits",
    ],
  },
  {
    id: "step_decisions",
    panelLabel: "STEP Decisions",
    buttonLabel: "Open STEP Decisions →",
    keywords: [
      "step decisions",
      "step decision",
      "fab handoff",
      "fabrication handoff",
      "step handoff",
      "sos handoff",
      "accept compound",
      "compound accept",
    ],
  },
  {
    id: "onm",
    panelLabel: "ONM",
    buttonLabel: "Open ONM →",
    keywords: [
      "onm",
      "open naming matrix",
      "naming matrix",
      "open naming",
      "ass family matrix",
      "bind compound",
      "bind compound step",
      "compound step",
      "compounded step",
      "assign y parts",
      "y part",
      "seed from rcd",
      "seed onm",
      "aggregation plan",
      "aggregation planning",
      "aggregate family",
      "plan aggregate",
    ],
  },
  {
    id: "help",
    panelLabel: "Help",
    buttonLabel: "Open Help →",
    keywords: [
      "help",
      "how do i start",
      "guided first run",
      "interior dfma help",
    ],
  },
  {
    id: "rcd",
    panelLabel: "Reference Conditions",
    buttonLabel: "Open Reference Conditions →",
    keywords: [
      "rcd",
      "reference condition",
      "reference conditions",
      "reference condition data",
      "baseline",
      "design baseline",
      "project baseline",
      "site instances",
      "rcd2",
      "rcd 2",
      "rcd site",
      "save rcd2",
      "author site instances",
    ],
  },
  {
    id: "versions",
    panelLabel: "Versions",
    buttonLabel: "Open Versions →",
    keywords: [
      "versions",
      "snapshots",
      "snapshot",
      "publish history",
      "open a bid",
      "open bid",
      "open this bid",
    ],
  },
  {
    id: "bid_upload",
    panelLabel: "Bid Upload",
    buttonLabel: "Open Bid Upload →",
    keywords: [
      "upload",
      "add data",
      "ingest",
      "import files",
      "new bid",
      "add files",
      "from sharepoint",
      "open sharepoint",
      "connect sharepoint",
      "sharepoint files",
    ],
  },
  {
    id: "files",
    panelLabel: "Files",
    buttonLabel: "Open Files →",
    keywords: ["files", "file browser", "outputs browser"],
  },
  {
    id: "reuse_galaxy",
    panelLabel: "Reuse galaxy",
    buttonLabel: "Open Reuse galaxy →",
    keywords: ["reuse galaxy", "reuse", "similar assemblies", "reuse ratio"],
  },
  {
    id: "chat",
    panelLabel: "Chat settings",
    buttonLabel: "Open Chat settings →",
    keywords: ["connect gateway", "gateway url", "service url", "access token", "chat settings"],
  },
];

/** Question / informational lead-ins — if present we do NOT navigate.
 *  Taglish question words included (field feedback 2026-08-27): a Filipino
 *  question with an English panel word must never open a panel. */
const STRONG_Q = new Set([
  "which", "what", "what's", "whats", "why", "how", "who", "when", "whom", "whose",
  "bakit", "ano", "anong", "sino", "paano", "saan", "nasaan", "kailan",
]);
const LEAD_Q = new Set([
  "is", "are", "am", "do", "does", "did", "can", "cannot", "can't", "could", "would", "should", "will",
  "list", "explain", "tell", "find", "count", "compare", "summarise", "summarize", "describe", "define",
]);

/** Imperative cues that signal the user wants to GO somewhere (navigation). */
const ACTION_VERBS = [
  "open", "open up", "show", "show me", "go", "go to", "goto", "navigate", "launch",
  "view", "see", "switch", "switch to", "bring", "bring up", "jump", "jump to",
  "take me to", "take me", "pull up", "reveal", "display",
];

/** Collapse punctuation to single spaces so phrase matching ignores `.`/`-`/`,`. */
function _norm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Whole-phrase containment on the punctuation-normalised string. */
function _hasPhrase(normPadded, phrase) {
  const p = _norm(phrase);
  if (!p) return false;
  return normPadded.includes(` ${p} `);
}

/**
 * Parse a chat message into a navigation intent, or return null when the
 * message is a genuine question / not a command. Deterministic + side-effect
 * free so it is safe to call on every keystroke-send.
 *
 * @param {string} text
 * @param {NavIntent[]} [intents]
 * @returns {{ id: string, panelLabel: string, buttonLabel: string, payload: { id: string }, matched: string } | null}
 */
export function parseChatIntent(text, intents = NAV_INTENTS) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower.includes("?")) return null;

  const words = lower.split(/[^a-z0-9']+/).filter(Boolean);
  if (!words.length) return null;
  if (words.some((w) => STRONG_Q.has(w))) return null;

  const wayfinding = parseProjectWayfindingIntent(raw);
  if (wayfinding) {
    return {
      id: "versions",
      panelLabel: wayfinding.label,
      buttonLabel: `${tr("Switch to")} ${wayfinding.label} →`,
      address: `${surfaceAddress("versions")}&bid=${encodeURIComponent(wayfinding.prefix || "")}`,
      payload: {
        id: "versions",
        project: wayfinding.project,
        bid: wayfinding.bid,
        prefix: wayfinding.prefix,
      },
      matched: wayfinding.label,
      wayfinding,
    };
  }

  if (LEAD_Q.has(words[0])) return null;

  const norm = _norm(lower);
  const padded = ` ${norm} `;

  let best = null;
  for (const intent of intents) {
    for (const kw of intent.keywords) {
      if (intent.id === "components" && kw === "components" && /offsite component/.test(norm)) {
        continue;
      }
      if (_hasPhrase(padded, kw) && (!best || _norm(kw).length > _norm(best.kw).length)) {
        best = { intent, kw };
      }
    }
  }
  if (!best) return null;

  const hasVerb = ACTION_VERBS.some((v) => _hasPhrase(padded, v));
  const bareNav = norm === _norm(best.kw);
  if (!hasVerb && !bareNav) return null;

  return {
    id: best.intent.id,
    panelLabel: best.intent.panelLabel,
    buttonLabel: best.intent.buttonLabel,
    address: surfaceAddress(best.intent.id),
    payload: { id: best.intent.id },
    matched: best.kw,
  };
}

const VERSIONS_LOAD_ASK = /could not load (projects|bids|versions|snapshots)|check connection in chat settings|bids (don't|do not|did not|won't|wont) load|versions (won't|wont|will not|did not) load/i;

/** True when the employee is asking about the Versions list failure. */
export function versionsLoadAsk(text) {
  return VERSIONS_LOAD_ASK.test(String(text || "").replace(/\s+/g, " ").trim());
}

/**
 * Session first. A signed-in employee is not given sign-in steps for this error.
 * @returns {string}
 */
export function versionsLoadAskReply() {
  const session = assistantDisconnectState();
  if (!session.credentialsFresh) {
    return tr("This tab was signed out. Sign in again, then open Versions.");
  }
  if (!session.signedIn) {
    return tr("Not signed in. Sign in with Microsoft, then open Versions.");
  }
  let who = "";
  try {
    const account = getActiveAccount();
    who = account?.username || account?.name || "";
  } catch {
    who = "";
  }
  const base = tr(
    "You are signed in. This Versions error is not a sign-in step. Open Versions again. Report this copies the status, the time, and the build.",
  );
  return who ? `${base} (${who})` : base;
}

// ---------------------------------------------------------------------------
// Citation rendering
// ---------------------------------------------------------------------------

/** Recognised citation tokens emitted by the gateway system prompt. */
export const CITATION_RE = /\[(doc|scene|boq|pkg|grp|entity|lane|run|mat):([^\]\n]+)\]/g;

/**
 * Citation kinds that resolve to a single-click destination. The rest render
 * as static chips (visible, but not dead links). Each factory returns a
 * `request:open_panel` payload aimed at an existing panel.
 */
const CLICKABLE = {
  doc: (v) => ({ id: "docs", docId: v }),
  lane: () => ({ id: "manufacturing" }),
  run: () => ({ id: "orchestrator" }),
  entity: (v) => ({ id: "decision_space", entityId: v }),
  scene: (v) => ({ id: "components", sceneId: v }),
  boq: (v) => ({ id: "boq", boqLineId: v }),
  grp: (v) => ({ id: "decision_space", group: v }),
};

function panesActive(doc) {
  return (
    doc?.documentElement?.getAttribute("data-layout") === "panes" &&
    !doc.defaultView?.matchMedia?.(`(max-width: ${PHONE_MAX_PX}px)`)?.matches
  );
}

function activateCitation(kind, val, publish, doc) {
  if (kind === "entity") publish("panes:entity_picked", { entityId: val });
  else if (kind === "boq") {
    publish(TOPICS.PANES_TRANSFORM_PREVIEW, {
      id: "boq_citation",
      title: val,
      targetIds: [val],
      objectIds: [val],
      source: "boq",
      panelId: "boq",
    });
  } else if (kind === "doc" || kind === "grp") {
    publish(TOPICS.PANES_TRANSFORM_PREVIEW, {
      id: `${kind}_citation`,
      title: val,
      targetIds: [val],
      objectIds: [val],
      source: "pdf",
      panelId: kind === "doc" ? "docs" : "decision_space",
    });
  }
  const dest = CLICKABLE[kind]?.(val);
  if (dest) {
    const openMsg = { ...dest, source: "chat_citation" };
    publish("request:open_panel", openMsg);
    if (kind === "grp" && publish !== _publishFallback) {
      try {
        eventBus.publish("request:open_panel", openMsg);
      } catch {
        /* best-effort focus notify */
      }
    }
  }
  if (kind === "entity") {
    return Promise.all([import("./viewer_climb_steer.js"), import("./viewer_main_state.js")]).then(
      ([{ steerSceneToMove }, { S }]) => {
        try {
          steerSceneToMove(S._viewer, { objectIds: [val] });
        } catch {
          /* look-only steer */
        }
      },
    );
  }
  if (kind === "scene" && panesActive(doc)) {
    return import("./panes_left_control.js").then(({ readLeftControlSnapshot, setPanesLeftScope }) => {
      const snap = readLeftControlSnapshot();
      const places = snap?.places || [];
      const matched = places.find((p) => p.id === val || p.label === val);
      const pill = doc?.querySelector?.(`[data-panes-place-pill="${val}"]`);
      if (!snap?.present || matched || pill) {
        setPanesLeftScope({ place: matched?.id || val }, doc);
      }
    });
  }
  if (kind === "doc" && panesActive(doc)) {
    return import("./panes_left_control.js").then(({ readLeftControlSnapshot, setPanesLeftScope }) => {
      const sheets = readLeftControlSnapshot()?.sheets || [];
      const matched = sheets.find((s) => s.id === val || s.label === val);
      const pill = doc?.querySelector?.(`[data-panes-sheet-pill="${val}"]`);
      if (matched || pill) {
        setPanesLeftScope({ sheet: matched?.id || val }, doc);
      }
    });
  }
  return Promise.resolve();
}

const CITE_STYLE_ID = "luxon-chat-cite-styles";
export const CITE_CSS = `.llm-cite{font-size:.92em;border-radius:var(--lux-r-ctl, 4px);padding:0 3px;margin:0 1px}.llm-cite-link{display:inline;background:var(--lux-move-bg, #2a3544);color:var(--lux-move-fg, #9bd3ff);border:1px solid var(--lux-move-border, #3d5a78);border-radius:var(--lux-r-ctl, 4px);cursor:pointer;font-family:inherit;transition:border-color var(--luxon-motion-fast, 0.12s) var(--luxon-ease-standard, ease),background var(--luxon-motion-fast, 0.12s) var(--luxon-ease-standard, ease)}.llm-cite-link:hover{border-color:var(--lux-move, #4a90e2)}.llm-cite-link:focus-visible{outline:2px solid var(--lux-focus, #4a90e2);outline-offset:1px}.llm-cite-link[data-cite-kind="entity"],.llm-cite-link[data-cite-kind="scene"]{border-color:var(--lux-move, #4a90e2)}.llm-cite-link[data-cite-kind="boq"],.llm-cite-link[data-cite-kind="grp"]{background:var(--lux-check-bg, #3a3520);color:var(--lux-check-fg, #ffe08a);border-color:var(--lux-check-border, #7a6520)}.llm-cite-static{background:var(--lux-surface-raised, #1f232b);color:var(--lux-text-muted, #9aa0a6);border:1px dashed var(--lux-border, #3a3f48)}${MCP_COMPASS_CITE_CSS}`;

function ensureCiteStyles(doc) {
  if (!doc || typeof doc.getElementById !== "function") return;
  let styleEl = doc.getElementById(CITE_STYLE_ID);
  if (!styleEl) {
    styleEl = doc.createElement("style");
    styleEl.id = CITE_STYLE_ID;
    (doc.head || doc.body || doc.documentElement)?.appendChild(styleEl);
  }
  if (styleEl.textContent !== CITE_CSS) styleEl.textContent = CITE_CSS;
}

function _publishFallback(topic, payload) {
  try {
    eventBus.publish(topic, payload);
  } catch {
    /* best-effort */
  }
}

/**
 * Render assistant reply text into `bodyEl`, converting citation tokens into
 * clickable deep-links (where a destination exists) or static reference chips
 * (where one does not). Plain text between tokens is preserved verbatim.
 *
 * @param {HTMLElement} bodyEl
 * @param {string} text
 * @param {{ document?: Document, publish?: (topic: string, payload: object) => void }} [opts]
 * @returns {HTMLElement} bodyEl
 */
export function renderAssistantReply(bodyEl, text, opts = {}) {
  if (!bodyEl) return bodyEl;
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  const publish = typeof opts.publish === "function" ? opts.publish : _publishFallback;
  if (!doc) {
    bodyEl.textContent = String(text ?? "");
    return bodyEl;
  }
  ensureCiteStyles(doc);
  bodyEl.textContent = "";

  const extracted = extractCompassLinksFromText(text);
  const s = extracted.cleanText;
  let last = 0;
  let m;
  CITATION_RE.lastIndex = 0;
  while ((m = CITATION_RE.exec(s)) !== null) {
    if (m.index > last) bodyEl.appendChild(doc.createTextNode(s.slice(last, m.index)));
    const kind = m[1];
    const val = String(m[2] || "").trim();
    const token = m[0];
    const destFactory = CLICKABLE[kind];
    if (destFactory && val) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "llm-cite llm-cite-link";
      btn.textContent = token;
      btn.dataset.citeKind = kind;
      btn.dataset.citeVal = val;
      btn.addEventListener("click", () => {
        btn._luxonCite = activateCitation(kind, val, publish, doc);
      });
      bodyEl.appendChild(btn);
    } else {
      const span = doc.createElement("span");
      span.className = "llm-cite llm-cite-static";
      span.textContent = token;
      bodyEl.appendChild(span);
    }
    last = m.index + token.length;
  }
  if (last < s.length) bodyEl.appendChild(doc.createTextNode(s.slice(last)));
  if (extracted.links.length) {
    paintMcpCompassCitations(bodyEl, extracted.links, {
      document: doc,
      publish,
      fetchReceipt: opts.fetchReceipt,
    });
  }
  return bodyEl;
}

/**
 * Parse a Co-Pilot query into a Right-pane transformation action when `panes` is active.
 * Dynamically delegates to `panes_copilot_transforms.js` so the entry bundle never grows.
 * @param {string} text
 * @param {{ document?: Document, publish?: (topic: string, payload: object) => void }} [opts]
 */
export function triggerCopilotTransformIfPanes(text, opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!panesActive(doc)) return null;
  return import("./panes_copilot_transforms.js")
    .then((m) => m.focusAndPreviewCopilotTransform(text, opts))
    .catch(() => null);
}

/**
 * Render a parsed navigation intent into `bodyEl`: a short lead-in plus a
 * pathway button that opens the target panel. Reuses pathwayButton so the
 * affordance looks and translates like every other deep-link in the shell.
 *
 * @param {HTMLElement} bodyEl
 * @param {ReturnType<typeof parseChatIntent>} intent
 * @param {{ document?: Document }} [opts]
 * @returns {HTMLElement} bodyEl
 */
export function renderIntentAction(bodyEl, intent, opts = {}) {
  if (!bodyEl || !intent) return bodyEl;
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) {
    bodyEl.textContent = `${intent.buttonLabel}`;
    return bodyEl;
  }
  bodyEl.textContent = "";
  bodyEl.appendChild(doc.createTextNode(`${tr("Taking you to:")} `));
  bodyEl.appendChild(pathwayButton(intent.buttonLabel, intent.payload, {
    document: doc,
    onClick: intent.wayfinding
      ? () => activateWayfindingBid(intent.wayfinding, { publish: opts.publish })
      : undefined,
  }));
  void triggerCopilotTransformIfPanes(intent.matched || intent.id, { document: doc });
  return bodyEl;
}
