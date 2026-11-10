/**
 * Paint EA / Withdraw status readings as luxon-pill (TARGET_STATE P6 hop 46).
 * Derive maps may still return ea-pill cls strings (call-site tone ids).
 * ui/pill.js stays out of the entry chunk.
 */

export function eaToneFromCls(cls) {
  const s = String(cls || "");
  if (s.includes("ok")) return "ok";
  if (s.includes("fail")) return "fail";
  if (s.includes("warn")) return "warn";
  return "idle";
}

export function paintEaLuxonPill({ cls, text, title } = {}) {
  const n = document.createElement("span");
  n.setAttribute("class", "luxon-pill");
  n.setAttribute("data-ea", "");
  n.setAttribute("data-ea-tone", eaToneFromCls(cls));
  n.textContent = text == null ? "" : String(text);
  if (title) n.title = String(title);
  return n;
}

const EA_STATUS_SEL = ".luxon-pill[data-ea-status]";

export function eaStatusPillSelector() {
  return EA_STATUS_SEL;
}

export function applyEaStatusLuxonPill(node, status, text) {
  if (!node) return node;
  const st = String(status || "unknown");
  node.setAttribute("class", "luxon-pill");
  node.setAttribute("data-ea-status", "");
  node.setAttribute("data-ea-status-tone", st);
  if (text != null) node.textContent = String(text);
  return node;
}

export function paintEaStatusLuxonPill(status, text) {
  const label = text == null ? String(status || "unknown") : String(text);
  return applyEaStatusLuxonPill(document.createElement("span"), status, label);
}
