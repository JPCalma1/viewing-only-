/**
 * Public landing — industrial typography layer.
 *
 * Loaded after public_landing_styles.js (frozen near the file budget) and
 * overrides type only: hierarchy, tracking, measure, numerals. No layout,
 * no new sections. Cues: title-block / spec-sheet — IBM Plex Sans + Serif,
 * mono for indices, letterspaced small-cap labels, roman motto (not italic
 * magazine), lining tabular figures.
 */

const STYLE_ID = "luxon-public-landing-typography";

/**
 * @param {Document} doc
 * @param {{ rootId: string }} ids
 */
export function ensurePublicLandingTypography(doc, ids) {
  const ROOT = ids.rootId;
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    /* ---- Sheet system: Plex + lining tabular nums (title-block). ---- */
    #${ROOT} {
      --mdcc-mono: "IBM Plex Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
      font-variant-numeric: lining-nums tabular-nums;
      font-feature-settings: "kern" 1, "liga" 1, "tnum" 1, "lnum" 1;
      letter-spacing: 0.01em;
    }
    #${ROOT} .pl-steps li::before,
    #${ROOT} .pl-meta__value,
    #${ROOT} .pl-cap-list span,
    #${ROOT} .pl-maturity {
      font-variant-numeric: lining-nums tabular-nums;
    }

    /* ---- Hero: serif title, sans labels, no literary italic. ---- */
    #${ROOT} .pl-brand {
      hyphens: none; word-break: normal; overflow-wrap: normal;
      letter-spacing: -0.028em;
      line-height: 1.12;
      font-weight: 600;
      font-feature-settings: "kern" 1, "liga" 1;
    }
    #${ROOT} .pl-product {
      font-size: max(18px, 1.125rem);
      font-weight: 400;
      letter-spacing: 0;
      text-transform: none;
      color: var(--mdcc-gold-soft);
      line-height: 1.45;
    }
    #${ROOT} .pl-support {
      font-family: var(--mdcc-sans);
      font-size: max(18px, 1.125rem);
      line-height: 1.62;
      letter-spacing: 0.008em;
      color: rgba(240, 244, 249, 0.88);
    }
    #${ROOT} .pl-maturity {
      font-family: var(--mdcc-mono);
      letter-spacing: 0.14em;
      font-weight: 500;
      font-size: max(16px, 1rem);
      text-transform: uppercase;
    }
    #${ROOT} .pl-legal-line {
      font-weight: 400;
      letter-spacing: 0.02em;
      color: rgba(244, 246, 249, 0.68);
    }
    #${ROOT} .pl-hero-notice {
      font-weight: 400;
      letter-spacing: 0.01em;
      color: rgba(236, 241, 248, 0.8);
      line-height: 1.55;
    }
    #${ROOT} .pl-cta-primary {
      letter-spacing: 0.1em;
      font-size: max(16px, 1rem);
      font-weight: 600;
      text-transform: uppercase;
    }
    #${ROOT} .pl-cta-secondary {
      font-weight: 500;
      letter-spacing: 0.04em;
    }

    /* ---- Section type scale. .pl-section p is 1,1,1 and used to
       stomp eyebrow / lead / motto (1,1,0). Beat it with p + class. ---- */
    #${ROOT} .pl-section h2 {
      font-size: clamp(1.75rem, 3.2vw, 2.125rem);
      letter-spacing: -0.02em;
      line-height: 1.22;
      font-weight: 600;
      hyphens: none;
    }
    #${ROOT} .pl-section h2::after {
      width: 2.5rem;
      height: 1px;
      background: var(--mdcc-gold);
      margin: 0.9rem 0 1.25rem;
    }
    #${ROOT} .pl-section p {
      font-size: max(18px, 1.125rem);
      line-height: 1.7;
      max-width: 38rem;
      letter-spacing: 0.006em;
    }
    #${ROOT} .pl-section p.pl-eyebrow {
      font-family: var(--mdcc-mono);
      font-size: max(16px, 1rem);
      letter-spacing: 0.18em;
      font-weight: 500;
      margin-bottom: 0.75rem;
      color: var(--mdcc-gold);
    }
    #${ROOT} .pl-lead {
      font-family: var(--mdcc-serif);
      font-size: 1.25rem !important;
      line-height: 1.65 !important;
      font-weight: 400;
      letter-spacing: 0.005em;
      color: var(--mdcc-navy) !important;
      max-width: 36rem;
    }
    #${ROOT} .pl-section p.pl-lead {
      font-family: var(--mdcc-serif);
      font-size: 1.25rem !important;
      line-height: 1.65 !important;
      font-weight: 400;
      letter-spacing: 0.005em;
      color: var(--mdcc-navy) !important;
      max-width: 36rem;
    }
    #${ROOT} .pl-motto {
      font-style: normal;
      font-weight: 600;
      font-size: clamp(1.12rem, 2.2vw, 1.28rem);
      line-height: 1.35;
      letter-spacing: -0.012em;
    }
    #${ROOT} .pl-section p.pl-motto {
      font-family: var(--mdcc-serif);
      font-style: normal;
      font-weight: 600;
      font-size: clamp(1.12rem, 2.2vw, 1.28rem);
      line-height: 1.35;
      letter-spacing: -0.012em;
      color: var(--mdcc-navy);
      margin: 1.45rem 0 0.55rem;
      max-width: 36rem;
    }

    /* ---- Labels, chips, cards: flat, rule-led, letterspaced. ---- */
    #${ROOT} .pl-topics li {
      font-size: max(16px, 1rem);
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      padding: 0.55rem 0.8rem;
      color: var(--mdcc-navy);
    }
    #${ROOT} .pl-steps li {
      box-shadow: none;
      font-weight: 600;
      font-size: max(16px, 1rem);
      letter-spacing: 0.02em;
      line-height: 1.4;
      hyphens: none;
    }
    #${ROOT} .pl-steps li::before {
      font-family: var(--mdcc-mono);
      font-size: max(16px, 1rem);
      font-weight: 500;
      letter-spacing: 0.14em;
    }
    #${ROOT} .pl-cap-list {
      box-shadow: none;
    }
    #${ROOT} .pl-cap-list strong {
      font-family: var(--mdcc-serif);
      font-size: max(18px, 1.125rem);
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    #${ROOT} .pl-cap-list span {
      font-size: max(16px, 1rem);
      line-height: 1.62;
      letter-spacing: 0.006em;
    }
    #${ROOT} .pl-meta__label {
      font-family: var(--mdcc-mono);
      letter-spacing: 0.16em !important;
      font-weight: 500;
      font-size: max(16px, 1rem) !important;
    }
    #${ROOT} .pl-meta__value {
      font-family: var(--mdcc-mono);
      font-weight: 500;
      letter-spacing: 0.01em;
    }
    #${ROOT} .pl-powered {
      font-family: var(--mdcc-mono);
      letter-spacing: 0.14em;
      font-weight: 500;
      font-size: max(16px, 1rem) !important;
    }
    #${ROOT} .pl-bic-sample { box-shadow: none; }
    #${ROOT} .pl-bic-sample__title {
      letter-spacing: -0.015em;
      font-weight: 600;
    }
    #${ROOT} .pl-bic-sample__caption { font-weight: 400; }
    #${ROOT} .pl-links a {
      font-weight: 500;
      letter-spacing: 0.02em;
    }

    /* ---- Public forms (interest + vendor drop): title-block labels. ---- */
    #${ROOT} .pl-vendor-drop-form label,
    #${ROOT} .pl-interest-form label {
      font-family: var(--mdcc-mono);
      font-size: max(16px, 1rem);
      font-weight: 500;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--mdcc-muted);
      gap: 0.35rem;
    }
    #${ROOT} .pl-vendor-drop-form input,
    #${ROOT} .pl-vendor-drop-form textarea,
    #${ROOT} .pl-interest-form input,
    #${ROOT} .pl-interest-form select,
    #${ROOT} .pl-interest-form textarea {
      font-family: var(--mdcc-sans);
      font-size: max(16px, 1rem);
      letter-spacing: 0.005em;
      text-transform: none;
      padding: 0.7rem 0.75rem;
    }
    #${ROOT} .pl-vendor-drop-form button,
    #${ROOT} .pl-interest-form button {
      letter-spacing: 0.1em;
      font-weight: 600;
      font-size: max(16px, 1rem);
      text-transform: uppercase;
    }
    #${ROOT} .pl-interest-form [data-role="public-platform-interest-msg"] {
      text-transform: none;
      letter-spacing: 0.002em;
      font-size: max(16px, 1rem);
    }

    /* ---- Footer: registry-style small caps + mono index. ---- */
    #${ROOT} .pl-footer {
      font-size: max(16px, 1rem);
      letter-spacing: 0.02em;
    }
    #${ROOT} .pl-footer-sites {
      letter-spacing: 0.03em;
    }
    #${ROOT} .pl-fn h2 {
      font-family: var(--mdcc-serif);
      font-weight: 600;
      letter-spacing: -0.01em;
    }

    /* ---- Invited beta: who list + join face stay title-block readable. ---- */
    #${ROOT} [data-role="public-beta-invite"] .pl-who strong {
      font-family: var(--mdcc-serif);
      font-size: max(18px, 1.125rem);
      font-weight: 600;
      letter-spacing: -0.01em;
      line-height: 1.3;
    }
    #${ROOT} [data-role="public-beta-invite"] .pl-who span {
      font-family: var(--mdcc-sans);
      font-size: max(16px, 1rem);
      line-height: 1.55;
      letter-spacing: 0.006em;
      color: var(--mdcc-muted);
    }
    #${ROOT} [data-role="public-beta-join-lead"] {
      font-family: var(--mdcc-serif);
      font-size: max(18px, 1.125rem);
      line-height: 1.55;
      letter-spacing: 0.005em;
      max-width: 36rem;
      color: var(--mdcc-navy);
    }

    #${ROOT} #aep-questions { margin-top: 2rem; }
    #${ROOT} #aep-questions details { border-bottom: 1px solid var(--mdcc-line); }
    #${ROOT} #aep-questions summary { cursor: pointer; padding: 1rem 0; font-size: max(18px, 1.125rem); line-height: 1.5; }
    #${ROOT} #aep-questions summary:focus-visible { outline: 2px solid var(--mdcc-gold); outline-offset: 3px; }
    @media (max-width: 719px) {
      #${ROOT} .pl-brand { letter-spacing: -0.02em; }
      #${ROOT} .pl-section h2 { font-size: clamp(1.625rem, 5.6vw, 1.875rem); }
      #${ROOT} .pl-lead,
      #${ROOT} .pl-section p.pl-lead { font-size: 1.25rem !important; line-height: 1.6 !important; }
      #${ROOT} .pl-section p { font-size: max(18px, 1.125rem); line-height: 1.65; }
      #${ROOT} .pl-topics li { font-size: max(16px, 1rem); letter-spacing: 0.08em; }
      #${ROOT} [data-role="public-beta-invite"] .pl-who span { font-size: max(16px, 1rem); }
      #${ROOT} [data-role="public-beta-join-lead"] { font-size: max(16px, 1rem); }
    }
  `;
  doc.head.appendChild(style);
}
