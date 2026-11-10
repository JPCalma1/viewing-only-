/**
 * WELL 25 — Open names Feed under Pull class after the lab IFC.
 * import() from I-01 / paintRailOpen. Not on the entry graph.
 */
export const FORM_FEED_CLASS_ATTR = "data-form-feed-class";
export const FORM_FEED_FILES_ATTR = "data-form-feed-files";
export const FORM_FEED_LAB_ATTR = "data-form-feed-lab";

export function paintOpenFeedClass(el, step) {
  if (!el || !step) return el;
  const rec = step.feed_class && typeof step.feed_class === "object" ? step.feed_class : {};
  const under = String(rec.under || "").trim();
  const files = String(rec.files || "").trim();
  const lab = String(rec.lab || "").trim();
  if (under === "1") el.setAttribute(FORM_FEED_CLASS_ATTR, "under");
  else el.removeAttribute(FORM_FEED_CLASS_ATTR);
  if (files && files !== "0") el.setAttribute(FORM_FEED_FILES_ATTR, files);
  else el.removeAttribute(FORM_FEED_FILES_ATTR);
  if (lab === "1") el.setAttribute(FORM_FEED_LAB_ATTR, "1");
  else el.removeAttribute(FORM_FEED_LAB_ATTR);
  return el;
}

export default { paintOpenFeedClass };
