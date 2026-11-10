import { owningBidApiPrefix } from "./bid_api_prefix.js";
import { isBidBoundPrefix } from "./bid_prefix.js";
/**
 * As-of state + place graph — one line on Platform Command (slice A).
 * Reads GET /v1/runtime/state?prefix= — named rooms the tender said;
 * never a VLM building. Chat recites the last line, zero tokens.
 */
import { tr } from "./i18n.js";
import { PROCESS_UNKNOWN_POINTER } from "./process_action_pointers.js";
import { commandFacePrefix } from "./command_face_prefix.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { pathwayButton } from "./pathway_button.js";
import { bidContext } from "./state/stores.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";

export const STATE_ATTR = "data-runtime-state";
export const PLACES_ASKS = Object.freeze([
  "place graph",
  "named places",
  "named rooms",
  "what rooms did it read",
  "anong mga kwarto",
]);
export const PLACES_NOT_READ_YET =
  PROCESS_UNKNOWN_POINTER.message;

let _last = null;

export function lastRuntimeState() {
  return _last ? { ..._last } : null;
}
export function clearRuntimeState() {
  _last = null;
}
export function placesRecital(tr_ = (s) => s) {
  return _last && _last.line ? `${tr_("Places:")} ${_last.line}` : "";
}

export function matchPlacesAsk(text) {
  const t = String(text || "").trim().toLowerCase().replace(/['’]/g, "").replace(/\s+/g, " ");
  if (!t) return false;
  if (/\bplace graph\b/.test(t) || /\bnamed (?:places|rooms)\b/.test(t)) return true;
  if (/\bwhat rooms (?:did it |were )?read\b/.test(t)) return true;
  if (/\banong mga kwarto\b/.test(t) || /\bmga silid\b/.test(t)) return true;
  return false;
}

async function _gatewayJson(path) {
  const auth = await resolveGatewayAuth();
  if (!auth?.configured) throw new Error("gateway not configured");
  const r = await fetchWithDeadline(String(auth.gatewayUrl || "").replace(/\/+$/, "") + path, {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export async function fetchRuntimeState(prefix, opts = {}) {
  const pfx = owningBidApiPrefix(prefix);
  // Bare roots / _legacy umbrellas are not bids — the route 4xx's on them.
  if (!pfx || !isBidBoundPrefix(pfx)) return null;
  const gw = typeof opts.gatewayJson === "function" ? opts.gatewayJson : _gatewayJson;
  try {
    const body = await gw(`/v1/runtime/state?prefix=${encodeURIComponent(pfx)}`);
    if (!body || typeof body !== "object" || !String(body.line || "").trim()) return null;
    const mapped = {
      line: String(body.line),
      asOf: body.asOf || null,
      counts: body.places && body.places.counts ? body.places.counts : {},
      door: body.namesDoor && body.namesDoor.door ? String(body.namesDoor.door) : "unknown",
      namesDoor: body.namesDoor && typeof body.namesDoor === "object" ? body.namesDoor : null,
      tickets: body.tickets && typeof body.tickets === "object" ? body.tickets : null,
      decided: body.decided && typeof body.decided === "object" ? body.decided : null,
      read: body.read && typeof body.read === "object" ? body.read : null,
      places: body.places && typeof body.places === "object" ? body.places : null,
      catch: body.catch && typeof body.catch === "object" ? body.catch : null,
      runs: body.runs && typeof body.runs === "object" ? body.runs : null,
    };
    if (opts.remember !== false) _last = mapped;
    return mapped;
  } catch {
    return null;
  }
}

export function paintRuntimeState(host, state, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let el = host.querySelector(`[${STATE_ATTR}]`);
  if (!state) {
    el?.remove();
    _last = null;
    if (typeof opts.onPaint === "function") opts.onPaint(null);
    return null;
  }
  _last = state;
  if (!el) {
    el = doc.createElement("div");
    el.setAttribute(STATE_ATTR, "1");
    el.style.cssText = "margin-top:6px;font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-2, #b9c1cc);display:flex;flex-wrap:wrap;gap:6px;align-items:center";
    host.appendChild(el);
  }
  el.replaceChildren();
  const text = doc.createElement("span");
  text.dataset.runtimeStateLine = "1";
  text.textContent = state.asOf ? `${state.line} · ${tr("as of")} ${state.asOf}` : state.line;
  text.title = tr("Named rooms the tender said — typical × N is one node. Geometry is bound only when a path is attached. Never invented from lines or pixels.");
  el.appendChild(text);
  el.appendChild(pathwayButton(tr("Open RCD →"), { id: "rcd" }, { document: doc }));
  const catchBlock = state.catch && typeof state.catch === "object" ? state.catch : null;
  if (catchBlock && catchBlock.present && (Number(catchBlock.room_less_finishes) || (catchBlock.packets && catchBlock.packets.length))) {
    el.appendChild(pathwayButton(tr("Review / Approve on Platform Command →"), { id: "manufacturing" }, { document: doc }));
  }
  const d = state.decided;
  if (d && d.present && (Number(d.approved) || Number(d.rejected) || Number(d.held))) {
    el.appendChild(pathwayButton(tr("Open Decision Space →"), { id: "decision_space" }, { document: doc }));
  }
  if (typeof opts.onPaint === "function") opts.onPaint(state);
  return el;
}

export function attachRuntimeState(host, opts = {}) {
  if (!host) return { note() {}, clear() {}, dispose() {} };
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
  const refresh = async () => {
    if (!active) return;
    const s = await fetchRuntimeState(prefix(), { gatewayJson: opts.gatewayJson });
    if (!active || host.isConnected === false) return;
    paintRuntimeState(host, s, { onPaint: opts.onPaint });
  };
  const off = subscribeBidContext({
    isVisible: typeof opts.isVisible === "function" ? opts.isVisible : () => active,
    refresh: () => void refresh(),
    also: ["ingest:row_added", "decision:row_added"],
  });
  return {
    note() {
      active = true;
      void refresh();
    },
    clear() {
      active = false;
      paintRuntimeState(host, null, { onPaint: opts.onPaint });
    },
    dispose() {
      active = false;
      try {
        off?.();
      } catch {
        /* best-effort */
      }
    },
  };
}
