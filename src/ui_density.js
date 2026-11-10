/**
 * Compact density + laptop Bring-in layout (scrollable, no clipped buttons).
 *
 * Compact: tighter chrome padding (not smaller text). Fit / A− turn it on.
 * Laptop: widen Bring-in without covering the co-pilot; one column scroller
 * so every Open / Process / Upload control stays reachable.
 */

export const DENSITY_CLASS = "luxon-density-compact";
const STYLE_ID = "luxon-ui-density";

const CSS = `
  /* --- Compact spacing (Fit / ≤90% scale) -------------------------------- */
  body.${DENSITY_CLASS} {
    --luxon-shell-gutter: 6px;
  }
  body.${DENSITY_CLASS} .luxon-shell-root[data-spine="1"] .spine-pane {
    gap: 8px !important;
  }
  body.${DENSITY_CLASS} .luxon-shell-root[data-spine="1"] .spine-chrome {
    padding: 2px 8px !important;
    min-height: 32px !important;
  }
  body.${DENSITY_CLASS} .luxon-shell-root[data-spine="1"] .spine-tab {
    padding: 3px 10px !important;
  }
  body.${DENSITY_CLASS} #luxon_legacy_panels > [id$="_panel"],
  body.${DENSITY_CLASS} #help_panel,
  body.${DENSITY_CLASS} #bid_panel {
    padding: 0.4rem 0.55rem !important;
  }

  /* --- One scrollable stage column (all buttons reachable) -------------- */
  .luxon-shell-root[data-spine="1"] .spine-pane {
    overflow-x: auto !important;
    overflow-y: auto !important;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    padding-bottom: 2.5rem !important;
    scrollbar-gutter: stable;
  }
  /* Natural height inside the pane — do not vh-floor (that clipped Upload). */
  .luxon-shell-root[data-spine="1"] .spine-pane > .spine-rehosted {
    flex: 0 0 auto !important;
    height: auto !important;
    max-height: none !important;
    min-height: 0 !important;
    overflow: visible !important;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane > #versions_panel.spine-rehosted {
    overflow: visible !important;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane > #versions_panel.spine-rehosted .versions-list-wrap {
    flex: none !important;
    min-height: 0 !important;
    max-height: none !important;
    overflow-x: auto !important;
    overflow-y: visible !important;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane > #bid_panel.spine-rehosted {
    overflow: visible !important;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane > #bid_panel.spine-rehosted .bid-file-list {
    max-height: none !important;
  }
  /* All-ingest / param regions: 60vh + overflow clipped Re-publish / Load more
     / Save inside a pane that already scrolls (same class as Versions). */
  .luxon-shell-root[data-spine="1"] .spine-pane [data-shell-region="ingest"],
  .luxon-shell-root[data-spine="1"] .spine-pane [data-shell-region="param"] {
    max-height: none !important;
    overflow: visible !important;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane [data-shell-region="ingest"] .versions-list-wrap {
    flex: none !important;
    min-height: 0 !important;
    max-height: none !important;
    overflow: visible !important;
  }

  /* Floating Versions / Files drawers: scroll the whole panel, not clip. */
  #versions_panel.visible,
  #files_panel.visible {
    overflow: auto !important;
  }

  /* --- Laptop width: leave room for co-pilot so controls don't overlap -- */
  @media (max-width: 1400px) {
    .luxon-shell-root[data-spine="1"] .spine-stages {
      width: min(
        560px,
        calc(100vw - var(--luxon-shell-rail-w, 380px) - 48px)
      ) !important;
    }
  }
  @media (max-width: 1279px) {
    .luxon-shell-root[data-spine="1"] .spine-stages {
      width: min(
        520px,
        calc(100vw - var(--luxon-shell-rail-w, 320px) - 40px)
      ) !important;
    }
  }
  @media (max-width: 860px) {
    .luxon-shell-root[data-spine="1"] .spine-stages {
      /* Collapsed co-pilot is ~40px; keep a strip so Ask AI stays clickable. */
      width: min(100%, calc(100vw - 56px)) !important;
    }
  }

  /* Open + Open in new tab stay tappable in a narrow Action column. */
  .versions-actions {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.35rem;
    min-width: 7.25rem;
  }
  .versions-actions .versions-load-btn {
    width: 100%;
    box-sizing: border-box;
    white-space: normal;
    text-align: center;
  }
  .versions-table {
    table-layout: auto;
    width: 100%;
  }
  /* Field 2026-09-07 (overlap #5): a long bid / manifest name ran under the
     next column. Long tokens wrap inside their own cell instead — never
     break-all (UAT #17/#18), never past the box. The layout gate
     (e2e/layout-collision.spec.ts) counts cells whose text runs past them. */
  .versions-table td,
  .versions-table th {
    overflow-wrap: anywhere;
    min-width: 0;
  }
  /* Row grammar (FABLE_3_0 A4 · row_grammar.js): one stripe says who made the row —
     amber = machine draft, green = a person decided, muted = a person closed it. */
  tr[data-row-read] > td:first-child {
    border-left: 3px solid var(--row-read-color, transparent);
  }
  span[data-row-read],
  div[data-row-read] {
    box-shadow: inset 3px 0 0 var(--row-read-color, transparent);
    padding-left: 6px;
  }
  /* Process / Open published CTAs must not sit under the Bid select. */
  .luxon-shell-root[data-spine="1"] #versions_panel.spine-rehosted .versions-process-cta,
  .luxon-shell-root[data-spine="1"] #versions_panel.spine-rehosted [data-versions-process],
  .luxon-shell-root[data-spine="1"] #versions_panel.spine-rehosted .versions-open-published {
    position: static !important;
    margin: 0.5rem 0 !important;
    max-width: 100%;
  }
`;

/** Install layout + density CSS once (safe to call from boot / Fit). */
export function installUiDensityStyles(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.head) return false;
  const existing = doc.getElementById(STYLE_ID);
  if (existing) {
    // Keep CSS current across HMR / repeated sync (replace text, keep node).
    if (existing.textContent !== CSS) existing.textContent = CSS;
    return false;
  }
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
  return true;
}

/** Toggle compact spacing. Does not change --luxon-ui-scale / text size. */
export function setCompactDensity(on, doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.body) return false;
  installUiDensityStyles(doc);
  doc.body.classList.toggle(DENSITY_CLASS, Boolean(on));
  return doc.body.classList.contains(DENSITY_CLASS);
}

/** Compact when UI scale is at or below 90% (Fit / A− ladder). */
export function syncDensityWithScale(scale, doc = typeof document !== "undefined" ? document : null) {
  const n = Number(scale);
  // Always install laptop Bring-in width even at 100% scale.
  installUiDensityStyles(doc);
  return setCompactDensity(Number.isFinite(n) && n <= 0.9 + 1e-6, doc);
}
