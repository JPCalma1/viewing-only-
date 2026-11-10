/** Circuit bind reading — door + receipt lanes, never a URL path (P1 hop 10). */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

export const CIRCUIT_BIND_ATTR = "data-circuit-bind";

export const CIRCUIT_TRANSFORM_CLAUSE =
  "this circuit's transform — not an AEP AI dump";

export const CIRCUIT_NO_FOLDER_LABELS_LINE =
  "No Feed · RCD · Return labels on this pull — Bind that library";

export const CIRCUIT_OUTSIDE_LANE_LINE =
  "{n} file(s) in this pull are outside Feed · RCD · Return — they still minted because Bind was the whole library.";

const LANE_ORDER = ["feed", "rcd", "return"];
const LANE_TR = { feed: "Feed {n}", rcd: "RCD {n}", return: "Return {n}" };

/** @type {{ referenced?: object|null, pullFiles?: number|null, dsSource?: object|null, prefix?: string }|null} */
let _src = null;
/** @type {string} */
let _line = "";

function _n(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Door name only — never a URL path or a pin name (TARGET_STATE P1 hop 10). */
export function circuitDoorLabel(referenced) {
  const door = String(referenced?.door || "").trim().toLowerCase();
  if (door === "sharepoint") return tr("SharePoint");
  if (door === "local") return tr("local upload");
  if (door === "mixed") return tr("SharePoint + local");
  return "";
}

/**
 * @param {{ referenced?: object|null, pullFiles?: number|null, ingestEtl?: object|null, dsSource?: object|null, prefix?: string }} [src]
 */
export function circuitModel(src = {}) {
  const referenced = src.referenced && typeof src.referenced === "object" ? src.referenced : null;
  const door = String(referenced?.door || "").trim().toLowerCase();
  const bound = Boolean(door && door !== "unknown");
  const etl = src.ingestEtl && typeof src.ingestEtl === "object" ? src.ingestEtl : null;
  const pullFiles = _n(src.pullFiles != null ? src.pullFiles : etl && etl.files);
  const ds = src.dsSource && typeof src.dsSource === "object" && src.dsSource.present ? src.dsSource : null;
  return {
    referenced,
    bound,
    door,
    library: bound ? circuitDoorLabel(referenced) : "",
    pullFiles,
    lanes: laneBits(referenced),
    dsSource: ds,
    prefix: String(src.prefix || "").trim(),
  };
}

/** Folder labels already counted on the receipt. Omit zeros — never Feed 0. */
export function laneBits(referenced) {
  const lanes = referenced && typeof referenced === "object" ? referenced.lanes : null;
  if (!lanes || typeof lanes !== "object") return [];
  const bits = [];
  for (const key of LANE_ORDER) {
    const n = _n(lanes[key]);
    if (n != null && n > 0) bits.push(tr(LANE_TR[key]).replace("{n}", String(n)));
  }
  return bits;
}

/** Pull minus labeled folders. 0 when either count is missing — never invent. */
export function outsideLaneCount(model) {
  const m = model && typeof model === "object" ? model : {};
  const pull = _n(m.pullFiles);
  const lanes = m.referenced && typeof m.referenced === "object" ? m.referenced.lanes : null;
  if (pull == null || pull < 1 || !lanes || typeof lanes !== "object") return 0;
  let labeled = 0;
  let saw = false;
  for (const key of LANE_ORDER) {
    const n = _n(lanes[key]);
    if (n != null && n > 0) {
      saw = true;
      labeled += n;
    }
  }
  if (!saw) return 0;
  const outside = pull - labeled;
  return outside > 0 ? outside : 0;
}

/** Bound library with no Feed · RCD · Return on the receipt. */
export function circuitFolderLabelMove(model) {
  const m = model && typeof model === "object" && "bound" in model ? model : circuitModel(model || {});
  if (!m.bound || (Array.isArray(m.lanes) && m.lanes.length)) return null;
  return {
    line: tr(CIRCUIT_NO_FOLDER_LABELS_LINE),
    pathwayId: "files",
    buttonLabel: tr("Open Files — Bind that library →"),
  };
}

/**
 * One circuit line. Empty when there is nothing to manage (no door, no DS).
 * @param {ReturnType<typeof circuitModel>|object} [model]
 */
export function circuitLine(model) {
  const m = model && typeof model === "object" && "bound" in model ? model : circuitModel(model || {});
  const total = m.dsSource ? _n(m.dsSource.count) : null;
  if (!m.bound && (total == null || total < 1)) return "";

  const bits = [];
  if (m.bound && m.library) bits.push(tr("Bound to {door}").replace("{door}", m.library));
  else bits.push(tr("No SharePoint bind on this bid"));
  if (m.pullFiles != null) {
    bits.push(tr("{n} file(s) from that pull").replace("{n}", String(m.pullFiles)));
  }
  if (Array.isArray(m.lanes) && m.lanes.length) bits.push(...m.lanes);
  else if (m.bound) bits.push(tr(CIRCUIT_NO_FOLDER_LABELS_LINE));
  const outside = outsideLaneCount(m);
  if (outside) {
    bits.push(tr(CIRCUIT_OUTSIDE_LANE_LINE).replace("{n}", String(outside)));
  }
  if (total != null && total > 0) {
    bits.push(
      tr("Decision Space {n} rows are this circuit's transform — not an AEP AI dump").replace(
        "{n}",
        String(total),
      ),
    );
  } else if (m.bound) {
    bits.push(tr("No Decision Space yet — this circuit has not transformed"));
  }
  return bits.join(" · ");
}

export function noteCircuitSrc(src) {
  _src = src && typeof src === "object" ? { ...src } : null;
  _line = _src ? circuitLine(circuitModel(_src)) : "";
  return _line;
}

export function lastCircuitSrc() {
  return _src ? { ..._src } : null;
}

export function noteCircuitReading(line) {
  _line = String(line || "").trim();
  return _line;
}

export function lastCircuitReading() {
  return _line;
}

export function clearCircuitReading() {
  _src = null;
  _line = "";
}

/**
 * @param {HTMLElement|null|undefined} host
 * @param {string} line
 * @param {{ document?: Document }} [opts]
 */
export function paintCircuitBind(host, line, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc?.createElement) return null;
  const text = String(line || "").trim();
  const prev = host.querySelector?.(`[${CIRCUIT_BIND_ATTR}]`);
  if (!text) {
    prev?.remove();
    return null;
  }
  const wrap = prev || doc.createElement("div");
  wrap.setAttribute(CIRCUIT_BIND_ATTR, "1");
  wrap.className = "vcat-hint";
  wrap.style.cssText =
    "margin:6px 0 8px;font-size:var(--lux-fs-xs, 0.8rem);color:#c8d4e4;font-weight:600;line-height:1.35";
  wrap.textContent = text;
  const move =
    opts.folderMove !== undefined
      ? opts.folderMove
      : circuitFolderLabelMove(circuitModel(lastCircuitSrc() || {}));
  if (move?.buttonLabel && move.pathwayId) {
    wrap.appendChild(
      pathwayButton(move.buttonLabel, { id: move.pathwayId }, { document: doc }),
    );
  }
  if (!prev) host.appendChild(wrap);
  noteCircuitReading(text);
  return wrap;
}

export default {
  CIRCUIT_BIND_ATTR,
  CIRCUIT_TRANSFORM_CLAUSE,
  CIRCUIT_NO_FOLDER_LABELS_LINE,
  circuitLine,
  circuitModel,
  circuitDoorLabel,
  circuitFolderLabelMove,
  laneBits,
  outsideLaneCount,
  clearCircuitReading,
  lastCircuitReading,
  lastCircuitSrc,
  noteCircuitReading,
  noteCircuitSrc,
  paintCircuitBind,
};
