/**
 * Bridge Shared problem board climb focus into the amber Next strip.
 * Kept out of manufacturing_dashboard_panel.js (file budget).
 */

import { paintPlatformCommandNext } from "./platform_command_chrome.js";

/**
 * @param {HTMLElement|null} nextHost
 * @param {object|null} glance
 * @param {{
 *   nextStripLine?: string,
 *   afterClearLine?: string,
 *   collapsedLine?: string,
 *   stepFace?: string,
 *   problems?: Array<{ panelId?: string }>,
 * }|null} problemBoard
 */
export function paintPlatformCommandNextFromBoard(nextHost, glance, problemBoard) {
  const board = problemBoard && typeof problemBoard === "object" ? problemBoard : {};
  const g = glance && typeof glance === "object" ? glance : {};
  paintPlatformCommandNext(nextHost, {
    ...g,
    climbFocus: {
      nextStripLine: board.nextStripLine,
      panelId: board.problems?.[0]?.panelId || g.suggestedNextPanelId,
      afterClearLine: board.afterClearLine,
      collapsedLine: board.collapsedLine,
      stepFace: board.stepFace,
    },
  });
}
