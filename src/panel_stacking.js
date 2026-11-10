/**
 * Keep spine tabs + More menu above floating drawer panels.
 *
 * Floating panels live under `#luxon_legacy_panels` (z-index 8). That host
 * paints over the shell, so tabs (inside the shell) and the Menu flyout were
 * unclickable — employees had to hard-refresh. This sheet lifts chrome and
 * tucks panel tops under the spine bar + disclaimer via `--luxon-float-top`.
 */

const STYLE_ID = "luxon-panel-stacking";

const CSS = `
  
  body.has-spine {
    --luxon-float-top: calc(
      var(--luxon-shell-header-h) + var(--luxon-shell-timeline-h)
      + var(--luxon-spine-chrome-h, 128px)
      + var(--luxon-shell-disclaimer-offset, 0px)
      + var(--luxon-tuesday-rail-h, 0px)
    );
  }

  body.has-spine:has(.luxon-shell-root[data-spine="1"]):has(#luxon-tuesday-rail:not([hidden])) {
    --luxon-tuesday-rail-h: 40px;
  }
  body.has-spine:has(.luxon-shell-root[data-spine="1"]) #luxon-tuesday-rail {
    top: calc(var(--luxon-float-top) - var(--luxon-tuesday-rail-h, 0px));
    left: 0;
    transform: none;
    z-index: 6;
    width: 100%;
    max-width: none;
    height: var(--luxon-tuesday-rail-h, 40px);
    max-height: none;
    box-sizing: border-box;
    padding: 4px 8px;
    overflow: auto;
    align-items: flex-start;
    background: #14161c;
  }
  body.has-spine:has(.luxon-shell-root[data-spine="1"]) #luxon-tuesday-rail > button {
    flex: 0 0 auto;
    white-space: nowrap;
  }
  
  body.has-spine .luxon-shell-root[data-spine="1"] .spine-chrome {
    position: fixed !important;
    top: calc(var(--luxon-shell-header-h) + var(--luxon-shell-timeline-h)) !important;
    left: 0 !important;
    right: 0 !important;
    z-index: 100 !important;
  }
  
  .luxon-shell-root[data-spine="1"] .spine-pane > .spine-rehosted[data-spine-dismissed="1"] {
    display: none !important;
  }
  
  
  body.has-spine #luxon_legacy_panels > [id$="_panel"]:not(#chat_panel):not(#ingest_panel):not(#decision_space_panel),
  body.has-spine #help_panel,
  body.has-spine #side_panel,
  body.has-spine #bid_panel {
    top: var(--luxon-float-top) !important;
    height: calc(100% - var(--luxon-float-top) - var(--luxon-shell-bottom-h, var(--luxon-shell-strip-h, 40px))) !important;
    overflow: auto !important;
  }
  
  body.has-spine #luxon_legacy_panels > #chat_panel {
    top: var(--luxon-float-top) !important;
    height: calc(100% - var(--luxon-float-top) - var(--luxon-shell-bottom-h, var(--luxon-shell-strip-h, 40px))) !important;
    overflow: hidden !important;
  }
  
  body.has-spine #luxon_legacy_panels > #chat_panel .llm-quick-actions {
    max-height: min(5.5rem, 22vh);
    overflow: auto;
    flex-shrink: 1;
    min-height: 0;
  }
  body.has-spine #luxon_legacy_panels > #chat_panel .llm-input {
    min-height: 44px;
  }
  
  body.has-spine #luxon_legacy_panels > #ingest_panel {
    top: var(--luxon-float-top) !important;
    height: calc(100% - var(--luxon-float-top) - var(--luxon-shell-bottom-h, var(--luxon-shell-strip-h, 40px))) !important;
    overflow: hidden !important;
  }
  
  body.has-spine #luxon_legacy_panels > #decision_space_panel {
    top: var(--luxon-float-top) !important;
    height: calc(100% - var(--luxon-float-top) - var(--luxon-shell-bottom-h, var(--luxon-shell-strip-h, 40px))) !important;
    overflow: hidden !important;
  }
  
  body.has-spine .luxon-shell-root[data-spine="1"] .spine-pane > #bid_panel.spine-rehosted,
  body.has-spine .luxon-shell-root[data-spine="1"] .spine-pane > .spine-rehosted {
    top: auto !important;
    height: auto !important;
    max-height: none !important;
    flex: 0 0 auto; 
  }
  
  body.has-spine:has(.spine-copilot:not([data-collapsed="1"])) #luxon_legacy_panels > [id$="_panel"]:not(.spine-rehosted),
  body.has-spine:has(.spine-copilot:not([data-collapsed="1"])) #help_panel:not(.spine-rehosted),
  body.has-spine:has(.spine-copilot:not([data-collapsed="1"])) #side_panel:not(.spine-rehosted),
  body.has-spine:has(.spine-copilot:not([data-collapsed="1"])) #bid_panel:not(.spine-rehosted) {
    right: calc(var(--luxon-shell-rail-w, 380px) + var(--luxon-shell-gutter, 12px) + 8px) !important;
    max-width: calc(100vw - var(--luxon-shell-rail-w, 380px) - var(--luxon-shell-gutter, 12px) - 24px) !important;
  }
  body.has-spine:has(.spine-copilot[data-collapsed="1"]) #luxon_legacy_panels > [id$="_panel"]:not(.spine-rehosted),
  body.has-spine:has(.spine-copilot[data-collapsed="1"]) #help_panel:not(.spine-rehosted),
  body.has-spine:has(.spine-copilot[data-collapsed="1"]) #side_panel:not(.spine-rehosted),
  body.has-spine:has(.spine-copilot[data-collapsed="1"]) #bid_panel:not(.spine-rehosted) {
    right: calc(48px + var(--luxon-shell-gutter, 12px)) !important;
    max-width: calc(100vw - 72px) !important;
  }
  
  body.has-spine #luxon-first-visit-card {
    left: auto !important;
    right: calc(var(--luxon-shell-rail-w, 40px) + 2 * var(--luxon-shell-gutter, 12px)) !important;
    transform: none !important;
    width: min(340px, calc(100vw - min(520px, 52vw) - var(--luxon-shell-rail-w, 288px) - 3 * var(--luxon-shell-gutter, 12px))) !important;
    min-width: 0 !important;
    max-width: min(340px, calc(100vw - min(520px, 52vw) - var(--luxon-shell-rail-w, 288px) - 3 * var(--luxon-shell-gutter, 12px))) !important;
    box-sizing: border-box !important;
  }
  @media (max-width:900px){body.has-spine #luxon-first-visit-card{display:block!important;left:12px!important;right:52px!important;top:calc(var(--luxon-float-top,160px) + var(--luxon-tuesday-rail-h,40px))!important;width:auto!important;max-width:none!important;max-height:calc(100vh - var(--luxon-float-top,160px) - var(--luxon-tuesday-rail-h,40px) - var(--luxon-shell-bottom-h,48px))!important;overflow:auto!important;z-index:3!important}body.has-spine:has(.spine-pane[data-stage="bring_in"]:not([hidden])) #luxon-first-visit-card{display:none!important}}
  /* Phone spine is min(100%, 100vw - 64px). The card is in that pane (welcome_card.js); keep it in flow so it does not cover the column. */
  @media (max-width:719px){html body.has-spine #luxon-first-visit-card{position:static!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;width:auto!important;max-width:none!important;display:block!important}}
`;

/** Idempotent inject — call once from drawer / spine boot. */
export function installPanelStackingStyles(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.head || doc.getElementById(STYLE_ID)) return false;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
  return true;
}
