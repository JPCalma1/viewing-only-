/**
 * Three-pane layout of the spine shell — THREE_PANE_LAYOUT.md §10, phase 1 (styling only).
 *
 * Opt-in: `viewer_main_read.js` imports this leaf lazily only when the saved layout is `panes`
 * (`?shell=panes`). It installs one stylesheet and sets `data-layout="panes"` on <html> together,
 * so the page is either spine or panes, never half. Removing both restores spine exactly: every
 * rule is scoped to the attribute, to a mounted spine, and to screens 1280px wide or more.
 * No node moves, no new z-index; the stage tabs sit inside the top bar's existing layer.
 */
import { releaseFinishScreenRows } from "./finish_screen_rows.js";
import { THREE_PANE_LAYOUT_ATTR, THREE_PANE_SHELL_ID } from "./three_pane_doctrine.js";

export const PANES_STYLE_ID = "luxon-panes-layout";

/** Every rule needs the attribute AND a mounted spine: if spine fails to mount, nothing here matches. */
const ON = 'html[data-layout="panes"]:has(.luxon-shell-root[data-spine="1"])';
const SHELL = `${ON} .luxon-shell-root[data-spine="1"]`;
const LEFT = `${SHELL} [data-panes-left]`;
const RIGHT = `${SHELL} [data-panes-right]`;

export const PANES_CSS = `
@media (min-width: 1280px) {
  ${ON} {
    --luxon-shell-left-w: 220px;
    /* The stage column gives way before the 3D corridor does: the corridor never gets narrower than
       spine's (review: at 1280 a fixed 38vw left ~118px for the canvas overlays). */
    --luxon-stage-w: clamp(360px, calc(100vw - var(--luxon-shell-left-w) - var(--luxon-shell-rail-w, 380px) - 4 * var(--luxon-shell-gutter, 12px) - 340px), 520px);
    /* The 3D corridor starts after the left pane and the stage column. */
    --luxon-canvas-left: calc(var(--luxon-shell-left-w) + var(--luxon-shell-gutter, 12px) + var(--luxon-stage-w) + 8px);
  }
  ${ON} .luxon-shell-root[data-spine="1"] .spine-nav-host {
    position: fixed; left: 0; width: var(--luxon-shell-left-w);
    top: var(--luxon-float-top, 120px);
    bottom: var(--luxon-shell-bottom-h, var(--luxon-shell-strip-h, 0px));
    overflow: auto; box-sizing: border-box; padding: 8px;
    background: rgba(16, 18, 24, 0.97); border-right: 1px solid #2c2f36;
  }
  ${ON} .luxon-shell-root[data-spine="1"] .spine-tablist {
    flex-direction: column; align-items: stretch;
  }
  ${ON} .luxon-shell-root[data-spine="1"] .spine-tab {
    width: 100%; justify-content: flex-start; border-radius: 6px;
    white-space: normal; text-align: start;
  }
  ${ON} .luxon-shell-root[data-spine="1"] .spine-nav-guide {
    white-space: normal;
  }
  /* Phase 2: This bid · More · standard layout, under the stage list (panes_left.js; hidden inline). */
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-left] {
    display: block !important;
    margin-top: 12px; padding-top: 10px; border-top: 1px solid #2c2f36;
    font-size: var(--lux-fs-sm, 0.875rem); color: #c9d1d9;
  }
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-left] [data-panes-bid-heading] {
    display: block; font-size: var(--lux-fs-xs, 0.8rem); color: #8b949e;
  }
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-left] [data-panes-bid-label] {
    display: block; font-weight: 600; overflow-wrap: anywhere; margin: 2px 0 6px;
  }
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-left] button {
    display: block; width: 100%; margin-top: 6px; text-align: start; white-space: normal;
  }
  ${LEFT} [data-panes-journey-book] {
    display: block; width: 100%; margin-top: 6px; text-align: start; white-space: normal; box-sizing: border-box; text-decoration: none;
  }
  ${LEFT} [data-panes-left-control] {
    margin: 8px 0; display: flex; flex-direction: column; gap: 6px;
  }
  ${LEFT} [data-panes-snapshot-badge] {
    font-size: var(--lux-fs-xs, 0.8rem); color: var(--lux-text-muted, #9aa0a6); font-weight: 600;
  }
  ${LEFT} [data-panes-basis-state] { padding: 2px 8px; border-radius: var(--lux-r-ctl, 4px); font-size: var(--lux-fs-xs, 0.8rem); display: inline-block; width: fit-content; }
  ${LEFT} [data-panes-basis-state="aligned"] { background: var(--lux-go-bg, #1f4f3a); color: var(--lux-go-fg, #b7f0d2); border: 1px solid var(--lux-go-border, #2f7a5a); }
  ${LEFT} [data-panes-basis-state="newer_available"] { background: var(--lux-check-bg, #3a3520); color: var(--lux-check-fg, #ffe08a); border: 1px solid var(--lux-check-border, #7a6520); }
  ${LEFT} [data-panes-basis-state="mismatch"] { background: var(--lux-act-bg, #5c2323); color: var(--lux-act-fg, #ffb4b4); border: 1px solid var(--lux-act-border, #cc5555); }
  ${LEFT} [data-panes-source-counts],
  ${LEFT} [data-panes-modality-pills],
  ${LEFT} [data-panes-place-pills],
  ${LEFT} [data-panes-sheet-pills] {
    display: flex; flex-wrap: wrap; gap: 4px;
  }
  ${LEFT} [data-panes-left-control] button {
    display: inline-flex; width: auto; margin-top: 0; padding: 2px 8px; border-radius: var(--lux-r-pill, 999px); font-size: var(--lux-fs-xs, 0.8rem);
  }
  ${LEFT} [data-panes-left-control] button[aria-pressed="true"] {
    background: var(--lux-move-bg, #2a3544); color: var(--lux-move-fg, #9bd3ff); border-color: var(--lux-move, #4a90e2); font-weight: 600;
  }
  ${LEFT} [data-panes-recent-bids] {
    margin-top: 6px; display: flex; flex-wrap: wrap; gap: 4px; align-items: center;
  }
  ${LEFT} [data-panes-recent-heading] {
    width: 100%; font-size: var(--lux-fs-xs, 0.8rem); color: var(--lux-text-muted, #9aa0a6);
  }
  ${LEFT} [data-panes-recent-bid] {
    display: inline-flex; width: auto; margin-top: 0; padding: 2px 8px; border-radius: var(--lux-r-pill, 999px); font-size: var(--lux-fs-xs, 0.8rem);
  }
  /* Opened from the left pane, the panel menu opens beside it (its stacking is unchanged). The menu
     writes its place inline from the header button on every open (review), so these must win. */
  ${ON}[data-panes-menu="left"] .luxon-drawer-flyout {
    position: fixed; top: var(--luxon-float-top, 120px) !important; left: var(--luxon-shell-left-w) !important; right: auto;
    margin-top: 0; max-height: calc(100vh - var(--luxon-float-top, 120px) - var(--luxon-shell-bottom-h, 48px)) !important;
    overflow: auto;
  }
  /* Phase 3: Waiting for you, above the chat (panes_right.js; hidden inline). It collapses with the
     co-pilot, so the open co-pilot is part of the selector. */
  ${ON} .luxon-shell-root[data-spine="1"] .spine-copilot:not([data-collapsed="1"]) > [data-panes-right] {
    display: block !important; flex: 0 1 auto; min-height: 0; max-height: 30%; overflow: auto;
    margin-bottom: 10px; padding-bottom: 10px; border-bottom: 1px solid #2c2f36;
    font-size: var(--lux-fs-sm, 0.875rem); color: #c9d1d9;
  }
  /* The chat keeps room to type: Waiting for you scrolls inside itself first (review: three cards and
     a full notification log left the chat 16-27px tall). */
  ${ON} .luxon-shell-root[data-spine="1"] .spine-copilot:not([data-collapsed="1"]) > [data-shell-region="llm"] {
    min-height: min(220px, 35%) !important;
  }
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-right] [data-panes-right-title] {
    display: block; font-weight: 600; color: #e8eaed;
  }
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-right] [data-panes-awaits-empty],
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-right] [data-panes-tickets-unread] {
    margin: 6px 0 0; color: #8b949e;
  }
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-right] [data-panes-ticket] {
    margin-top: 8px; padding: 8px; border: 1px solid #2c2f36; border-radius: 6px;
  }
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-right] [data-panes-ticket-head] {
    display: block; font-size: var(--lux-fs-xs, 0.8rem); color: #8b949e; overflow-wrap: anywhere;
  }
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-right] [data-panes-ticket-line] {
    display: block; margin: 2px 0 6px;
  }
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-right] button {
    white-space: normal; text-align: start;
  }
  ${RIGHT} [data-panes-transform] {
    margin-top: 8px; padding: 8px 10px; background: var(--lux-surface-raised, #1f232b); border: 1px solid var(--lux-border-subtle, #2c2f36); border-radius: var(--lux-r-card, 6px);
  }
  ${RIGHT} [data-panes-transform][data-panes-transform-focused="1"] {
    border-color: var(--lux-move, #4a90e2); background: var(--lux-move-bg, #2a3544);
  }
  ${RIGHT} [data-panes-transform-head] {
    display: block; font-weight: 600; color: var(--lux-text, #e8eaed); font-size: var(--lux-fs-xs, 0.8rem);
  }
  ${RIGHT} [data-panes-transform-detail] {
    display: block; margin: 2px 0 6px; color: var(--lux-text-2, #b9c1cc); font-size: var(--lux-fs-xs, 0.8rem);
  }
  ${RIGHT} [data-panes-transform-actions] {
    display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
  }
  ${RIGHT} [data-panes-glm-pin="1"] {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; margin-top: 6px; padding: 4px 8px; background: var(--lux-move-bg, #2a3544); border: 1px solid var(--lux-move-border, #3d5a78); border-radius: var(--lux-r-ctl, 4px); color: var(--lux-move-fg, #9bd3ff); font-size: var(--lux-fs-xs, 0.8rem);
  }
  ${RIGHT} [data-panes-glm-tools] {
    display: flex; flex-wrap: wrap; gap: 4px; width: 100%; margin-top: 4px;
  }
  ${ON} .luxon-shell-root[data-spine="1"] .spine-stages {
    left: calc(var(--luxon-shell-left-w) + var(--luxon-shell-gutter)) !important;
    width: var(--luxon-stage-w) !important;
  }
  /* Sprint 15: the synthesized strip is hidden inline so spine is untouched; panes shows it. */
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-middle-result] {
    display: flex !important; flex-wrap: wrap; align-items: center; gap: 6px;
    margin: 0 0 8px; font-size: var(--lux-fs-xs, 0.8rem); color: #c9d1d9;
  }
  ${SHELL} [data-panes-middle-result] {
    padding: 6px 10px; background: rgba(18, 20, 26, 0.92); border: 1px solid var(--lux-border-subtle, #2c2f36); border-radius: var(--lux-r-card, 6px); position: relative; pointer-events: auto;
  }
  /* The middle strip sits above the active stage pane in a flex column so its
     buttons (Reset, Clear preview, Diagnostics, Steps) are always reachable. */
  ${SHELL} .spine-stages:has([data-panes-middle-result]) {
    display: flex; flex-direction: column; gap: 8px;
  }
  ${SHELL} .spine-stages:has([data-panes-middle-result]) .spine-pane {
    position: relative; inset: auto; flex: 1 1 0; min-height: 0;
  }
  ${SHELL} .spine-stages:has([data-panes-pick-inspector]) [data-panes-middle-result] {
    pointer-events: auto; flex: 0 1 auto; min-height: 0; max-height: 65%; overflow: auto;
  }
  /* Phase 24 S2: diagnostics fold into a pill whose flyout overlays the stage —
     the strip itself stays one line high whether the pill is open or closed. */
  ${SHELL} [data-panes-middle-diagnostics] {
    display: inline-flex; position: relative;
  }
  ${SHELL} [data-panes-middle-diagnostics-toggle] {
    border-radius: 999px;
  }
  ${SHELL} [data-panes-middle-diagnostics-panel] {
    position: absolute; top: calc(100% + 6px); right: 0;
    min-width: 260px; max-width: min(420px, var(--luxon-stage-w)); max-height: 40vh; overflow: auto;
    padding: 6px 8px; background: rgba(18, 20, 26, 0.97);
    border: 1px solid var(--lux-border-subtle, #2c2f36); border-radius: var(--lux-r-card, 6px);
  }
  ${SHELL} [data-panes-middle-diagnostics-panel][data-open="0"] {
    display: none;
  }
  ${SHELL} [data-panes-middle-breadcrumb],
  ${SHELL} [data-panes-middle-as-of],
  ${SHELL} [data-panes-middle-place],
  ${SHELL} [data-panes-middle-sheet],
  ${SHELL} [data-panes-middle-mai],
  ${SHELL} [data-panes-middle-actor] {
    padding: 1px 6px; border-radius: var(--lux-r-ctl, 4px); background: var(--lux-surface-raised, #1f232b); border: 1px solid var(--lux-border-subtle, #2c2f36); color: var(--lux-text-2, #b9c1cc);
  }
  ${SHELL} [data-panes-middle-mai] {
    background: var(--lux-go-bg, #1f4f3a); color: var(--lux-go-fg, #b7f0d2); border: 1px solid var(--lux-go-border, #2f7a5a); border-radius: 999px;
  }
  ${SHELL} [data-panes-middle-next-step] {
    background: var(--lux-move-bg, #2a3544); color: var(--lux-move-fg, #9bd3ff); border: 1px solid var(--lux-move-border, #3d5a78); border-radius: 999px;
  }
  ${SHELL} [data-panes-pick-inspector="1"] {
    width: 100%; margin-top: 4px; padding: 6px 8px; background: var(--lux-surface-raised, #1f232b); border: 1px solid var(--lux-move-border, #3d5a78); border-radius: var(--lux-r-card, 6px); display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center;
  }
  ${SHELL} [data-panes-pick-layer-title] {
    color: var(--lux-text-muted, #9aa0a6);
  }
  ${SHELL} [data-panes-pick-layer-value] {
    font-weight: 600; color: var(--lux-text, #e8eaed);
  }
  ${ON} .luxon-shell-root[data-spine="1"] [data-panes-result-match="1"],
  ${ON} [data-decision-entry-focus="1"],
  ${ON} [data-luxon-highlight="1"] {
    outline: 2px solid #4a90e2;
    background: rgba(74, 144, 226, 0.14);
  }
  ${ON} .step-dec-subtitle {
    display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; line-clamp: 1; overflow: hidden; margin: 0 0 4px;
  }
  ${ON} .ds-groups {
    max-height: 220px; overflow-y: auto; padding-right: 4px; margin-bottom: 6px;
  }
  ${ON} .step-dec-body {
    min-height: 16rem; flex: 1 1 0;
  }
  /* Canvas overlays start after the left pane and the stage column (ids pinned by panes_layout.spec.js). */
  ${ON} body.has-spine #scene_as_of_btn,
  ${ON} body.has-spine #luxon-scene-dry-hud,
  ${ON} body.has-spine #luxon-scene-mesh-hud,
  ${ON} body.has-spine #luxon-scene-pick-hud,
  ${ON} body.has-spine #luxon-scene-volume-hud,
  ${ON} body.has-spine #luxon-scene-state-hud,
  ${ON} body.has-spine #scene_proposal_glance.scene-proposal-glance {
    left: var(--luxon-canvas-left) !important;
  }
  ${ON} body.has-spine #luxon-scene-dry-hud,
  ${ON} body.has-spine #luxon-scene-mesh-hud,
  ${ON} body.has-spine #luxon-scene-pick-hud,
  ${ON} body.has-spine #luxon-scene-volume-hud,
  ${ON} body.has-spine #luxon-scene-state-hud {
    max-width: min(420px, calc(100vw - var(--luxon-canvas-left) - var(--luxon-shell-rail-w, 380px) - 48px)) !important;
  }
  ${ON} body.has-spine #scene_proposal_glance.scene-proposal-glance {
    max-width: min(320px, calc(100vw - var(--luxon-canvas-left) - var(--luxon-shell-rail-w, 380px) - 48px)) !important;
  }
  /* The loop cards wrap inside the stage column instead of running into the 3D corridor
     (approval screenshots: at 1366 their 500px row covered the canvas chips). */
  ${ON} #luxon-loop-hud {
    max-width: var(--luxon-stage-w) !important;
  }
  /* Two cards per row whatever the language: longer Filipino labels wrap inside a card instead of
     stacking four rows that reach the after-Open banner (sweep, fil 1280). */
  ${ON} #luxon-loop-hud .loop-hud-cell {
    flex: 1 1 calc(50% - 6px);
    min-width: 0 !important;
  }
  ${ON} #luxon-loop-hud .loop-hud-cell button {
    white-space: normal;
    max-width: 100%;
  }
  /* Lower-left floats start after the left pane. The after-Open banner only while it floats; inside
     the Bring-in column it already moves with the stage column. */
  ${ON} #luxon-scene-stale-zone {
    left: calc(var(--luxon-shell-left-w) + 12px) !important;
  }
  ${ON} #luxon-coach-nudge {
    left: calc(var(--luxon-shell-left-w) + 16px) !important;
  }
  ${ON} #ops_after_open_banner:not(.spine-pane *) {
    left: calc(var(--luxon-shell-left-w) + var(--luxon-shell-gutter, 12px)) !important;
  }
  /* Floating panels sit between the stage column and the right column when there is room, and are
     never narrower than min(480px, 64vw) — without room they cover part of the stage column, as in
     spine (review: a pure fit left them 146-270px wide at 1280-1440). */
  ${ON} body.has-spine #luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted):not(#chat_panel),
  ${ON} body.has-spine #help_panel.visible:not(.spine-rehosted),
  ${ON} body.has-spine #side_panel.visible:not(.spine-rehosted) {
    max-width: max(min(480px, 64vw), calc(100vw - var(--luxon-shell-left-w) - var(--luxon-stage-w) - var(--luxon-shell-rail-w, 380px) - 4 * var(--luxon-shell-gutter, 12px))) !important;
  }
  ${ON}:has(.spine-copilot[data-collapsed="1"]) body.has-spine #luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted):not(#chat_panel) {
    max-width: max(min(480px, 64vw), calc(100vw - var(--luxon-shell-left-w) - var(--luxon-stage-w) - 48px - 4 * var(--luxon-shell-gutter, 12px))) !important;
  }
  /* Phase 4: the floating chat stays beside the co-pilot; it narrows to the room after the stage column
     (never under 360px; the co-pilot's own chat is 380px), so its overlap with the stage column is no
     larger than spine's (co-pilot-open collision walk: 58px wide vs spine's 20px before this rule). */
  ${ON} body.has-spine #luxon_legacy_panels > #chat_panel.visible:not(.spine-rehosted) {
    max-width: max(360px, calc(100vw - var(--luxon-shell-left-w) - var(--luxon-stage-w) - var(--luxon-shell-rail-w, 380px) - 4 * var(--luxon-shell-gutter, 12px))) !important;
  }
  /* C7: Platform Command docks beside the middle pane — it fills the 3D corridor
     and never covers the stage column. Below 1280px this whole block is off and
     the drawer keeps its replace-the-right-pane float. */
  ${ON} body.has-spine #luxon_legacy_panels > #manufacturing_panel.visible:not(.spine-rehosted) {
    left: var(--luxon-canvas-left) !important;
    right: calc(var(--luxon-shell-rail-w, 380px) + 2 * var(--luxon-shell-gutter, 12px)) !important;
    width: auto !important;
    max-width: none !important;
  }
  /* The model-less summary floats on the canvas too — same corridor bounds as
     Platform Command, so it can never sit under the left rail or the co-pilot. */
  ${ON} body.has-spine [data-finish-screen-workspace],
  ${ON} body.has-spine [data-model-less-summary] {
    position: absolute !important;
    top: max(var(--summary-top, 0px), var(--luxon-float-top, 120px)) !important;
    left: var(--luxon-canvas-left) !important;
    right: calc(var(--luxon-shell-rail-w, 380px) + 2 * var(--luxon-shell-gutter, 12px)) !important;
    width: auto !important;
  }
  ${ON} body.has-spine #luxon-tuesday-rail {
    left: var(--luxon-shell-left-w) !important;
    width: calc(100% - var(--luxon-shell-left-w)) !important;
  }
  ${ON} body.has-spine #luxon-tuesday-rail [data-role="tuesday-open-snapshot"] {
    position: static !important;
    inset: auto !important;
    max-width: min(420px, 35vw) !important;
    white-space: nowrap !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    pointer-events: none !important;
  }
}`;

/**
 * Install the stylesheet and set the attribute, together. Idempotent.
 * @param {Document} [doc]
 * @returns {boolean} whether the layout is on
 */
export function installPanesLayout(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.documentElement || !doc.head) return false;
  if (!doc.getElementById(PANES_STYLE_ID)) {
    const style = doc.createElement("style");
    style.id = PANES_STYLE_ID;
    style.textContent = PANES_CSS;
    doc.head.appendChild(style);
  }
  doc.documentElement.setAttribute(THREE_PANE_LAYOUT_ATTR, THREE_PANE_SHELL_ID);
  releaseFinishScreenRows(doc);
  // Phase 2: the left pane's This bid · More · standard-layout section (lazy, waits for the stage list).
  void import("./panes_left.js")
    .then((m) => m.mountPanesLeft(doc))
    .catch(() => {
      /* the stage list still works; the section is an addition */
    });
  // Phase 3: Waiting for you above the chat (lazy, waits for the co-pilot).
  void import("./panes_right.js")
    .then((m) => m.mountPanesRight(doc))
    .catch(() => {
      /* the chat still works; the section is an addition */
    });
  // Sprint 8: Middle pane Live Synthesized Result & preview (lazy, waits for .spine-stages).
  void import("./panes_middle_result.js")
    .then((m) => m.mountPanesMiddleResult(doc))
    .catch(() => {
      /* the stage column still works; the result strip is an addition */
    });
  return true;
}

/**
 * Remove both; the page is spine exactly.
 * @param {Document} [doc]
 */
export function removePanesLayout(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.documentElement) return;
  doc.documentElement.removeAttribute(THREE_PANE_LAYOUT_ATTR);
  doc.getElementById(PANES_STYLE_ID)?.remove();
  void import("./panes_middle_result.js")
    .then((m) => m.unmountPanesMiddleResult())
    .catch(() => {
      /* the strip is already gone with the page */
    });
}
