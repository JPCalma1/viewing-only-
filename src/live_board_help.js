/**
 * Live board how-to — presence now, not membership.
 *
 * Who can work this job is SharePoint library membership (ORG_SHAREPOINT_JOIN_FACE).
 * Live board is heartbeats on this bid. Not a people directory. Not JB-6.
 */
import { LIVE_BOARD_ASKS } from "./sharepoint_operator_face.js";

export const LIVE_BOARD_HELP_TITLE = "Live board — who's online now, not a roster";

export const LIVE_BOARD_HELP_ANSWER =
  "Live board is who's signed in on this bid right now — presence heartbeats, not a people directory. " +
  "Who can work this job is SharePoint membership of the project library they can already open. " +
  "Bind that library to this bid. They meet because they are members of that same library. " +
  "Ask Chat how teams meet. Another org: ask Chat invite org. Spaces stays SoR.";

export const LIVE_BOARD_HELP = Object.freeze({
  id: "live_board",
  title: LIVE_BOARD_HELP_TITLE,
  keywords: LIVE_BOARD_ASKS,
  answer: LIVE_BOARD_HELP_ANSWER,
});
