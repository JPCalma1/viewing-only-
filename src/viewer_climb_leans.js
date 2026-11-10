/**
 * Canvas read of state.catch.leans. Standalone so event_catch_talk
 * stays out of the entry chunk. Counts, or unread. Never a percent.
 */
export const CANVAS_LEANS_ATTR = "data-see-leans";
export const CANVAS_LEANS_UNREAD = "unread";
export const CANVAS_LEANS_EXPLAIN =
  "Does: names Form · Formless · Fix from catch.leans. Next: Accept on Decision Space. Basis: unread if absent, never a percent.";

export function namedLeansLine(leans) {
  if (!leans || typeof leans !== "object") return "";
  const form = Number(leans.form);
  const formless = Number(leans.formless);
  const fix = Number(leans.fix);
  const und = Number(leans.undecided);
  if (![form, formless, fix, und].some((n) => Number.isFinite(n))) return "";
  return `FFF reading: Form ${Number.isFinite(form) ? form : 0} · Formless ${Number.isFinite(formless) ? formless : 0} · Fix ${Number.isFinite(fix) ? fix : 0} · undecided ${Number.isFinite(und) ? und : 0} — authored kind wins`;
}

export function canvasLeansLine(leans) {
  return namedLeansLine(leans) || CANVAS_LEANS_UNREAD;
}
