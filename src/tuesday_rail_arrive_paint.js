/**
 * After Tuesday rail refresh, paint the Arrival reader line.
 * import() from refreshTuesdayRail — not on the entry graph.
 */
import { arrivalReaderLine } from "./arrival_reader.js";
import { bidContext } from "./state/stores.js";
import { attachArriveMint, pullArrivalButton } from "./tuesday_rail_arrive.js";

function _step(payload, id) {
  const steps = Array.isArray(payload?.steps) ? payload.steps : [];
  return steps.find((step) => step && step.id === id) || null;
}

const POSITIVE_PHASE = new Set(["saved", "accessible", "transferred", "processed"]);

/** saved · accessible · transferred · processed, unread, or "" when Bind is not saved. */
export function sharepointArrivalPhase(payload) {
  const bind = _step(payload, "bind");
  if (!bind || bind.state !== "bound") {
    if (String(payload?.reason || "").trim() === "unread") return "unread";
    return "";
  }
  const process = _step(payload, "process");
  if (process && process.state === "ready") return "processed";
  const pull = _step(payload, "pull");
  if (pull && pull.state === "ready") return "transferred";
  if (String(payload?.folder_access || "").trim() === "ok") return "accessible";
  return "saved";
}

/** After the bound folder lists, upgrade a saved line. Do not walk back a transfer. */
export function noteAccessibleArrival(doc, opts = {}) {
  if (!doc?.querySelector) return "";
  const prefix = String(opts.prefix || "").trim();
  if (!prefix) return "";
  const bid =
    String(opts.bid || "").trim() ||
    prefix.split("/").filter(Boolean).pop() ||
    "";
  const line = arrivalReaderLine({ bid, prefix, sharepoint: "accessible" });
  let wrote = "";
  for (const el of doc.querySelectorAll("[data-role='tuesday-arrive-line']")) {
    const held = String(el.getAttribute("data-sharepoint-phase") || "");
    const heldPrefix = String(el.getAttribute("data-sharepoint-prefix") || "");
    if (heldPrefix !== prefix) continue;
    if (held === "transferred" || held === "processed") continue;
    el.textContent = line;
    el.setAttribute("data-sharepoint-phase", "accessible");
    el.setAttribute("data-sharepoint-prefix", prefix);
    el.parentElement?.setAttribute?.("aria-label", line);
    wrote = line;
  }
  return wrote;
}

/** After a successful Bind, the arrival line reads the saved binding. */
export function noteBoundArrival(doc, opts = {}) {
  if (!doc?.querySelector) return "";
  const prefix = String(opts.prefix || "").trim();
  const bid =
    String(opts.bid || "").trim() ||
    prefix.split("/").filter(Boolean).pop() ||
    "";
  const line = arrivalReaderLine({ bid, prefix, sharepoint: "saved" });
  for (const el of doc.querySelectorAll("[data-role='tuesday-arrive-line']")) {
    el.textContent = line;
    el.setAttribute("data-sharepoint-phase", "saved");
    el.parentElement?.querySelector("[data-pathway]")?.replaceWith(pullArrivalButton(doc));
    if (prefix) el.setAttribute("data-sharepoint-prefix", prefix);
    el.parentElement?.setAttribute?.("aria-label", line);
  }
  return line;
}

/**
 * @param {HTMLElement|null|undefined} rail
 * @param {string} prefix
 * @param {{ document?: Document, arrive?: object }} [opts]
 */
export function paintRailArrive(rail, prefix, opts = {}) {
  const doc = opts.document || rail?.ownerDocument;
  const host = rail || doc?.body;
  if (!host || !doc?.createElement) return null;
  let ctx = opts.arrive && typeof opts.arrive === "object" ? opts.arrive : null;
  if (!ctx) {
    try {
      const raw = bidContext.get();
      ctx = raw && typeof raw === "object" ? raw : {};
    } catch {
      ctx = {};
    }
  }
  const phase = String(ctx.sharepoint || "").trim() || sharepointArrivalPhase(opts.payload);
  const asked = String(prefix || "").trim();
  const prefixNow = asked || String(ctx.prefix || ctx.keyPrefix || "").trim();
  const lineEl =
    host.querySelector?.("[data-role='tuesday-arrive-line']") ||
    doc.querySelector?.("[data-role='tuesday-arrive-line']");
  const held = String(lineEl?.getAttribute?.("data-sharepoint-phase") || "");
  const heldPrefix = String(lineEl?.getAttribute?.("data-sharepoint-prefix") || "");
  // A failed rail read must not erase a bind already saved for this bid.
  if (phase === "unread" && asked && POSITIVE_PHASE.has(held) && heldPrefix === asked) {
    return lineEl;
  }
  // An unbound rail is a missed read, not a removed folder. Keep the
  // reading already saved for this bid. Another bid still replaces it.
  if (!phase && asked && POSITIVE_PHASE.has(held) && heldPrefix === asked) {
    return lineEl;
  }
  // The Tuesday rail does not probe the folder. A listed folder stays open
  // until folder_access is denied or unbound while the bind is still saved.
  const accessReported =
    opts.payload != null && Object.prototype.hasOwnProperty.call(opts.payload, "folder_access");
  const access = accessReported ? String(opts.payload.folder_access || "").trim() : "";
  const accessClosed = access === "denied" || access === "unbound";
  if (
    phase === "saved" &&
    asked &&
    held === "accessible" &&
    heldPrefix === asked &&
    !accessClosed
  ) {
    return lineEl;
  }
  const chip = attachArriveMint(
    host,
    {
      prefix: prefixNow,
      bid: String(ctx.bid || "").trim(),
      library: String(ctx.library || ctx.siteName || ctx.siteId || "").trim(),
      sharepoint: phase,
    },
    { document: doc },
  );
  const painted = chip?.querySelector?.("[data-role='tuesday-arrive-line']");
  if (painted) {
    if (phase) painted.setAttribute("data-sharepoint-phase", phase);
    else painted.removeAttribute("data-sharepoint-phase");
    if (prefixNow) painted.setAttribute("data-sharepoint-prefix", prefixNow);
    else painted.removeAttribute("data-sharepoint-prefix");
  }
  return chip;
}

export default { paintRailArrive, sharepointArrivalPhase, noteBoundArrival, noteAccessibleArrival };
