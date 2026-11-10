/**
 * Harness typography — one type scale on climb strips + inner faces.
 *
 * Uses the existing `--lux-fs-*` tokens (`ui/tokens.js`) so A−/A+ magnifier
 * scales climb strips, machine presence, ingest honesty, day-one, scene
 * glance, OE ledger, and SharePoint picker captions together. Not a rebrand.
 * Not a new dashboard. Platform Command board stays deferred (file at the
 * 900-line max).
 */

export const HARNESS_TYPOGRAPHY_STYLE_ID = "luxon-harness-typography";

export const HARNESS_TYPOGRAPHY_FACE =
  "Harness type rides --lux-fs-xs · sm · md · lg. Climb strip, machine presence, ingest honesty, day-one, scene glance, and SharePoint faces share the magnifier. Not a rebrand.";

/**
 * @param {Document} [doc]
 */
export function ensureHarnessTypography(doc = typeof document !== "undefined" ? document : null) {
  if (!doc || doc.getElementById(HARNESS_TYPOGRAPHY_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = HARNESS_TYPOGRAPHY_STYLE_ID;
  style.textContent = `
    /* Climb presence — one line on every strip panel (HARNESS_SURFACE_MAP). */
    .climb-strip {
      font-size: var(--lux-fs-xs, 0.8rem);
      line-height: 1.4;
      letter-spacing: 0.01em;
      color: var(--lux-text-faint, #8a9099);
      margin: 4px 0;
      min-height: 0;
    }

    /* Pattern map strip (Versions / Loop Monitor handoff — not a twin GPS). */
    .pattern-climb-strip {
      font-size: var(--lux-fs-sm, 0.875rem);
      line-height: 1.4;
      letter-spacing: 0.005em;
    }
    .pattern-climb-blurb {
      font-size: var(--lux-fs-sm, 0.875rem);
      color: var(--lux-text-muted, #9aa0a6);
      line-height: 1.4;
    }
    .pattern-climb-here {
      font-size: var(--lux-fs-sm, 0.875rem);
      letter-spacing: 0.01em;
    }

    /* Machine presence — GET /v1/climb/health on Platform Command. */
    .machine-presence {
      font-size: var(--lux-fs-xs, 0.8rem);
      line-height: 1.4;
      letter-spacing: 0.01em;
      color: var(--lux-text-muted, #9aa1ad);
      margin: 2px 0 6px;
      min-height: 0;
    }

    /* Feed honesty + day-one corridor (type only; layout stays local). */
    .ingest-honesty-strip {
      font-size: var(--lux-fs-md, 1rem);
      line-height: 1.4;
    }
    .ingest-honesty-strip__label,
    .ingest-honesty-strip__oc,
    .ingest-honesty-strip__gate {
      font-size: var(--lux-fs-xs, 0.8rem);
    }
    .ingest-honesty-strip__contract {
      font-size: var(--lux-fs-sm, 0.875rem);
    }
    .ingest-honesty-strip__headline {
      font-size: var(--lux-fs-sm, 0.875rem);
    }
    .ingest-honesty-strip__detail {
      font-size: var(--lux-fs-xs, 0.8rem);
    }
    #day_one_journey_strip {
      font-size: var(--lux-fs-md, 1rem);
      line-height: 1.4;
    }
    .day-one-journey__label,
    .day-one-journey__ask {
      font-size: var(--lux-fs-xs, 0.8rem);
    }
    .day-one-journey__step {
      font-size: var(--lux-fs-sm, 0.875rem);
    }

    /* Scene HUD glance — same Decision Space seed; Accept stays off. */
    #scene_proposal_glance,
    .scene-proposal-glance {
      font-size: var(--lux-fs-sm, 0.875rem);
      line-height: 1.4;
    }
    #scene_proposal_glance [data-scene-proposal-kicker],
    .scene-proposal-glance [data-scene-proposal-kicker] {
      font-size: var(--lux-fs-xs, 0.8rem);
    }

    /* OE climb ledger — harness answers · you hold the gate. */
    [data-oe-ledger] summary,
    .oe-ledger-row {
      font-size: var(--lux-fs-md, 1rem);
    }
    .oe-ledger-head,
    .oe-ledger-note {
      font-size: var(--lux-fs-sm, 0.875rem);
    }
  `;
  doc.head.appendChild(style);
}
