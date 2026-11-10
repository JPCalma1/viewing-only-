// Guided journey mode — one path through the bid, everything else under Advanced.
// Off by default: production looks the same until a person turns it on with
// `?journey=1` (this visit) or `luxon.journeyMode = "1"` (this browser). It reuses the
// day-one Menu short list (day_one_menu.js): the journey panels are the list, and the
// existing "More panels (advanced)" button reveals every other panel. Nothing is
// deleted or unregistered. The Six steps rail stays unfolded on the landing.

export const JOURNEY_MODE_KEY = "luxon.journeyMode";

/** Journey panels in step order: Bind · Pull/Process/Open · Decide · Return, then help. */
export const JOURNEY_PANEL_IDS = Object.freeze(["bid_upload", "versions", "decision_space", "withdraw", "chat", "help"]);

/** True only when a person asked for it. Storage that throws reads as off. */
export function journeyModeOn(win = typeof window !== "undefined" ? window : null) {
  if (!win) return false;
  try {
    const q = new URLSearchParams(win.location?.search || "").get("journey");
    if (q === "1") return true;
    if (q === "0") return false;
  } catch {
    /* no location */
  }
  try {
    return win.localStorage?.getItem(JOURNEY_MODE_KEY) === "1";
  } catch {
    return false;
  }
}
