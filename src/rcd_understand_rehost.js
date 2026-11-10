/**
 * Dock `#rcd_panel` into the Understand spine pane (field UAT D4 leftover).
 *
 * The floating RCD drawer sat on the 3D canvas + Chat + the compact
 * Understand card — a field user's "overlapping padin" after four days of CSS
 * token ships. Rehost uses the same `.spine-rehosted` contract as Versions
 * / Bid Upload: flow layout in the stage column, not a fixed overlay.
 * Compact `.spine-rcd-host` hides so the full panel is the one RCD surface.
 * Never a new dashboard. RCD² C/W/F stays authored.
 */

const STYLE_ID = "luxon-rcd-understand-rehost";

const CSS = `
  /* Full RCD table needs more than the 420px chip column. */
  .luxon-shell-root[data-spine="1"]:has(.spine-pane[data-stage="understand"] #rcd_panel.spine-rehosted) .spine-stages {
    width: min(560px, 42vw);
  }
  .luxon-shell-root[data-spine="1"] .spine-pane[data-stage="understand"] #rcd_panel.spine-rehosted {
    overflow: auto;
    min-height: 0;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane[data-stage="understand"] .spine-rcd-host[data-rcd-superseded-by-panel="1"] {
    display: none !important;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane[data-stage="understand"] .rcd-draft-table-wrap {
    overflow-x: auto;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane[data-stage="understand"] .rcd-draft-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--lux-fs-sm, 0.875rem);
  }
`;

function _injectCss(doc) {
  if (!doc?.head || doc.getElementById(STYLE_ID)) return false;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
  return true;
}

function _hideCompactCard(pane) {
  const card = pane?.querySelector?.(".spine-rcd-host");
  if (!card) return false;
  card.hidden = true;
  card.dataset.rcdSupersededByPanel = "1";
  return true;
}

/**
 * Move the RCD drawer into Understand when the spine pane exists.
 * Observes until the pane appears (drawer mounts before spine).
 * @param {HTMLElement|null|undefined} panelEl
 * @param {Document} [doc]
 * @returns {{ placed: boolean, dispose: () => void }}
 */
export function installRcdUnderstandRehost(panelEl, doc = typeof document !== "undefined" ? document : null) {
  if (!panelEl || !doc?.body) return { placed: false, dispose() {} };
  _injectCss(doc);
  const home = panelEl.parentNode;
  const next = panelEl.nextSibling;
  let observer = null;

  const place = () => {
    const pane = doc.querySelector(
      '.luxon-shell-root[data-spine="1"] .spine-pane[data-stage="understand"]',
    );
    if (!pane) return false;
    if (panelEl.parentElement !== pane) pane.appendChild(panelEl);
    panelEl.classList.add("spine-rehosted");
    _hideCompactCard(pane);
    return true;
  };

  const placed = place();
  if (!placed) {
    observer = new MutationObserver(() => {
      if (!panelEl.isConnected) {
        observer.disconnect();
        return;
      }
      if (place()) observer.disconnect();
    });
    observer.observe(doc.body, { childList: true, subtree: true });
  }

  return {
    placed,
    dispose() {
      try {
        observer?.disconnect();
      } catch {
        /* idempotent */
      }
      try {
        panelEl.classList.remove("spine-rehosted");
        if (home) home.insertBefore(panelEl, next);
      } catch {
        /* pane may already be gone */
      }
    },
  };
}

export { CSS as RCD_UNDERSTAND_REHOST_CSS };

export default { installRcdUnderstandRehost };
