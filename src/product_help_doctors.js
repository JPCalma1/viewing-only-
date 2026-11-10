/**
 * Help topic: the co-pilot's look-class asks (the "doctors").
 *
 * Sibling leaf of product_help.js (that file sits at the budget line).
 * One discoverability topic — operators were coached "ask the co-pilot"
 * and need the roster of asks that answer with zero tokens. Look only;
 * yellow What's next stays the GPS; Approve stays human.
 */

import { OE_SOS_CONTRAST } from "./oe_utterance_coach.js";
import { AA_SEAT_HELP } from "./aa_seat_talk.js";

export const DOCTOR_TOPICS = Object.freeze([
  {
    id: "chat_doctors",
    title: "What can I ask the co-pilot?",
    keywords: [
      "what can i ask",
      "chat asks",
      "chat commands",
      "doctors",
      "co-pilot questions",
      "copilot questions",
      "anong pwede itanong",
    ],
    answer:
      "Look-class asks (zero tokens, honest ledgers, never clicks for you): " +
      "what's the opportunity (OE look) · take me there (OE drive) · where do I accept / accept reject (Decide options) · " +
      "what's next / sos (SOS walk) · what is oc / offsite components / platform scope (OC grammar vs mint) · " +
      "what's next for generation / evidence / ingest / opportunity (named doctors) · " +
      "why is ingest failing (extract ledger) · is this bid board-ready (evidence) · " +
      "what did this bid generate (mints) · what material evidence landed (domain families) · " +
      "what precedent do we have (cross-bid bank). " +
      "The AI quality check button on the Issue outputs card runs the Go / Hold / No-go audit. " +
      "Real questions still go to the live model. Yellow What's next owns the click; you still Approve. " +
      OE_SOS_CONTRAST,
  },
  AA_SEAT_HELP,
]);
