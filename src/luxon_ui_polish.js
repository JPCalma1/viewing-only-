/**
 * Luxon shell UI polish — shared button, form, and panel interior styles.
 * Injected once at shell mount so Boxes A–G read consistently inside-out.
 *
 * Colour literals here are migrating to the design tokens in
 * `ui/tokens.js` (the documented §5.1 colour language). Adoption is
 * behaviour-preserving: every `var(--lux-…)` carries the original hex as a
 * fallback, so the rendered colour is identical whether or not the token
 * sheet loaded.
 */

import { injectLuxonTokens } from "./ui/tokens.js";
import { injectHeaderOneRow } from "./header_one_row.js"; // FW-13: the header is one row
const STYLE_ID = "luxon-ui-polish-styles";

export const LUXON_UI_POLISH_CSS = `

  .luxon-shell-root [data-shell-region="param"],
  .luxon-shell-root [data-shell-region="ingest"],
  .luxon-shell-root [data-shell-region="llm"],
  .luxon-shell-root [data-shell-region="scene"],
  .luxon-shell-root [data-shell-region="notif"] {
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.38);
  }

  .luxon-shell-root button:focus-visible,
  .luxon-shell-root [role="button"]:focus-visible,
  .luxon-shell-root a.panel-quick-btn:focus-visible,
  .luxon-shell-root input:focus-visible,
  .luxon-shell-root select:focus-visible,
  .luxon-shell-root textarea:focus-visible {
    outline: 2px solid var(--lux-focus, #4a90e2);
    outline-offset: 2px;
  }
  .luxon-shell-root button:disabled,
  .luxon-shell-root button[disabled] {
    opacity: var(--lux-disabled-opacity, 0.5);
    cursor: not-allowed;
  }

  .param-box-panel,
  .llm-box {
    display: flex;
    flex-direction: column;
    gap: var(--luxon-shell-panel-inner-gap);
    min-width: 0;
    min-height: 0;
    height: 100%;
  }
  .param-box-body,
  .llm-box-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--luxon-shell-panel-inner-gap);
  }
  .param-box-summary {
    font-size: var(--lux-fs-xs, 0.8rem);
    color: var(--lux-text-faint, #8a9099);
    line-height: 1.25;
    padding-bottom: var(--luxon-shell-panel-action-gap);
    margin: 0;
    border-bottom: var(--luxon-shell-panel-divider);
  }
  .param-box-field {
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
    min-width: 0;
  }
  .param-box-field > span,
  .param-box-field-label {
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 600;
    color: #b9c1cc;
  }
  .param-box-input,
  .param-box-custom,
  .param-box-scope-input {
    width: 100%;
    box-sizing: border-box;
    background: #14171c;
    color: #e8eaed;
    border: 1px solid #3a3f48;
    border-radius: 5px;
    padding: 0.32rem 0.45rem;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-family: inherit;
    transition: border-color var(--luxon-motion-fast, 0.12s) ease, background-color var(--luxon-motion-fast, 0.12s) ease;
  }
  .param-box-input:focus-visible,
  .param-box-custom:focus-visible,
  .param-box-scope-input:focus-visible,
  .param-box-scope-hint:focus-visible {
    border-color: #4a6fa8;
    outline: 2px solid var(--lux-focus, #4a90e2);
    outline-offset: 1px;
  }
  .param-box-custom {
    min-height: 4.5rem;
    resize: vertical;
    font-family: ui-monospace, monospace;
    font-size: var(--lux-fs-xs, 0.8rem);
  }
  .param-box-scope-wrap {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .param-box-scope-list {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .param-box-scope-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(6.25rem, 7.5rem) 1.75rem;
    align-items: center;
    gap: 0.3rem;
    padding: 0.28rem 0.32rem;
    background: #161920;
    border: var(--luxon-shell-panel-border);
    border-radius: 5px;
    min-width: 0;
  }
  .param-box-scope-row .param-box-scope-input {
    width: 100%;
    min-width: 0;
  }
  .param-box-scope-hint {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    background: #14171c;
    color: #cfe6ff;
    border: 1px solid #3a3f48;
    border-radius: 5px;
    padding: 0.28rem 0.35rem;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-family: inherit;
    cursor: pointer;
    transition: border-color var(--luxon-motion-fast, 0.12s) ease, background-color var(--luxon-motion-fast, 0.12s) ease;
  }
  .param-box-scope-remove {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    padding: 0;
    border: 1px solid #555;
    border-radius: 5px;
    background: #2a2e36;
    color: #e8eaed;
    cursor: pointer;
    font-size: var(--lux-fs-sm, 0.875rem);
    line-height: 1;
    transition: background-color var(--luxon-motion-fast, 0.12s) ease, border-color var(--luxon-motion-fast, 0.12s) ease, color var(--luxon-motion-fast, 0.12s) ease;
  }
  .param-box-scope-remove:hover {
    background: #4a2828;
    border-color: #8a4545;
    color: #ffb4b4;
  }
  .param-box-scope-remove:focus-visible,
  [data-shell-region="ingest"] .ingest-expand-btn:focus-visible {
    outline: 2px solid var(--lux-focus, #4a90e2);
    outline-offset: 1px;
  }
  .param-box-add-scope,
  .param-box-save {
    border-radius: 6px;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 600;
    padding: 0.38rem 0.75rem;
    cursor: pointer;
    min-height: 2rem;
    min-width: 7.5rem;
    font-family: inherit;
    transition: background-color var(--luxon-motion-fast, 0.12s) ease, border-color var(--luxon-motion-fast, 0.12s) ease, color var(--luxon-motion-fast, 0.12s) ease, opacity var(--luxon-motion-fast, 0.12s) ease;
  }
  .param-box-add-scope {
    align-self: flex-start;
    background: #2a2e36;
    color: #cfe6ff;
    border: 1px solid #4a6fa8;
  }
  .param-box-add-scope:hover:not(:disabled),
  .llm-box-add-ref:hover,
  .decision-strip-view-all:hover { background: #333842; border-color: #5a8fd8; }
  .param-box-add-scope:disabled {
    opacity: 1;
    background: #22262d;
    border-color: #353a44;
    color: var(--lux-text-faint, #8a9099);
    cursor: not-allowed;
  }
  .param-box-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    flex-shrink: 0;
    padding-top: var(--luxon-shell-panel-action-gap);
    border-top: var(--luxon-shell-panel-action-divider);
    background: var(--luxon-shell-panel-bg);
    box-shadow: 0 -6px 14px rgba(0, 0, 0, 0.28);
  }
  .param-box-save {
    background: #2c5fb8;
    color: #fff;
    border: 1px solid #3771d6;
  }
  .param-box-save:hover:not(:disabled) { background: #3771d6; border-color: #4a84e8; }
  .param-box-save:active:not(:disabled) { background: #245099; border-color: #2c5fb8; }
  .param-box-save:disabled {
    opacity: 1;
    background: #2a3a52;
    border-color: #3a4a62;
    color: #8a9099;
    cursor: not-allowed;
  }

  [data-shell-region="ingest"] .ingest-header-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.15rem;
  }
  [data-shell-region="ingest"] .ingest-header-row h4 {
    margin: 0;
    font-size: var(--lux-fs-sm, 0.875rem);
    font-weight: 600;
    color: #f0f4f8;
  }
  [data-shell-region="ingest"] .ingest-search-field {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    font-size: var(--lux-fs-xs, 0.8rem);
    color: #b9c1cc;
    margin: 0.35rem 0;
  }
  [data-shell-region="ingest"] .ingest-search-field input {
    background: #14171c;
    border: 1px solid #3a3f48;
    border-radius: 5px;
    color: #e8eaed;
    padding: 0.32rem 0.45rem;
    font-size: var(--lux-fs-xs, 0.8rem);
  }
  [data-shell-region="ingest"] .versions-list-wrap {
    flex: 1;
    min-height: 0;
    overflow: auto;
    border: var(--luxon-shell-panel-action-divider);
    border-radius: 5px;
    margin-top: var(--luxon-shell-panel-action-gap);
  }
  [data-shell-region="ingest"] .ingest-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--lux-fs-xs, 0.8rem);
  }
  [data-shell-region="ingest"] .ingest-table th,
  [data-shell-region="ingest"] .ingest-table td {
    padding: 0.28rem 0.35rem;
    border-bottom: 1px solid #2a2e36;
    text-align: left;
    vertical-align: middle;
  }
  [data-shell-region="ingest"] .ingest-table th {
    position: sticky;
    top: 0;
    background: #1a1d23;
    color: #9aa0a6;
    font-weight: 600;
    z-index: 1;
  }
  [data-shell-region="ingest"] .ingest-table td:first-child,
  [data-shell-region="ingest"] .ingest-table th:first-child {
    width: 1.5rem;
    padding-left: 0.25rem;
    padding-right: 0.15rem;
    text-align: center;
  }
  [data-shell-region="ingest"] .ingest-table td:nth-child(3) {
    max-width: 7rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  [data-shell-region="ingest"] .ingest-table tbody tr:nth-child(odd) { background: #181b21; }
  [data-shell-region="ingest"] .ingest-table tbody tr:nth-child(even) { background: #1f232a; }
  [data-shell-region="ingest"] .ingest-table tbody tr:hover:not(.ingest-detail-row) {
    background: rgba(74, 144, 226, 0.1);
  }
  [data-shell-region="ingest"] .ingest-table tbody tr.ingest-detail-row { background: #14171c; }
  [data-shell-region="ingest"] .ingest-expand-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.35rem;
    min-height: 1.35rem;
    width: 1.35rem;
    height: 1.35rem;
    padding: 0;
    border: 1px solid #3a3f48;
    border-radius: 4px;
    background: #1a1e26;
    color: #9aa0a6;
    font-size: var(--lux-fs-xs, 0.8rem);
    line-height: 1;
    cursor: pointer;
    font-family: inherit;
  }
  [data-shell-region="ingest"] .ingest-expand-btn:hover:not(:disabled) {
    border-color: #4d6ea8;
    color: #cfe6ff;
    background: #252a34;
  }
  [data-shell-region="ingest"] .ingest-expand-btn:disabled {
    opacity: 0.28;
    cursor: default;
  }
  [data-shell-region="ingest"] .ingest-expand-btn[aria-expanded="true"] {
    border-color: #4a90e2;
    color: #9bd3ff;
    background: #1f3a5c;
  }
  [data-shell-region="ingest"] .ingest-detail-row td {
    padding: 0.35rem 0.5rem 0.45rem 1.75rem;
    border-bottom: 1px solid #2a2e36;
  }
  [data-shell-region="ingest"] .ingest-csv-snippet {
    margin: 0;
    padding: 0.35rem 0.5rem;
    background: #111418;
    border: 1px dashed #333842;
    border-radius: 4px;
    font-family: ui-monospace, monospace;
    font-size: var(--lux-fs-xs, 0.8rem);
    color: #b9c1cc;
    line-height: 1.35;
    max-height: 6rem;
    overflow: auto;
    white-space: pre-wrap;
    word-break: break-word;
  }
  [data-shell-region="ingest"] .ingest-more-btn { margin-top: 0.45rem; width: 100%; }

  .llm-box-message {
    width: 100%;
    box-sizing: border-box;
    min-height: 4.5rem;
    resize: vertical;
    background: #14171c;
    color: #e8eaed;
    border: 1px solid #3a3f48;
    border-radius: 5px;
    padding: 0.4rem 0.5rem;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-family: inherit;
    line-height: 1.4;
  }
  .llm-box-add-ref,
  .llm-box-submit {
    border-radius: 6px;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 600;
    padding: 0.35rem 0.7rem;
    min-height: 2rem;
    cursor: pointer;
    font-family: inherit;
  }
  .llm-box-add-ref {
    flex: 0 0 auto;
    min-width: 2rem;
    width: 2rem;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: #2a2e36;
    color: #cfe6ff;
    border: 1px solid #4a6fa8;
  }
  .llm-box-submit {
    flex: 0 0 auto;
    white-space: nowrap;
    background: #2c5fb8;
    color: #fff;
    border: 1px solid #3771d6;
  }
  .llm-box-submit:hover:not(:disabled) { background: #3771d6; }
  .llm-box-submit:disabled {
    background: #2a3a52;
    border-color: #3a4a62;
    color: #8a9099;
    cursor: not-allowed;
    opacity: var(--lux-disabled-opacity, 0.5);
  }
  .llm-box-submit-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: nowrap;
    flex-shrink: 0;
    min-width: 0;
    padding-top: 0.35rem;
    margin-top: 0;
    border-top: 1px solid #2c2f36;
    background: var(--luxon-shell-panel-bg);
    box-shadow: 0 -6px 14px rgba(0, 0, 0, 0.28);
  }
  .llm-box-status {
    font-size: var(--lux-fs-xs, 0.8rem);
    color: var(--lux-text-faint, #8a9099);
    line-height: 1.25;
    min-height: 0;
    margin: 0;
  }
  .llm-box-tool-hints {
    font-size: var(--lux-fs-xs, 0.8rem);
    color: #8a8f9a;
    line-height: 1.35;
    padding: 0.35rem;
    background: #14171c;
    border: var(--luxon-shell-panel-divider);
    border-radius: 5px;
  }
  .llm-box-tool-hints-title { font-weight: 600; color: #b9c1cc; margin-bottom: 0.2rem; }
  .llm-box-picker {
    flex: 1 1 100%;
    order: 10;
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    padding: 0.3rem;
    background: #14171c;
    border: 1px solid #4a6fa8;
    border-radius: 5px;
    max-height: 7.5rem;
    overflow: auto;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.42);
    z-index: 2;
    min-width: 0;
  }
  .llm-box-picker[hidden] {
    display: none !important;
  }
  .llm-box-picker-item {
    display: block;
    width: 100%;
    box-sizing: border-box;
    text-align: left;
    background: transparent;
    border: none;
    color: #cfe6ff;
    padding: 0.3rem 0.4rem;
    border-radius: 4px;
    cursor: pointer;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-family: ui-monospace, monospace;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .llm-box-picker-item:hover { background: rgba(74, 144, 226, 0.15); }
  .llm-box-picker-item:active { background: rgba(74, 144, 226, 0.28); }
  .llm-box-picker-item:focus-visible {
    background: rgba(74, 144, 226, 0.12);
  }

  .decision-strip {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-width: 0;
    flex: 1 1 auto;
  }
  .decision-strip-status {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    flex: 0 0 auto;
    flex-shrink: 0;
  }
  .decision-strip-label {
    font-size: var(--lux-fs-xs, 0.8rem);
    color: #9aa0a6;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }
  .luxon-pill{display:inline-block;padding:.12rem .45rem;border-radius:999px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;white-space:nowrap}
  .luxon-pill--go{background:var(--lux-go-bg,#1f4f3a);color:var(--lux-go-fg,#b7f0d2)}
  .luxon-pill--check{background:var(--lux-check-bg,#3a3520);color:var(--lux-check-fg,#ffe08a)}
  .luxon-pill--act{background:var(--lux-act-bg,#5c2323);color:var(--lux-act-fg,#ffb4b4)}
  .luxon-pill--move{background:var(--lux-move-bg,#2a3544);color:var(--lux-move-fg,#9bd3ff)}
  .my-work-item{cursor:pointer;text-align:left;width:100%;font:inherit;color:var(--lux-fg-0,#e6e8ec)}
  .decision-strip-list {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: 0.65rem;
    min-width: 0;
    overflow: hidden;
  }
  .decision-strip-row {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    font-size: var(--lux-fs-xs, 0.8rem);
  }
  .decision-strip-ts, .decision-strip-kind, .decision-strip-actor, .decision-strip-row .luxon-pill { flex-shrink: 0; }
  .decision-strip-ts { color: var(--lux-text-faint, #8a9099); font-family: ui-monospace, monospace; font-size: var(--lux-fs-xs, 0.8rem); }

  @media (max-width: 1279px) { .decision-strip-ts { display: none; } }
  .decision-strip-kind { color: #9bd3ff; font-weight: 600; }
  .decision-strip-actor { color: #b9c1cc; }
  .decision-strip-summary {
    color: #d0d6df;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .decision-strip-row--ingest { cursor: pointer; }
  .decision-strip-row--ingest:hover .decision-strip-summary { text-decoration: underline; }
  .decision-strip-empty {
    color: var(--lux-text-faint, #8a9099);
    font-style: italic;
    font-size: var(--lux-fs-xs, 0.8rem);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .decision-strip-footer {
    flex: 0 0 auto;
    flex-shrink: 0;
  }
  .decision-strip-view-all {
    background: #2a2e36;
    color: #cfe6ff;
    border: 1px solid #4a6fa8;
    border-radius: 5px;
    padding: 0.2rem 0.55rem;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    min-height: 1.5rem;
    line-height: 1.2;
  }
  .decision-strip-view-all:focus-visible,
  .llm-box-add-ref:focus-visible,
  .param-box-add-scope:focus-visible,
  .param-box-save:focus-visible:not(:disabled),
  .llm-box-submit:focus-visible,
  .llm-box-picker-item:focus-visible,
  .llm-box-dismiss:focus-visible,
  .luxon-drawer-launcher:focus-visible,
  .orchestration-timeline-action:focus-visible,
  .orchestration-timeline-pinned .orchestration-timeline-action:focus-visible,
  .luxon-shell-root .panel-quick-btn:focus-visible,
  .luxon-shell-root .versions-refresh-btn:focus-visible,
  .luxon-shell-root .ingest-more-btn:focus-visible {
    outline: 2px solid var(--lux-focus, #4a90e2);
    outline-offset: 2px;
  }

  .luxon-shell-root .panel-quick-btn,
  .luxon-shell-root .versions-refresh-btn {
    min-height: 1.75rem;
    border: 1px solid #3a3f48;
    background: #1f232b;
    color: #d2d6dc;
    border-radius: 6px;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 600;
    padding: 0.28rem 0.6rem;
    cursor: pointer;
    font-family: inherit;
  }
  .luxon-shell-root .panel-quick-btn:hover,
  .luxon-shell-root .versions-refresh-btn:hover {
    border-color: #4d6ea8;
    color: #f2f6ff;
    background: #282d36;
  }

  .luxon-shell-root [data-shell-region="header"] {
    min-width: 0;
  }
  .id-header-root {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
  }
  .id-header-subject {
    flex: 0 1 auto;
    max-width: 14rem;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .id-header-chips {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    min-width: 0;
    max-width: 100%;
  }

  .id-header-chips .luxon-pill[data-id-header] {
    max-width: 9rem;
  }
  .luxon-pill[data-id-header].id-header-run {
    max-width: 10rem;
  }
  .id-header-gate-pass { background: var(--lux-go-bg, #1f4f3a); border-color: var(--lux-go-border, #2f7a5a); color: var(--lux-go-fg, #b7f0d2); }
  .id-header-gate-fail { background: var(--lux-act-bg, #5c2323); border-color: var(--lux-act-border, #c55); color: var(--lux-act-fg, #ffb4b4); }

  .id-header-gate-warning,
  .id-header-gate-hold { background: #4a3f14; border-color: #c9a227; color: var(--lux-check-fg, #ffe08a); }
  .id-header-exec-dry_run { background: var(--lux-human-bg, #3a2a4a); border-color: var(--lux-human-border, #8a6acb); color: var(--lux-human-fg, #d6c1ff); }

  [data-shell-region="ingest"] .versions-status {
    font-size: var(--lux-fs-xs, 0.8rem);
    line-height: 1.25;
    padding: 0.08rem 0;
    background: transparent;
    color: var(--lux-text-faint, #8a9099);
  }
  [data-shell-region="ingest"] .versions-status-empty {
    color: var(--lux-text-faint, #8a9099);
  }
  [data-shell-region="ingest"] .ingest-table tbody td[colspan] {
    font-size: var(--lux-fs-xs, 0.8rem);
    color: var(--lux-text-faint, #8a9099);
    font-style: italic;
    line-height: 1.25;
    padding: 0.3rem 0.4rem;
  }
  [data-shell-region="scene"] .scene-box-state--empty {
    font-size: var(--lux-fs-xs, 0.8rem);
    color: var(--lux-text-faint, #8a9099);
    line-height: 1.25;
  }
  [data-shell-region="scene"] .scene-box-state--empty:hover {
    color: #8aa4c0;
  }
  [data-shell-region="notif"] .notif-empty {
    font-size: var(--lux-fs-xs, 0.8rem);
    color: var(--lux-text-faint, #8a9099);
    line-height: 1.25;
    padding: 0.3rem 0.4rem;
    font-style: italic;
  }
  [data-shell-region="notif"] .notif-list {
    min-height: 2.25rem;
  }

  #scene_context_bar,
  .scene-context-bar {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.35);
    font-family: ui-monospace, monospace;
    letter-spacing: 0.01em;
  }

  #scene_context_bar:not(:has(.scene-context-bar__trail)),
  .scene-context-bar:not(:has(.scene-context-bar__trail)) {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .scene-context-bar__scene {
    flex: 0 1 auto;
    max-width: min(18rem, 42%);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
    color: #e8eaed;
  }
  .scene-context-bar__trail {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: #9aa0a6;
  }
  .scene-context-bar__sep {
    flex: 0 0 auto;
    color: var(--lux-text-faint, #8a9099);
    user-select: none;
  }
  @media (max-width: 1279px) {
    .scene-context-bar__scene {
      max-width: min(14rem, 38%);
    }
  }
  @media (max-width: 860px) {
    #scene_context_bar,
    .scene-context-bar {
      gap: 0.25rem;
    }
    .scene-context-bar__scene {
      max-width: min(10rem, 36%);
    }
  }
  @media (max-height: 820px) {
    .llm-box-tool-hints { display: none; }
    .llm-box-message { min-height: 2.25rem; }
    .llm-box-ref-row { gap: 0.15rem; }
  }
`;

export function injectLuxonUiPolish() {
  if (typeof document === "undefined") return;
  injectLuxonTokens(); injectHeaderOneRow(); // tokens first, then the one-row header rules (FW-13)
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = LUXON_UI_POLISH_CSS;
  document.head.appendChild(style);
}

export default { injectLuxonUiPolish, LUXON_UI_POLISH_CSS };
