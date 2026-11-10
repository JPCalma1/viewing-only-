/**
 * NS-196 round 1 (11-09 audit B2): Ctrl/⌘+K go-to mode, loaded on demand.
 *
 * This module is NOT in the entry chunk: llm_panel.js dynamic-imports it only
 * when the viewer opt-in is on, so the entry pays nothing while the feature
 * is off (R12). The opt-in check lives here (chatGotoEnabled); callers that
 * must decide before loading use a tiny inline check and then import().
 *
 * Opt-in: ?chat_goto=1, localStorage luxon.chat_goto = "1", or
 * window.__LUXON_CHAT_GOTO. Off binds no shortcut and the send path never
 * reads gotoMode.
 */
import { SURFACE_IDS } from "../layout/surfaces.js";
import { parseChatIntent } from "../chat_actions.js";
import { setChatGotoModule } from "../chat_local_turn.js";
import { optInOn } from "../lib/opt_in.js";

export function chatGotoEnabled(search) {
  return optInOn("chat_goto", search);
}

/**
 * Go-to mode resolves the text as a destination address — a `panel=` fragment
 * or a surface id — never as an LLM ask.
 * @returns {{ id: string } | null}
 */
export function resolveChatGoto(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const m = raw.match(/[?&]panel=([A-Za-z0-9_]+)/) || raw.match(/^panel=([A-Za-z0-9_]+)/);
  const candidate = String(m?.[1] || raw)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!candidate) return null;
  if (SURFACE_IDS.includes(candidate)) return { id: candidate };
  const intent = parseChatIntent(raw);
  return intent ? { id: intent.id } : null;
}

/**
 * H6 NS-196: a real sentence per destination. The reply must not reuse a
 * pathway button label ("Open Versions →", "Add files →") as a noun — that
 * read "Opened Open Versions →." Each id maps to the place it opens.
 */
const DESTINATION_NOUN = {
  versions: "Versions",
  onm: "ONM",
  rcd: "RCD",
  components: "the STEP library",
  decision_space: "Decision Space",
  loop_monitor: "Loop Monitor",
  ea: "Release sign-off",
  chat: "Chat",
  help: "Help",
  bid_upload: "the file upload",
  outputs: "Outputs",
  procurement: "Purchase Orders",
  vendor_catalog: "Vendors",
  vendor_self_register: "vendor registration",
  vendor_links: "Vendor Links",
  deliverables: "Deliverables",
  withdraw: "Withdraw approval",
  manufacturing: "Platform Command",
  live_board: "the Live board",
  factories: "Factories",
  docs: "Document Control",
  files: "Files",
  platform_command: "Platform Command",
};

export function chatGotoSentence(id) {
  const key = String(id || "").trim();
  const noun = DESTINATION_NOUN[key] || key.replace(/_/g, " ");
  return `Opened ${noun}.`;
}

export function bindChatGotoShortcut(doc = typeof document !== "undefined" ? document : null) {
  if (!doc || typeof doc.addEventListener !== "function") return () => {};
  const onKey = (e) => {
    // The opt-in is read at event time too, so a listener bound before the
    // flag flips never acts with the flag off.
    if (!chatGotoEnabled()) return;
    if ((e.ctrlKey || e.metaKey) && String(e.key || "").toLowerCase() === "k") {
      const input = doc.querySelector("#chat_panel .llm-input, [data-chat-input]");
      if (input && typeof input.focus === "function") {
        e.preventDefault();
        input.dataset.gotoMode = "true";
        input.focus();
      }
    }
  };
  doc.addEventListener("keydown", onKey);
  return () => doc.removeEventListener("keydown", onKey);
}

// Register this module as the send path's go-to resolver as soon as it loads,
// so tryHandleLocalChatTurn can resolve synchronously without importing it.
setChatGotoModule({ chatGotoEnabled, resolveChatGoto, chatGotoSentence });
