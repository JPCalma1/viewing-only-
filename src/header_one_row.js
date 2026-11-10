/**
 * The header is one row — never two (FW-13, a field user 2026-09-08 at 1366×768).
 *
 * The shell header is a fixed 44px band. `.id-header-root` used to `flex-wrap`,
 * so at laptop widths it grew a second row inside a box that cannot grow: the
 * top row clipped at y=-13 and the What's-next chip + project switcher spilled
 * onto the stage bar — on every screen, from cold boot. Here every piece shrinks
 * with an ellipsis instead of wrapping, and the explanatory sentence yields
 * first (the pathway button already names the move). Self-injecting; installed
 * by `injectLuxonUiPolish` after the polish tokens so it wins the cascade.
 */

const STYLE_ID = "luxon-header-one-row";

export const HEADER_ONE_ROW_CSS = `
  .luxon-shell-root .id-header-root {
    flex-wrap: nowrap;
    max-height: var(--luxon-shell-header-h, 44px);
  }
  .luxon-shell-root .id-header-chips {
    flex: 0 1 auto;
    flex-wrap: nowrap;
    min-width: 0;
    overflow: hidden;
  }
  .luxon-shell-root .id-header-bid-why {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 22rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .luxon-shell-root .id-header-root .luxon-pill[data-spine-waiting] {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 24rem;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .luxon-shell-root .id-header-root .project-switcher {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 22rem;
  }
  .luxon-shell-root .id-header-root .luxon-pathway-btn,
  .luxon-shell-root .id-header-root .luxon-pill[data-spine-waiting] *,
  .luxon-shell-root .id-header-root .spine-next-cue,
  .luxon-shell-root .id-header-root .luxon-pill[data-id-header] {
    white-space: nowrap;
  }
  .luxon-shell-root .project-switcher-empty {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  @media (max-width: 1500px) {
    .luxon-shell-root .id-header-bid-why {
      display: none;
    }
    .luxon-shell-root .id-header-root .project-switcher {
      max-width: 14rem;
    }
  }
  @media (max-width: 1280px) {
    .luxon-shell-root .id-header-subject {
      max-width: 9rem;
    }
    .luxon-shell-root .id-header-root .luxon-pill[data-spine-waiting] {
      max-width: 16rem;
    }
  }
`;

export function injectHeaderOneRow(doc = typeof document === "undefined" ? null : document) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = HEADER_ONE_ROW_CSS;
  doc.head.appendChild(style);
}

export default { HEADER_ONE_ROW_CSS, injectHeaderOneRow };
