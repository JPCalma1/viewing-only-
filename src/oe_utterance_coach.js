/**
 * Three Chat utterances — look vs drive vs SOS walk.
 *
 * Operators were told “ask the co-pilot what’s next” and hit SOS
 * (`OE_HAPPY_PATH.md` §1 / §4 UX). Leaf so llm_panel.js and
 * product_help.js stay under the line budget.
 *
 * Look and drive are OE. `what's next` / `ano susunod` is the yellow
 * SOS walk — not the co-pilot.
 */

/** OE look — Ask + boxes, Chat stays. */
export const LOOK_UTTERANCE = "what's the opportunity";

/** OE drive — tab + GPS + HUD. */
export const DRIVE_UTTERANCE = "take me there";

/** SOS walk — yellow What's next chip, not OE. */
export const SOS_UTTERANCE = "what's next / sos";

/** Contrast every Help / Chat empty surface must name. */
export const OE_SOS_CONTRAST =
  "Do not ask the co-pilot what's next — that is the yellow step (SOS walk), not the look.";

/** Chat textarea empty state. One line — the chips above already name the asks. */
export const CHAT_EMPTY_PLACEHOLDER = "Type a question about this bid.";

/** Help “What each button does” Chat row (plain text — one sweepDom node). */
export const HELP_CHAT_ROW =
  "The helper. Look: what's the opportunity. Drive: take me there. Next step: what's next (yellow button — do not ask the co-pilot what's next). Also: what is oc / offsite components, and where do I accept. A live answer names the drawing or the bill line it used. No citation means treat it as a guess.";

/** Help & AI shortHint (stage strip / empty coaching). */
export const HELP_SHORT_HINT =
  "Stuck? Help explains the three depths. Chat — look: what's the opportunity · drive: take me there. Do not ask the co-pilot what's next — use the yellow What's next button.";

/** Help & AI Menu flyout hint. */
export const HELP_MENU_HINT =
  "Map — not a stage. Help explains the three depths. Chat — look: what's the opportunity · drive: take me there. Do not ask the co-pilot what's next — use the yellow What's next button. Follow that button, not the Help first-run tour, when both are visible.";

/** Help & AI job line (spine tab hint). */
export const HELP_JOB_LINE =
  "Map — not a stage. Help explains the three depths. Chat look / drive: what's the opportunity · take me there. The next step is what's next (yellow button, not the co-pilot). First-run is a separate tour.";

/** Help & AI doHere (Help fold). */
export const HELP_DO_HERE =
  "Help explains the stages. Chat: what's the opportunity (look) · take me there (drive). Do not ask the co-pilot what's next — use the yellow What's next button.";

/** Help & AI askHere. */
export const HELP_ASK_HERE =
  "Map: which stage? Look, drive, or the yellow next step? Not a sixth step.";

/** Chat empty / greeting — triad instead of SOS-only “Start here”. */
export function greetingCoachBody() {
  return (
    "Hi. I'm the helper for this bid.\n\n" +
    "Next:\n" +
    `• To look, type: ${LOOK_UTTERANCE}\n` +
    "• For the next step, tap What's next? or type: what's next\n" +
    `• To open that panel, type: ${DRIVE_UTTERANCE}\n\n` +
    'Also: "How do I use SharePoint?" · "How do I open a snapshot?" · type "help" for the full menu.'
  );
}

/** Help SOS section chatHint — OC line, then the same triad. */
export function helpChatHintCoach() {
  return (
    "Ask 'offsite components' or 'what is oc' for offsite parts. " +
    `Look: type ${LOOK_UTTERANCE}. Next step: type what's next. ` +
    `Drive: type ${DRIVE_UTTERANCE}.`
  );
}

/** Comfort-chip tip — look / SOS / drive. No extra chip (count stays under 6). */
export function sosComfortChipTip() {
  // Plain English on the door (UX_UPGRADE_WALK_2026_09_07 P3b) — one sentence,
  // the three utterances unchanged.
  return (
    `Stuck? Ask "${LOOK_UTTERANCE}" to look, tap What's next? (or type what's next) ` +
    `for the next step, and say "${DRIVE_UTTERANCE}" to open that panel.`
  );
}
