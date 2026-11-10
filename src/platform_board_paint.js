/**
 * Platform Command board paint — one class language for the shared problem
 * board (UX PUSH 4).
 *
 * The board rendered its problem → reason → next-action rows through long
 * inline style strings: 9–12px labels, two amber CTAs for the same move,
 * and state notes that only appeared on hover. This sheet gives the board
 * one presentation layer — every label rides the --lux-fs-* token floor
 * (nothing below 12.8px), evidence keeps 1.45 line spacing, the priority
 * colors keep their semantic tokens, and state notes render as visible
 * text so nothing requires hover. Platform Command's sealed identity,
 * problem ranking, and pathways are unchanged — this is paint only.
 *
 * The sheet also frees the 900-line board module: inline style strings
 * collapse to class names, so future presentation work lands here instead
 * of growing the god-file.
 */

export const PLATFORM_BOARD_STYLE_ID = "luxon-platform-board-paint";

export const PLATFORM_BOARD_PAINT_FACE =
  "Board paint rides --lux-fs-xs · sm · md with a 12.8px floor; problem → reason → next action keeps one amber move; state notes are visible text, never hover-only.";

const CSS = `.pboard-head{margin:0 0 var(--lux-sp-2);font-size:var(--lux-fs-md,1rem);font-weight:700;color:var(--lux-text,#e8eaed)}.pboard-face{margin:0 0 var(--lux-sp-2);font-size:var(--lux-fs-sm,0.875rem);line-height:1.45;color:var(--lux-text,#e8eaed)}.pboard-face--note,.pboard-caption,.pboard-after,.pboard-second-gear{margin:0 0 var(--lux-sp-2);font-size:var(--lux-fs-xs,0.8rem);line-height:1.45;color:var(--lux-text-muted,#9aa1ad)}.pboard-second-gear{margin-bottom:var(--lux-sp-3)}.pboard-phase{margin:0 0 var(--lux-sp-2);font-size:var(--lux-fs-sm,0.875rem);line-height:1.45;font-weight:650;color:var(--lux-next-text,#f0e6c0)}.pboard-rungs{display:flex;flex-wrap:wrap;gap:var(--lux-sp-2);align-items:center;margin:0 0 var(--lux-sp-2)}.pboard-rung-arrow{color:var(--lux-text-muted,#9aa1ad);font-size:var(--lux-fs-xs,0.8rem)}.pboard-rung{font-size:var(--lux-fs-xs,0.8rem);font-weight:700;letter-spacing:.03em;color:var(--lux-text-muted,#9aa1ad)}.pboard-rung[data-rung-state="cleared"]{color:var(--lux-ok,#6fbf73)}.pboard-rung[data-rung-state="owed"]{color:var(--lux-next-text,#f0e6c0);text-decoration:underline;text-underline-offset:2px}.pboard-rung-note{margin:0 0 var(--lux-sp-2);font-size:var(--lux-fs-xs,0.8rem);line-height:1.45;color:var(--lux-next-text,#f0e6c0)}.pboard-focus,.pboard-focus-detail{margin:0 0 var(--lux-sp-2);font-size:var(--lux-fs-xs,0.8rem);line-height:1.45;font-weight:700;color:var(--lux-info-fg,#9ecbff)}.pboard-focus-detail{font-weight:600}.pboard-clear{margin:0 0 var(--lux-sp-2);font-size:var(--lux-fs-xs,0.8rem);line-height:1.45;color:var(--lux-text,#e5e7eb)}.pboard-collapsed{margin:0 0 var(--lux-sp-2);font-size:var(--lux-fs-xs,0.8rem);line-height:1.45;font-style:italic;color:var(--lux-text-muted,#9aa1ad)}.pboard-fff{margin:0 0 var(--lux-sp-3);font-size:var(--lux-fs-sm,0.875rem);line-height:1.45;padding:var(--lux-sp-2) var(--lux-sp-3);border-left:3px solid var(--lux-next-border,#c9a227);background:var(--lux-next-strip,rgba(201,162,39,.12));color:var(--lux-next-text,#f0e6c0)}.pboard-tally{display:flex;flex-wrap:wrap;gap:var(--lux-sp-3);margin:0 0 var(--lux-sp-2);font-size:var(--lux-fs-sm,0.875rem);color:var(--lux-text,#e8eaed)}.pboard-tally-count{font-weight:600}.pboard-tally-detail{color:var(--lux-text-muted,#9aa1ad)}.pboard-pin{display:flex;flex-wrap:wrap;align-items:center;gap:var(--lux-sp-2);margin:0 0 var(--lux-sp-3);padding:var(--lux-sp-3);border-radius:var(--lux-r-card);border:1px solid var(--lux-next-border,#c9a227);background:var(--lux-next-strip,rgba(201,162,39,.14))}.pboard-pin-kicker{font-size:var(--lux-fs-xs,0.8rem);font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--lux-next-text,#f0e6c0)}.pboard-pin-lane,.pboard-lane{font-size:var(--lux-fs-xs,0.8rem);font-weight:700;color:var(--lux-info-fg,#9ecbff)}.pboard-pin-title,.pboard-title{flex:1 1 12rem;font-size:var(--lux-fs-md,1rem);line-height:1.4;color:var(--lux-text,#e8eaed)}.pboard-list{display:flex;flex-direction:column;gap:var(--lux-sp-2);margin:0 0 var(--lux-sp-3)}.pboard-row{padding:var(--lux-sp-3);border-radius:var(--lux-r-card);border:1px solid var(--lux-border,#30343c);background:var(--lux-surface-raised,#1f232b);opacity:.92}.pboard-row[data-role="do_this"]{border-color:var(--lux-next-border,#c9a227);background:rgba(201,162,39,.08);opacity:1}.pboard-row-top{display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--lux-sp-2)}.pboard-kind{font-size:var(--lux-fs-xs,0.8rem);font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--lux-text-muted,#9aa1ad)}.pboard-kind--do{color:var(--lux-next-text,#f0e6c0)}.pboard-priority{font-size:var(--lux-fs-xs,0.8rem);font-weight:700}.pboard-priority[data-priority="p0"]{color:var(--lux-act,#e95c5c)}.pboard-priority[data-priority="p1"]{color:var(--lux-gen,#d6a84b)}.pboard-priority[data-priority="p2"]{color:var(--lux-text-muted,#9aa1ad)}.pboard-evidence{font-size:var(--lux-fs-xs,0.8rem);line-height:1.45;color:var(--lux-text-muted,#9aa1ad);margin:var(--lux-sp-1) 0}.pboard-clear-row{font-size:var(--lux-fs-xs,0.8rem);line-height:1.45;color:var(--lux-text,#e5e7eb);margin:0 0 var(--lux-sp-2)}.pboard-later{font-size:var(--lux-fs-xs,0.8rem);line-height:1.45;font-style:italic;color:var(--lux-text-muted,#9aa1ad);margin:0 0 var(--lux-sp-2)}.pboard-hidden{margin:0;font-size:var(--lux-fs-xs,0.8rem);color:var(--lux-text-muted,#9aa1ad)}.pboard-empty{font-size:var(--lux-fs-md,1rem);line-height:1.5;color:var(--lux-text,#e8eaed)}`;

/** Idempotent inject — call once from the board renderer. */
export function ensurePlatformBoardPaint(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.head || doc.getElementById(PLATFORM_BOARD_STYLE_ID)) return false;
  const style = doc.createElement("style");
  style.id = PLATFORM_BOARD_STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
  return true;
}