/**
 * Contextual "? Guide" deep-link — a quiet link on a panel header that opens
 * that panel's GitBook step page (WAY_FORWARD §19b U6). One URL scheme:
 * JOURNEY_BOOK_HREF + the step path — never a second hardcoded book URL.
 * Renders nothing when the panel has no mapped step or the base is unset.
 */
import { JOURNEY_BOOK_HREF } from "./journey_book_href.js";
import { tr } from "./i18n.js";

export const PANEL_GUIDE_STEPS = Object.freeze({
  versions: "arrive/open_bid",
  decision_space: "decide/proposals",
  withdraw: "hand_over/approve",
});

/** Resolve the GitBook step URL for a panel, or "" when there is none. */
export function panelGuideHref(panel, base = JOURNEY_BOOK_HREF) {
  const step = PANEL_GUIDE_STEPS[String(panel || "").trim()];
  const root = String(base || "").trim();
  if (!step || !root) return "";
  return `${root.replace(/\/?$/, "/")}${step}`;
}

/**
 * Append a quiet "? Guide" link to a panel header row. Returns the anchor, or
 * null when the guide URL does not resolve. Idempotent per header.
 * @param {HTMLElement} headerEl
 * @param {string} panel  key in PANEL_GUIDE_STEPS
 * @param {{ document?: Document, base?: string }} [opts]
 */
export function mountPanelGuideLink(headerEl, panel, opts = {}) {
  if (!headerEl) return null;
  const href = panelGuideHref(panel, opts.base);
  if (!href) return null;
  const doc = opts.document || headerEl.ownerDocument || document;
  const existing = headerEl.querySelector("[data-panel-guide]");
  if (existing) return existing;
  const a = doc.createElement("a");
  a.className = "panel-guide-link";
  a.dataset.panelGuide = String(panel);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener";
  a.textContent = tr("? Guide");
  a.title = tr("Open this step's guide in the Journey Book");
  a.style.cssText =
    "margin-left:auto;color:#8ab4f8;font-size:var(--lux-fs-xs, 0.8rem);" +
    "text-decoration:none;white-space:nowrap;flex:0 0 auto;align-self:center";
  const close = headerEl.querySelector("[data-panel-close]");
  if (close) close.style.marginLeft = "6px";
  headerEl.insertBefore(a, close || null);
  return a;
}

export default { PANEL_GUIDE_STEPS, panelGuideHref, mountPanelGuideLink };
