/**
 * Honest auto-resume notice (arrival design pass).
 *
 * Welcome continuity reloads the last-opened bid via ?manifest= — useful,
 * but it was silent: a first-week user who once opened a colleague's bid
 * never saw a bid pick. The session bridge doctrine says "never silent"
 * (WFH-C7). This one-shot chip says what happened and carries the switch:
 * "Resumed your last bid — not this one? Switch in Versions →".
 *
 * Marker is written by welcome_card just before the Continue navigation and
 * consumed exactly once on the next chips paint. Dismiss is local; nothing
 * is written server-side.
 */

import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

export const RESUME_NOTICE_KEY = "luxon.resumeNotice.v1";

function _sessionStorage() {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : null;
  } catch {
    return null;
  }
}

/**
 * Record that the next landing is an auto-resume (called before navigating).
 * @param {{ project?: string, bid?: string }} entry
 * @param {Storage|null} [storage]
 * @returns {boolean}
 */
export function markResumeNotice(entry = {}, storage = _sessionStorage()) {
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    const pair = [String(entry.project || "").trim(), String(entry.bid || "").trim()]
      .filter(Boolean)
      .join("/");
    storage.setItem(RESUME_NOTICE_KEY, pair || "1");
    return true;
  } catch {
    return false;
  }
}

/**
 * Read + clear the marker. Truthy once per Continue navigation.
 * @param {Storage|null} [storage]
 * @returns {string} the project/bid pair ("1" when unknown), or "" when absent
 */
export function consumeResumeNotice(storage = _sessionStorage()) {
  if (!storage || typeof storage.getItem !== "function") return "";
  try {
    const v = String(storage.getItem(RESUME_NOTICE_KEY) || "");
    if (v) storage.removeItem(RESUME_NOTICE_KEY);
    return v;
  } catch {
    return "";
  }
}

/**
 * Mount the one-shot notice into the identity chips row. No-op when the
 * marker is absent or a notice already exists in this document.
 * @param {HTMLElement} host
 * @param {{ document?: Document, storage?: Storage|null }} [opts]
 * @returns {HTMLElement|null}
 */
export function mountResumeNotice(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  if (doc.querySelector('[data-resume-notice="1"]')) return null;
  const storage = "storage" in opts ? opts.storage : _sessionStorage();
  const pair = consumeResumeNotice(storage);
  if (!pair) return null;

  const strip = doc.createElement("span");
  strip.dataset.resumeNotice = "1";
  strip.setAttribute(
    "style",
    "display:inline-flex;align-items:center;gap:6px;margin-left:6px;padding:1px 8px;" +
      "font-size:var(--lux-fs-xs, 0.8rem);border:1px solid var(--lux-info-border,#3a6ea5);border-radius:10px;" +
      "color:var(--lux-info-fg,#9ecbff);background:color-mix(in srgb, #3a6ea5 12%, transparent)",
  );

  const text = doc.createElement("span");
  text.textContent =
    pair !== "1"
      ? tr("Resumed your last bid ({pair}) — not this one?").replace("{pair}", pair)
      : tr("Resumed your last bid — not this one?");
  strip.appendChild(text);

  const go = pathwayButton(tr("Switch in Versions →"), { id: "versions" }, { document: doc });
  go.setAttribute(
    "style",
    (go.getAttribute("style") || "") + ";padding:0 6px;font-size:var(--lux-fs-xs, 0.8rem);vertical-align:middle",
  );
  strip.appendChild(go);

  const close = doc.createElement("button");
  close.type = "button";
  close.textContent = "×";
  close.setAttribute("aria-label", tr("Dismiss resume notice"));
  close.setAttribute(
    "style",
    "background:none;border:none;color:inherit;cursor:pointer;font:inherit;padding:0 2px",
  );
  close.addEventListener("click", () => strip.remove());
  strip.appendChild(close);

  host.appendChild(strip);
  return strip;
}

/**
 * Session beat restore (panel / view / camera) after Continue — same WFH-C7
 * fence as the bid chip. Painted after auto-resume (chips paint earlier).
 *
 * @param {HTMLElement|null|undefined} host
 * @param {{ panel?: string, viewMode?: string, cameraPreset?: string, document?: Document }} [detail]
 * @returns {HTMLElement|null}
 */
export function paintSessionResumeNotice(host, detail = {}) {
  if (!host) return null;
  const doc = detail.document || host.ownerDocument || document;
  if (doc.querySelector('[data-session-resume-notice="1"]')) return null;

  const bits = [];
  const panel = String(detail.panel || "").trim();
  const viewMode = String(detail.viewMode || "").trim();
  const camera = String(detail.cameraPreset || "").trim();
  if (panel) bits.push(panel);
  if (viewMode) bits.push(viewMode);
  if (camera) bits.push(camera);

  const strip = doc.createElement("span");
  strip.dataset.sessionResumeNotice = "1";
  strip.setAttribute(
    "style",
    "display:inline-flex;align-items:center;gap:6px;margin-left:6px;padding:1px 8px;" +
      "font-size:var(--lux-fs-xs, 0.8rem);border:1px solid var(--lux-info-border,#3a6ea5);border-radius:10px;" +
      "color:var(--lux-info-fg,#9ecbff);background:color-mix(in srgb, #3a6ea5 12%, transparent)",
  );

  const text = doc.createElement("span");
  text.textContent = bits.length
    ? tr("Restored your last session ({bits}) — not what you wanted?").replace(
        "{bits}",
        bits.join(" · "),
      )
    : tr("Restored your last panel/view — not what you wanted?");
  strip.appendChild(text);

  const go = pathwayButton(tr("Switch in Versions →"), { id: "versions" }, { document: doc });
  go.setAttribute(
    "style",
    (go.getAttribute("style") || "") + ";padding:0 6px;font-size:var(--lux-fs-xs, 0.8rem);vertical-align:middle",
  );
  strip.appendChild(go);

  const close = doc.createElement("button");
  close.type = "button";
  close.textContent = "×";
  close.setAttribute("aria-label", tr("Dismiss session resume notice"));
  close.setAttribute(
    "style",
    "background:none;border:none;color:inherit;cursor:pointer;font:inherit;padding:0 2px",
  );
  close.addEventListener("click", () => strip.remove());
  strip.appendChild(close);

  host.appendChild(strip);
  return strip;
}

export default {
  RESUME_NOTICE_KEY,
  markResumeNotice,
  consumeResumeNotice,
  mountResumeNotice,
  paintSessionResumeNotice,
};
