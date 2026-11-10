/**
 * Platform Command + Chat overlay for RUNTIME_FIRST R4.
 * Read-only page under the tickets line — not a new drawer.
 */

import { tr } from "./i18n.js";
import { commandFacePrefix } from "./command_face_prefix.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { bidContext } from "./state/stores.js";
import { fetchTracePage } from "./traceability_client.js";
import { paintTracePage } from "./traceability_page.js";

export const TRACE_ATTR = "data-trace-face";
export const TRACE_OPEN_TOPIC = "request:open_trace";
export const TRACE_NOT_READ_YET =
  "No trace reading yet — open Platform Command; Read report paints the page.";

let _last = null;

export function lastTrace() {
  return _last ? { ..._last } : null;
}
export function clearTrace() {
  _last = null;
}

export function traceRecital(tr_ = (s) => s) {
  return _last && _last.run_id ? `${tr_("Read report on Platform Command")}: ${_last.run_id}` : "";
}

function _runFromTicket(ticket) {
  const dry = String(ticket?.dry_run_id || "").trim();
  if (dry.startsWith("dry-")) return dry;
  const tid = String(ticket?.ticket_id || "").trim();
  return tid.startsWith("rpt-") ? tid.slice(4) : "";
}

export function publishOpenTrace(detail, opts = {}) {
  const pub = opts.publish;
  const payload = {
    prefix: String(detail?.prefix || "").trim(),
    run_id: String(detail?.run_id || _runFromTicket(detail) || "").trim(),
    ticket_id: String(detail?.ticket_id || "").trim(),
  };
  try {
    if (typeof pub === "function") pub(TRACE_OPEN_TOPIC, payload);
    else if (typeof window !== "undefined") window.eventBus?.publish?.(TRACE_OPEN_TOPIC, payload);
  } catch {
    /* best-effort */
  }
  try {
    if (typeof pub === "function") pub("request:open_panel", { id: "manufacturing", source: "trace" });
    else if (typeof window !== "undefined") {
      window.eventBus?.publish?.("request:open_panel", { id: "manufacturing", source: "trace" });
    }
  } catch {
    /* best-effort */
  }
}

export function paintTraceChatLink(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let btn = host.querySelector("[data-trace-chat-open]");
  if (!btn) {
    btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "luxon-pathway-btn";
    btn.dataset.traceChatOpen = "1";
    btn.textContent = tr("Read report →");
    btn.addEventListener("click", () => {
      publishOpenTrace(
        { prefix: opts.prefix || selectBidPrefix() || "", run_id: opts.run_id || _last?.run_id },
        opts,
      );
    });
    host.appendChild(btn);
  }
  return btn;
}

export function paintTraceFace(host, page, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let el = host.querySelector(`[${TRACE_ATTR}]`);
  if (!page) {
    el?.remove();
    _last = null;
    return null;
  }
  _last = page;
  if (!el) {
    el = doc.createElement("div");
    el.setAttribute(TRACE_ATTR, "1");
    host.appendChild(el);
  }
  paintTracePage(el, page, { document: doc });
  return el;
}

export async function fetchAndPaintTrace(host, prefix, runId, opts = {}) {
  const pfx = String(prefix || "").trim();
  if (!pfx || !host) return null;
  const get = typeof opts.fetchTracePage === "function" ? opts.fetchTracePage : fetchTracePage;
  try {
    const page = await get(pfx, runId);
    if (!page) return null;
    return paintTraceFace(host, page, opts);
  } catch {
    return null;
  }
}

export function attachTraceability(host, opts = {}) {
  if (!host) return { note: () => {}, clear: () => {}, dispose: () => {}, open: () => {} };
  let active = false;
  const prefix = () => {
    try {
      return commandFacePrefix(
        selectBidPrefix(),
        typeof opts.getPrefix === "function" ? opts.getPrefix() : "",
      );
    } catch {
      return typeof opts.getPrefix === "function" ? String(opts.getPrefix() || "").trim() : "";
    }
  };
  const open = (detail = {}) => {
    const pfx = String(detail.prefix || prefix() || "").trim();
    const run = String(detail.run_id || "").trim();
    if (!pfx) return;
    active = true;
    void fetchAndPaintTrace(host, pfx, run, opts);
  };
  const subscribe = opts.subscribe;
  let offBus = () => {};
  try {
    if (typeof subscribe === "function") offBus = subscribe(TRACE_OPEN_TOPIC, open) || (() => {});
    else if (typeof window !== "undefined" && window.eventBus?.subscribe) {
      offBus = window.eventBus.subscribe(TRACE_OPEN_TOPIC, open) || (() => {});
    }
  } catch {
    offBus = () => {};
  }
  return {
    note() {
      active = true;
    },
    open,
    clear() {
      active = false;
      paintTraceFace(host, null);
    },
    dispose() {
      active = false;
      try {
        offBus?.();
      } catch {
        /* best-effort */
      }
    },
  };
}

export default {
  TRACE_ATTR,
  TRACE_NOT_READ_YET,
  TRACE_OPEN_TOPIC,
  attachTraceability,
  clearTrace,
  fetchAndPaintTrace,
  lastTrace,
  paintTraceChatLink,
  paintTraceFace,
  publishOpenTrace,
  traceRecital,
};
