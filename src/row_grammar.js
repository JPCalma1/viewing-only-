/**
 * Row grammar — one visual sentence for "who made this row" (FABLE_3_0 A4 · goal G2).
 *
 * Field 2026-09-07: a machine draft looked exactly like approved data, so a
 * keyword hit read as an approved baseline. RCD¹ got a Read column; this leaf
 * gives every table the same two words and the same two colours:
 *
 *   machine — proposed · measured · keyword hit · seeded · draft   (not decided by a person)
 *   human   — validated · committed · approved · authored · ready  (decided by a person)
 *   closed  — rejected · superseded · cancelled                     (a person closed it)
 *
 * Words, never a percent. Applied as `data-row-read` + title + colour on the
 * element that already says the state — no new column, no new chip.
 */

import { tr } from "./i18n.js";

export const ROW_READ_ATTR = "data-row-read";

const MACHINE = new Set(["proposed", "open", "measured", "keyword", "seeded", "draft", "needs_terminations", "unread", "proposal"]);
const HUMAN = new Set(["validated", "committed", "approved", "authored", "ready", "accepted", "confirmed"]);
const CLOSED = new Set(["rejected", "superseded", "cancelled", "withdrawn"]);

export const ROW_READ_TITLES = Object.freeze({
  machine: "Machine draft — not decided by a person",
  human: "Decided by a person",
  closed: "Closed by a person",
});

export const ROW_READ_COLORS = Object.freeze({
  machine: "#e3b341",
  human: "#7dd3a0",
  closed: "var(--lux-text-muted, #9aa1ad)",
});

/**
 * Map any state word the panels already use onto the grammar.
 * @param {string} state
 * @returns {"machine"|"human"|"closed"|""}
 */
export function rowReadFor(state) {
  const s = String(state || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (MACHINE.has(s)) return "machine";
  if (HUMAN.has(s)) return "human";
  if (CLOSED.has(s)) return "closed";
  return "";
}

/**
 * Stamp the grammar on an element that already shows the state.
 * @param {HTMLElement|null} el
 * @param {"machine"|"human"|"closed"|""} read
 * @param {{ title?: string }} [opts]
 */
export function markRowRead(el, read, opts = {}) {
  if (!el) return null;
  const r = String(read || "");
  if (!r) {
    el.removeAttribute(ROW_READ_ATTR);
    return el;
  }
  el.setAttribute(ROW_READ_ATTR, r);
  el.title = opts.title || tr(ROW_READ_TITLES[r] || "");
  if (ROW_READ_COLORS[r]) el.style.setProperty("--row-read-color", ROW_READ_COLORS[r]);
  return el;
}

export default { ROW_READ_ATTR, ROW_READ_TITLES, markRowRead, rowReadFor };
