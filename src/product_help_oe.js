/**
 * Help map for Opportunity Engineering — Chat is the co-pilot, not this topic.
 * Leaf so product_help.js stays under the line budget.
 */

import {
  FINAL_CLARITY_FACE,
  OPPORTUNITY_ENGINEERING_ONE_LINER,
  AS_BUILT_RICH_FACE,
  AS_BUILT_PROVISIONAL_FACE,
  AS_BUILT_THICKEN_LINE,
  RCD_BID_PM_FACE,
  OE_COPILOT_ALL_FACE,
  CONSTRUCTION_UNLOCK_FACE,
  FFF_OFFSITE_SCOPE_FACE,
  FFF_OFFSITE_SCOPE_BRIDGE,
} from "./sos_doctrine.js";
import { OE_SOS_CONTRAST } from "./oe_utterance_coach.js";

export const OE_HELP = Object.freeze({
  id: "opportunity_engineering",
  title: "Opportunity Engineering (Final Clarity)",
  keywords: Object.freeze([
    "opportunity engineering",
    "oe framework",
    "final clarity",
    "allied framework",
    "form = offsite",
    "trade walls",
    "provisional as-built",
    "as-built without rcd2",
    "thicken",
  ]),
  answer:
    FINAL_CLARITY_FACE +
    "\n\n" +
    OPPORTUNITY_ENGINEERING_ONE_LINER +
    "\n\n" +
    OE_COPILOT_ALL_FACE +
    " Chat is co-pilot OE on the live climb (Feed · Formations · Detail → That's the end) — not a how-to. " +
    "Stage tabs are the action points: Bring in = Feed · Understand = Formations · Issue = Detail. " +
    "Decide is the human gate — not a depth. Type what's the opportunity to look (Ask + boxes). " +
    "Type take me there to drive the tab and GPS. " +
    OE_SOS_CONTRAST +
    " Decision boxes are the cadence: Do this · Decide · N prepared (per-row Accept; leave = defer) · Ready for Approve / Approve waits. " +
    "Quiet mutes GPS (That's the end). You still click Approve. Help stays the map. " +
    "Formations now is Pattern on Loop Monitor; after Pattern green, Platform Command clears FFF WIP — do not skip Pattern. " +
    "Cadence names the live depth (example hops: Live · Feed · Live · Formations · Live · Detail → That's the end) — not the only path. " +
    CONSTRUCTION_UNLOCK_FACE +
    " " +
    AS_BUILT_RICH_FACE +
    " " +
    AS_BUILT_PROVISIONAL_FACE +
    " " +
    AS_BUILT_THICKEN_LINE +
    " " +
    RCD_BID_PM_FACE +
    " " +
    FFF_OFFSITE_SCOPE_FACE +
    " " +
    FFF_OFFSITE_SCOPE_BRIDGE,
});
