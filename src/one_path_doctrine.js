/**
 * Phase 40 §4 — what "open" means (PHASE_40_ONE_PATH.md).
 */

/** The five states of `openSnapshot`, in the doc's order. */
export const ONE_PATH_STATES = Object.freeze(["none", "selected", "published", "review", "legacy"]);

/** The states that count as an open bid. `review` is open but never "approved". */
export const ONE_PATH_STATE_OPEN = Object.freeze(["published", "review", "legacy"]);

export const ONE_PATH_STATE_FACE =
  "There is exactly one answer to \"what is open\", held in `src/state/` and named `openSnapshot`.";

/** The seven rules, by the bold lead each carries in §4 (the doc says the rest). */
export const ONE_PATH_STATE_RULES = Object.freeze([
  "One writer.",
  "Switching to another bid reloads the page; changes within the same bid do not.",
  "The review pin is state, not decoration.",
  "`bidIsOpened(x)` stays a pure function of its argument.",
  "Action gates are classified.",
  "One resolver.",
  "Doctrine edit.",
]);

/** Rule 7's line: the header of `state/stores.js` says it from PR 1.5. */
export const ONE_PATH_STATE_STORE_LINE = "the store owns the open bid; the bus announces it";

/** The two live moments Phase 40 1.1 counts by panel, width and actor (tester · agent · person). */
export const ONE_PATH_STATE_MOMENTS = Object.freeze(["bid_contradiction", "layout_overlap"]);
export const ONE_PATH_STATE_ACTORS = Object.freeze(["tester", "agent", "person"]);
