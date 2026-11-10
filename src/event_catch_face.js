/**
 * Catch face — engine split + room-less finishes on boards and Chat.
 * EVENT_CATCH.md. State wins when state.catch is present.
 */

import { tr } from "./i18n.js";
import { lastRuntimeState } from "./runtime_state_face.js";
import { REVIEW_APPROVE_PLATFORM_LABEL } from "./process_vocabulary.js";
import {
  EVENT_CATCH_ABSENT,
  EVENT_CATCH_FACE,
  EVENT_CATCH_GLM_GLANCE,
  EVENT_CATCH_LLM_HEAVY,
  EVENT_CATCH_OE,
  EVENT_CATCH_ONE_LINER,
  EVENT_CATCH_SPLIT_MISSING,
  EVENT_CATCH_RCD_ONE,
  EVENT_CATCH_UQ_SOURCE,
} from "./event_catch_talk.js";

export {
  EVENT_CATCH_ABSENT,
  EVENT_CATCH_DESK,
  EVENT_CATCH_FACE,
  EVENT_CATCH_GATES,
  EVENT_CATCH_GLM_GLANCE,
  EVENT_CATCH_LLM_HEAVY,
  EVENT_CATCH_OE,
  EVENT_CATCH_ONE_LINER,
  EVENT_CATCH_RCD_ONE,
  EVENT_CATCH_SPLIT_MISSING,
  EVENT_CATCH_UQ,
  EVENT_CATCH_UQ_SOURCE,
} from "./event_catch_talk.js";

export const CATCH_ATTR = "data-event-catch";

/**
 * @param {string} text
 * @returns {boolean}
 */
export function matchCatchAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (/^how (?:do i|to)\b/.test(t) || /^paano\b/.test(t)) return false;
  if (/\bplace graph\b/.test(t) || /\bnamed (?:places|rooms)\b/.test(t)) return false;
  if (/\bremaining slack\b/.test(t) || /\bwhat does (?:the )?xeokit show\b/.test(t)) return false;
  if (/\bcatch (?:the )?(?:stream|packet|proposal)/.test(t)) return true;
  if (/\bwhat should i catch\b/.test(t) || /\bano ang catch\b/.test(t)) return true;
  if (/\bengine split\b/.test(t) || /\broom-less finish/.test(t)) return true;
  if (/\bentanglement\b/.test(t) && /\b(fff|catch|proposal|uq)\b/.test(t)) return true;
  if (/\boe walk\b/.test(t) || /\bfff options\b/.test(t)) return true;
  if (/\bformations formula\b/.test(t) || /\bno formula for (?:detail|formations)\b/.test(t)) return true;
  if (/\bglm glance\b/.test(t) || /\bfff proposer\b/.test(t)) return true;
  if (/\buq compute\b/.test(t) || /\bone leftover cluster\b/.test(t)) return true;
  if (/\bas-built leftover\b/.test(t) || /\brcd(?:¹|1)? baseline\b/.test(t)) return true;
  if (/\bsharepoint leftover\b/.test(t) || /\bfff pattern development\b/.test(t)) return true;
  if (/\bone rcd source\b/.test(t) || /\bsecond rcd\b/.test(t) || /\bno more rcd\s*2\b/.test(t)) return true;
  if (/\bagile rcd\b/.test(t)) return true;
  return false;
}

/**
 * @param {{ catch?: { present?: boolean, line?: string, room_less_finishes?: number, engine?: object } }|null|undefined} state
 */
export function catchStateLine(state) {
  const block = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  if (block && block.present && String(block.line || "").trim()) return String(block.line);
  return "";
}

export function catchRecital(tr_ = (s) => s) {
  const line = catchStateLine(lastRuntimeState());
  if (!line) return "";
  return /^catch:/i.test(line) ? line : `${tr_("Catch:")} ${line}`;
}

/**
 * @returns {{ answer: string, buttonLabel: string, pathwayId: string }}
 */
export function buildCatchReply() {
  const look = tr("Chat can read this bid's status. It won't take actions for you.");
  const line = catchRecital(tr);
  const leans = catchLeansLine(lastRuntimeState()?.catch?.leans);
  const lines = [
    tr(EVENT_CATCH_FACE),
    tr(EVENT_CATCH_OE),
    tr(EVENT_CATCH_GLM_GLANCE),
    tr(EVENT_CATCH_UQ_SOURCE),
    tr(EVENT_CATCH_RCD_ONE),
    line || tr(EVENT_CATCH_ABSENT),
  ];
  if (leans) lines.push(leans);
  lines.push(look);
  return {
    answer: lines.join("\n"),
    buttonLabel: tr(REVIEW_APPROVE_PLATFORM_LABEL),
    pathwayId: "manufacturing",
  };
}

const LEAN_FACE = Object.freeze({
  form: "Form",
  formless: "Formless",
  fix: "Fix",
  undecided: "undecided",
});

/** Packet lean as an FFF reading. Empty when the row has no lean. */
export function leanReading(lean) {
  const k = String(lean || "").trim().toLowerCase();
  return LEAN_FACE[k] || "";
}

/**
 * Counts on state.catch.leans — a reading, never a percent.
 * @param {{ form?: number, formless?: number, fix?: number, undecided?: number }|null|undefined} leans
 */
export function catchLeansLine(leans) {
  if (!leans || typeof leans !== "object") return "";
  const form = Number(leans.form);
  const formless = Number(leans.formless);
  const fix = Number(leans.fix);
  const und = Number(leans.undecided);
  if (![form, formless, fix, und].some((n) => Number.isFinite(n))) return "";
  return `FFF reading: Form ${Number.isFinite(form) ? form : 0} · Formless ${Number.isFinite(formless) ? formless : 0} · Fix ${Number.isFinite(fix) ? fix : 0} · undecided ${Number.isFinite(und) ? und : 0} — authored kind wins`;
}

/**
 * Ticket / yield bits — interiors vs llm vs room-less. Never a percent.
 * @param {{ rows_with_values_by_engine?: object, room_less_finishes?: number }|null|undefined} yld
 * @returns {string[]}
 */
export function catchYieldBits(yld) {
  const y = yld && typeof yld === "object" ? yld : {};
  const bits = [];
  const by = y.rows_with_values_by_engine;
  if (by && typeof by === "object") {
    const interiors = Number(by.interiors);
    const llm = Number(by.llm);
    const bind = Number(by.bind);
    if (Number.isFinite(interiors) || Number.isFinite(llm)) {
      let s = `interiors ${Number.isFinite(interiors) ? interiors : 0} · llm ${Number.isFinite(llm) ? llm : 0}`;
      if (Number.isFinite(bind) && bind) s += ` · bind ${bind}`;
      bits.push(s);
    }
  }
  const roomLess = Number(y.room_less_finishes);
  if (Number.isFinite(roomLess) && roomLess > 0) bits.push(`${roomLess} room-less finishes`);
  return bits;
}

/** Yield object from a ticket, yield_summary, or state.tickets.open_items[0]. */
export function yieldEngineBlock(ticketOrYld) {
  if (!ticketOrYld || typeof ticketOrYld !== "object") return null;
  if (ticketOrYld.yield_summary && typeof ticketOrYld.yield_summary === "object") {
    const ys = ticketOrYld.yield_summary;
    if (ys.yield && typeof ys.yield === "object") return ys.yield;
    return ys;
  }
  if (ticketOrYld.yield && typeof ticketOrYld.yield === "object") return ticketOrYld.yield;
  if (ticketOrYld.rows_with_values_by_engine) return ticketOrYld;
  const items = ticketOrYld.tickets && Array.isArray(ticketOrYld.tickets.open_items)
    ? ticketOrYld.tickets.open_items
    : ticketOrYld.open_items;
  if (Array.isArray(items) && items[0]) return yieldEngineBlock(items[0]);
  return null;
}

/**
 * Soft gate copy — warn, never disable. Empty when the split is visible and not GLM-heavy.
 * @param {object|null|undefined} ticketOrYld
 */
export function catchApproveWarn(ticketOrYld) {
  const y = yieldEngineBlock(ticketOrYld);
  const by = y && y.rows_with_values_by_engine;
  if (!by || typeof by !== "object") return EVENT_CATCH_SPLIT_MISSING;
  const interiors = Number(by.interiors);
  const llm = Number(by.llm);
  const interiorsN = Number.isFinite(interiors) ? interiors : 0;
  if (Number.isFinite(llm) && llm > interiorsN) return EVENT_CATCH_LLM_HEAVY;
  return "";
}

/**
 * @param {HTMLElement|null|undefined} host
 * @param {string} line
 * @param {{ document?: Document, tr?: (s: string) => string, pathwayButton?: Function }} [opts]
 */
export function paintCatchLine(host, line, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  if (!doc?.createElement) return null;
  const t = typeof opts.tr === "function" ? opts.tr : (s) => s;
  const text = String(line || "").trim();
  const prev = host.querySelector?.(`[${CATCH_ATTR}]`);
  if (!text) {
    prev?.remove();
    return null;
  }
  const wrap = prev || doc.createElement("div");
  wrap.setAttribute(CATCH_ATTR, "1");
  wrap.className = "vcat-hint";
  wrap.style.cssText =
    "margin:6px 0 8px;font-size:var(--lux-fs-xs, 0.8rem);color:#f5c97c;font-weight:600;line-height:1.35";
  wrap.replaceChildren();
  wrap.appendChild(doc.createTextNode(text));
  if (typeof opts.pathwayButton === "function") {
    wrap.appendChild(doc.createTextNode(" "));
    wrap.appendChild(
      opts.pathwayButton(t(REVIEW_APPROVE_PLATFORM_LABEL), { id: "manufacturing" }, { document: doc }),
    );
  }
  if (!prev) host.appendChild(wrap);
  return wrap;
}

export default {
  CATCH_ATTR,
  EVENT_CATCH_ONE_LINER,
  buildCatchReply,
  catchApproveWarn,
  catchLeansLine,
  catchRecital,
  catchStateLine,
  catchYieldBits,
  matchCatchAsk,
  paintCatchLine,
  yieldEngineBlock,
};
