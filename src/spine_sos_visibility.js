/**
 * Stage + SOS path visibility — runtime UX for laptop (~1366) and PC (~1440+).
 *
 * One path for all stages (Bring in → Understand → Decide → Issue):
 * stage nav flags · Recommended next · waiting chip · soft readiness ·
 * subnav · output readiness · upload CTA · SOS trail / climb glance.
 * Laptop vs PC was crowding + burial + ellipsis — wrap, pin, and unclip.
 */

export const SOS_VISIBILITY_STYLE_ID = "lux-spine-sos-visibility-styles";

/** Laptop + common PC widths share wrap; very wide desktops keep a single row. */
export const SOS_CHROME_WRAP_MAX_PX = 1440;

const CSS = `
  /* Chrome height token — spine_shell positions stages/copilot/banner off this. */
  .luxon-shell-root[data-spine="1"] .spine-chrome {
    flex-wrap: wrap;
    row-gap: 4px;
    align-items: center;
    --luxon-spine-chrome-h: 38px;
  }

  /* Unclip stage nav so Recommended flag + Issue (4th) stay visible —
     a field user recording showed only Bring in / Understand / Decide. */
  .luxon-shell-root[data-spine="1"] .spine-nav-host {
    overflow-x: visible;
    overflow-y: visible;
    flex: 1 1 auto;
    min-width: 0;
  }
  .luxon-shell-root[data-spine="1"] .spine-tabs {
    width: auto !important;
    max-width: 100%;
  }
  .luxon-shell-root[data-spine="1"] .spine-tabs::part(tabs) {
    flex-wrap: wrap;
    row-gap: 2px;
  }
  .luxon-shell-root[data-spine="1"] .spine-tab--next,
  .luxon-shell-root[data-spine="1"] .spine-tab-flag,
  .luxon-shell-root[data-spine="1"] .spine-tab[data-stage="issue"] {
    flex-shrink: 0;
  }
  .luxon-shell-root[data-spine="1"] .spine-nav-guide {
    white-space: normal;
    max-width: min(36rem, 100%);
    overflow: visible;
    line-height: 1.35;
  }

  /* Waiting chip: allow SOS / Process face to wrap instead of ellipsis. */
  .luxon-shell-root[data-spine="1"] .luxon-pill[data-spine-waiting],
  .luxon-pill[data-spine-waiting] {
    max-width: min(36rem, 100%);
    white-space: normal;
    line-height: 1.35;
    overflow: visible;
    text-overflow: unset;
    border-radius: 8px;
    padding: 2px 8px;
    border: 1px solid var(--lux-check-border, #5a4524);
    color: var(--lux-check-fg, #f6c177);
  }
  .luxon-pill[data-spine-waiting][data-signal="sos"] {
    flex: 0 1 auto;
    font-weight: 700;
  }

  /* Recommended next: readable wrap on crowded chrome. */
  .luxon-shell-root[data-spine="1"] .spine-next {
    max-width: min(36rem, 100%);
    white-space: normal;
    overflow: visible;
    text-overflow: unset;
    height: auto;
    line-height: 1.3;
  }
  .luxon-shell-root[data-spine="1"] .spine-next-host {
    flex: 0 1 auto;
    min-width: 0;
  }
  /* Cadence echo on the same What's next chip — reading, not a second GPS. */
  .luxon-shell-root[data-spine="1"] .spine-next-cadence,
  .luxon-pill[data-spine-waiting] [data-cadence-echo] {
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 600;
    opacity: 0.78;
    letter-spacing: 0.02em;
    flex: 0 0 auto;
    pointer-events: none;
  }

  /* Tip Slip: one GPS. Yellow What's next button owns amber; waiting chip is the twin. */
  .luxon-shell-root[data-spine="1"]:has([data-spine-next]) .luxon-pill[data-spine-waiting],
  .luxon-shell-root[data-spine="1"]:has([data-spine-next]) [data-spine-waiting] {
    display: none !important;
  }

  /* Identity trail: never shrink the SOS segment first. */
  .luxon-context-location__segment[data-context-segment="sos"] {
    max-width: 18rem;
    flex-shrink: 0;
    font-weight: 600;
    color: var(--lux-info-fg, #9ecbff);
  }
  .luxon-context-location__segment[data-context-segment="stage"] {
    flex-shrink: 0;
    max-width: 10rem;
  }
  .luxon-context-location__segment[data-context-segment="panel"],
  .luxon-context-location__segment[data-context-segment="snapshot"] {
    max-width: 9rem;
    flex-shrink: 1;
  }

  /* Loop Monitor glance climb stays fully visible. */
  .sos-metrics-strip .luxon-pill[data-sos-climb="1"] {
    flex: 0 1 auto;
    max-width: 100%;
    white-space: normal;
    line-height: 1.35;
    font-weight: 700;
  }
  .sos-metrics-glance {
    flex-wrap: wrap;
    row-gap: 4px;
  }

  /* Opaque panes / rehosted drawers — text stays readable over the 3D canvas. */
  .luxon-shell-root[data-spine="1"] .spine-pane,
  .luxon-shell-root[data-spine="1"] .spine-rehosted {
    background: #12141a;
  }
  .luxon-drawer-flyout {
    background: #14161c !important;
  }
  .luxon-drawer-flyout button[id^="toggle_"] {
    white-space: normal;
    line-height: 1.25;
    text-align: left;
  }
  .luxon-shell-root[data-spine="1"] .spine-tab {
    flex-shrink: 0;
  }

  /* Order guidance before pane content; scroll it with the work beneath. */
  .luxon-shell-root[data-spine="1"] .spine-pane {
    display: flex;
    flex-direction: column;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane > [data-spine-rcd-chip-host],
  .luxon-shell-root[data-spine="1"] .spine-pane > [data-spine-rcd-host] {
    order: -50;
    flex-shrink: 0;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane > [data-spine-stage-readiness] {
    order: -40;
    position: static;
    flex-shrink: 0;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane > .spine-subnav {
    order: -30;
    flex-shrink: 0;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane > [data-spine-decide-register-host],
  .luxon-shell-root[data-spine="1"] .spine-pane > [data-spine-issue-outputs-host] {
    order: -20;
    flex-shrink: 0;
  }

  .spine-stage-readiness {
    flex-shrink: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
  }
  .spine-stage-readiness-msg {
    flex: 1 1 100%;
  }
  .spine-stage-readiness .luxon-pathway-btn {
    white-space: normal;
    line-height: 1.3;
  }

  .output-readiness-strip {
    position: sticky;
    top: 0;
    z-index: 2;
    flex-shrink: 0;
  }
  .output-readiness-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .output-readiness-title {
    font-weight: 700;
  }

  .bid-upload-next,
  .bid-upload-next-host {
    position: sticky;
    top: 0;
    z-index: 2;
    flex-shrink: 0;
  }
  .bid-upload-next-btn {
    white-space: normal;
    line-height: 1.3;
    font-weight: 700;
    max-width: 100%;
  }

  /* Laptop / mid PC: pin Recommended + waiting on a second chrome row.
     128px matches measured bid wrap (~126) until ResizeObserver measures. */
  @media (max-width: ${SOS_CHROME_WRAP_MAX_PX}px) {
    :root,
    body.has-spine,
    body.luxon-density-compact,
    .luxon-shell-root[data-spine="1"] {
      --luxon-spine-chrome-h: 128px;
    }
    .luxon-shell-root[data-spine="1"] .spine-chrome {
      --luxon-spine-chrome-h: 128px;
    }
    .luxon-shell-root[data-spine="1"] .spine-next-host {
      flex: 1 1 100%;
      order: 5;
      max-width: none;
    }
    .luxon-shell-root[data-spine="1"] .spine-posture {
      order: 6;
    }
    .luxon-shell-root[data-spine="1"] .luxon-pill[data-spine-waiting],
    .luxon-shell-root[data-spine="1"] [data-spine-waiting] {
      order: 7;
    }
  }
`;

/**
 * Measure live chrome height so wrapped Recommended/waiting rows never
 * bury stage readiness. Sets --luxon-spine-chrome-h on the shell root
 * AND body — `--luxon-float-top` is resolved on body (panels are siblings
 * of the shell, so a root-only token never reaches them).
 * @param {Document|null|undefined} doc
 */
export function syncSpineChromeHeight(doc) {
  if (!doc) return;
  const root = doc.querySelector?.('.luxon-shell-root[data-spine="1"]');
  const chrome = root?.querySelector?.(".spine-chrome");
  if (!root || !chrome) return;
  const raw = chrome.getBoundingClientRect?.().height || chrome.offsetHeight || 0;
  const h = Math.max(38, Math.ceil(Number(raw) || 38));
  const px = `${h}px`;
  root.style.setProperty("--luxon-spine-chrome-h", px);
  doc.body?.style?.setProperty("--luxon-spine-chrome-h", px);
}

/**
 * Measure the disclaimer banner into --luxon-shell-disclaimer-offset.
 * The 4.1rem / 1.8rem CSS tokens are fallbacks; a wrapped banner is taller
 * and used to clash with floating panels + stages.
 * @param {Document|null|undefined} doc
 */
export function syncDisclaimerOffset(doc) {
  if (!doc?.body) return;
  const body = doc.body;
  if (body.classList.contains("luxon-landing") || !body.classList.contains("has-disclaimer-banner")) {
    body.style.removeProperty("--luxon-shell-disclaimer-offset");
    return;
  }
  const banner = doc.getElementById("disclaimer_banner");
  if (!banner) {
    body.style.removeProperty("--luxon-shell-disclaimer-offset");
    return;
  }
  const display = doc.defaultView?.getComputedStyle?.(banner)?.display;
  if (display === "none") {
    body.style.removeProperty("--luxon-shell-disclaimer-offset");
    return;
  }
  // offsetHeight is CSS pixels. getBoundingClientRect includes page zoom, so a
  // 200% zoom would reserve twice the banner and push the ingest card away.
  const layoutHeight = Number(banner.offsetHeight) || 0;
  const rectHeight = Number(banner.getBoundingClientRect?.().height) || 0;
  // offsetHeight is already rounded (82.25px reads 82): when the rect agrees within a pixel, it is
  // the same box unzoomed, so its fraction counts — else the rail overlaps by the fraction.
  const raw = layoutHeight > 0
    ? (Math.abs(rectHeight - layoutHeight) < 1 ? Math.max(layoutHeight, rectHeight) : layoutHeight)
    : rectHeight;
  if (!(raw > 0)) return;
  body.style.setProperty("--luxon-shell-disclaimer-offset", `${Math.ceil(raw)}px`);
  syncTuesdayRailClearance(doc);
}

/**
 * Keep the command rail in the band reserved above `.spine-stages`.
 * That band is `float-top − --luxon-tuesday-rail-h`, and stages start at
 * `float-top`, so an inline top (banner bottom + 2px) overlaps the stage
 * column. z-index 6 stays under the disclaimer (8). A wrapped rail grows
 * the reserved height; it does not cover the banner.
 * @param {Document|null|undefined} doc
 */
export function syncTuesdayRailClearance(doc) {
  const rail = doc?.getElementById?.("luxon-tuesday-rail");
  if (!rail || rail.hidden) return;
  rail.style.removeProperty("top");
  rail.style.zIndex = "6";
  const content = Math.ceil(Number(rail.scrollHeight) || rail.getBoundingClientRect?.().height || 0);
  const next = `${Math.max(content, 40)}px`;
  if (doc.body?.style?.getPropertyValue("--luxon-tuesday-rail-h") !== next) {
    doc.body?.style?.setProperty("--luxon-tuesday-rail-h", next);
  }
}

/**
 * Keep chrome + disclaimer offsets accurate across wrap / resize / ack.
 * @param {Document|null|undefined} doc
 */
export function ensureSosChromeHeightObserver(doc) {
  if (!doc || doc.documentElement?.dataset?.sosChromeHObs === "1") return;
  doc.documentElement.dataset.sosChromeHObs = "1";
  const sync = () => {
    syncSpineChromeHeight(doc);
    syncDisclaimerOffset(doc);
    syncTuesdayRailClearance(doc);
  };
  const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(sync);
  // The shell mounts the chrome (and the banner) after density styles — on a
  // cold phone boot well past 250 ms, which left float-top on its 128px
  // fallback under a 185px chrome: disclaimer and rail on the stage tabs
  // (layout-collision 390×844). Keep looking until both are watched.
  const attach = (n = 0) => {
    sync();
    const chrome = doc.querySelector('.luxon-shell-root[data-spine="1"] .spine-chrome');
    const banner = doc.getElementById("disclaimer_banner");
    for (const el of [chrome, banner]) {
      if (el && ro && el.dataset.sosChromeHObs !== "1") {
        el.dataset.sosChromeHObs = "1";
        ro.observe(el);
      }
    }
    if ((!chrome || !banner) && n < 40) doc.defaultView?.setTimeout(() => attach(n + 1), 250);
  };
  attach();
}

/**
 * Inject stage + SOS path visibility styles once.
 * @param {Document|null|undefined} doc
 */
export function ensureSosPathVisibilityStyles(doc) {
  if (!doc) return;
  if (!doc.getElementById(SOS_VISIBILITY_STYLE_ID)) {
    const style = doc.createElement("style");
    style.id = SOS_VISIBILITY_STYLE_ID;
    style.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(style);
  }
  ensureSosChromeHeightObserver(doc);
}

/**
 * Waiting-chip inline style that prefers wrap over ellipsis (SOS path).
 * @returns {string}
 */
export function waitingChipVisibilityInlineStyle({
  display = "inline-flex",
} = {}) {
  return [
    `display:${display}`,
    "align-items:center",
    "margin-left:6px",
    "padding:2px 8px",
    "border-radius:8px",
    "border:1px solid var(--lux-check-border, #5a4524)",
    "color:var(--lux-check-fg, #f6c177)",
    "font-size:var(--lux-fs-xs, 0.8rem)",
    "font-weight:600",
    "white-space:normal",
    "line-height:1.35",
    "max-width:min(36rem, 100%)",
    "overflow:visible",
  ].join(";");
}
