/**
 * Platform Command bottom-strip density — Gate + Tier stay readable.
 *
 * The decision strip is a 40px row that also carries DFMA badges and up to
 * five audit ISO rows. On laptop widths that piles into the PC dock band
 * (field photo). This module sets `data-strip-density` on the strip region
 * and injects CSS that priority-hides secondary chips — no new surface, no
 * twin dashboard, hedges stay honest.
 */

export const PLATFORM_STRIP_DENSITY_STYLE_ID = "luxon-platform-strip-density";

export const PLATFORM_STRIP_DENSITY_FACE =
  "Bottom strip densifies: Gate · Tier always; Step/Fab/Proc and extra ticker rows defer under 1280px. Not a twin dashboard.";

/**
 * @param {Document} [doc]
 */
export function ensurePlatformStripDensityStyles(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.head || doc.getElementById(PLATFORM_STRIP_DENSITY_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = PLATFORM_STRIP_DENSITY_STYLE_ID;
  style.textContent = `
    /* Compact: keep Gate + Tier; hide lane pills that wrap into the dock. */
    [data-shell-region="strip"][data-strip-density="compact"] [data-dfma-badge="step"],
    [data-shell-region="strip"][data-strip-density="compact"] [data-dfma-badge="fab"],
    [data-shell-region="strip"][data-strip-density="compact"] [data-dfma-badge="proc"],
    [data-shell-region="strip"][data-strip-density="compact"] [data-dfma-badge="human"] {
      display: none !important;
    }
    /* Show at most one ticker row; drop full ISO timestamps (kind stays). */
    [data-shell-region="strip"][data-strip-density="compact"] .decision-strip-row:nth-child(n+2) {
      display: none !important;
    }
    [data-shell-region="strip"][data-strip-density="compact"] .decision-strip-ts {
      display: none !important;
    }
    [data-shell-region="strip"][data-strip-density="compact"] .decision-strip-actor {
      max-width: 7rem;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    [data-shell-region="strip"][data-strip-density="compact"] .decision-strip-key {
      display: none !important;
    }
    [data-shell-region="strip"][data-strip-density="compact"] .decision-strip-label {
      display: none !important;
    }
    /* Tight: hide the whole ticker list; Gate · Tier · Deliverable pill remain. */
    [data-shell-region="strip"][data-strip-density="tight"] [data-dfma-badge="step"],
    [data-shell-region="strip"][data-strip-density="tight"] [data-dfma-badge="fab"],
    [data-shell-region="strip"][data-strip-density="tight"] [data-dfma-badge="proc"],
    [data-shell-region="strip"][data-strip-density="tight"] [data-dfma-badge="human"] {
      display: none !important;
    }
    [data-shell-region="strip"][data-strip-density="tight"] .decision-strip-list,
    [data-shell-region="strip"][data-strip-density="tight"] .decision-strip-key,
    [data-shell-region="strip"][data-strip-density="tight"] .decision-strip-label {
      display: none !important;
    }
  `;
  doc.head.appendChild(style);
}

/**
 * @param {number} [width]
 * @returns {"full"|"compact"|"tight"}
 */
export function stripDensityForWidth(width = typeof window !== "undefined" ? window.innerWidth : 1400) {
  const w = Number(width) || 1400;
  if (w < 960) return "tight";
  if (w < 1280) return "compact";
  return "full";
}

/**
 * Arm density on a strip host. Returns dispose.
 * @param {HTMLElement|null} stripEl
 * @param {{ document?: Document, matchMedia?: typeof matchMedia }} [opts]
 */
export function mountPlatformStripDensity(stripEl, opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!stripEl || !doc) return () => {};
  ensurePlatformStripDensityStyles(doc);

  const apply = () => {
    const density = stripDensityForWidth(
      typeof window !== "undefined" ? window.innerWidth : 1400,
    );
    stripEl.dataset.stripDensity = density;
  };
  apply();

  const mm =
    typeof opts.matchMedia === "function"
      ? opts.matchMedia
      : typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia.bind(window)
        : null;
  const mqs = mm
    ? [mm("(max-width: 1279px)"), mm("(max-width: 959px)")]
    : [];
  for (const mq of mqs) {
    try {
      mq.addEventListener("change", apply);
    } catch {
      try {
        mq.addListener(apply);
      } catch {
        /* ignore */
      }
    }
  }
  return () => {
    for (const mq of mqs) {
      try {
        mq.removeEventListener("change", apply);
      } catch {
        try {
          mq.removeListener(apply);
        } catch {
          /* ignore */
        }
      }
    }
  };
}

export default {
  PLATFORM_STRIP_DENSITY_FACE,
  ensurePlatformStripDensityStyles,
  stripDensityForWidth,
  mountPlatformStripDensity,
};
