/** Public landing styles — kept separate for file-budget. */

const STYLE_ID = "luxon-public-landing-styles";

/**
 * Inject opaque public-face CSS (idempotent).
 * @param {Document} doc
 * @param {{ bodyClass: string, rootId: string }} ids
 */
export function ensurePublicLandingStyles(doc, ids) {
  const PUBLIC_LANDING_BODY_CLASS = ids.bodyClass;
  const PUBLIC_LANDING_ID = ids.rootId;
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const preconnect = doc.createElement("link");
  preconnect.rel = "preconnect";
  preconnect.href = "https://fonts.googleapis.com";
  doc.head.appendChild(preconnect);
  const preconnect2 = doc.createElement("link");
  preconnect2.rel = "preconnect";
  preconnect2.href = "https://fonts.gstatic.com";
  preconnect2.crossOrigin = "anonymous";
  doc.head.appendChild(preconnect2);
  const font = doc.createElement("link");
  font.rel = "stylesheet";
  font.href =
    "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=IBM+Plex+Serif:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap";
  doc.head.appendChild(font);

  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    body.${PUBLIC_LANDING_BODY_CLASS} {
      --mdcc-navy: #0b1f3a;
      --mdcc-navy-deep: #071526;
      --mdcc-ink: #121c28;
      --mdcc-muted: #3d4a5c;
      --mdcc-paper: #eef1f5;
      --mdcc-paper-card: #ffffff;
      --mdcc-gold: #b8952c;
      --mdcc-gold-soft: #d4b45a;
      --mdcc-line: rgba(11, 31, 58, 0.10);
      --mdcc-blue: #1a4a94;
      --mdcc-measure: 42rem;
      --mdcc-sans: "IBM Plex Sans", "Segoe UI", system-ui, sans-serif;
      --mdcc-serif: "IBM Plex Serif", Georgia, "Times New Roman", serif;
      font-family: var(--mdcc-sans);
      font-size: 17px;
      line-height: 1.6;
      letter-spacing: 0.005em;
      background: var(--mdcc-navy-deep) !important;
      overflow: hidden;
    }
    body.${PUBLIC_LANDING_BODY_CLASS} #xeokit_canvas,
    body.${PUBLIC_LANDING_BODY_CLASS} .spine-stages,
    body.${PUBLIC_LANDING_BODY_CLASS} .spine-copilot,
    body.${PUBLIC_LANDING_BODY_CLASS} .spine-shell,
    body.${PUBLIC_LANDING_BODY_CLASS} .spine-root,
    body.${PUBLIC_LANDING_BODY_CLASS} [data-shell-region],
    body.${PUBLIC_LANDING_BODY_CLASS} #luxon-first-visit-card,
    body.${PUBLIC_LANDING_BODY_CLASS} #landing_caption,
    body.${PUBLIC_LANDING_BODY_CLASS} #disclaimer_banner,
    body.${PUBLIC_LANDING_BODY_CLASS} #auth_indicator,
    body.${PUBLIC_LANDING_BODY_CLASS} #status,
    body.${PUBLIC_LANDING_BODY_CLASS} #pick,
    body.${PUBLIC_LANDING_BODY_CLASS} #side_panel,
    body.${PUBLIC_LANDING_BODY_CLASS} #luxon-runtime-toolbar,
    body.${PUBLIC_LANDING_BODY_CLASS} #scene_context_bar,
    body.${PUBLIC_LANDING_BODY_CLASS} .id-header,
    body.${PUBLIC_LANDING_BODY_CLASS} [class*="identity"],
    body.${PUBLIC_LANDING_BODY_CLASS} .viewer-shell {
      display: none !important;
      visibility: hidden !important;
    }
    #${PUBLIC_LANDING_ID} {
      position: fixed;
      inset: 0;
      z-index: 10000;
      overflow-x: clip;
      overflow-y: auto;
      color: var(--mdcc-ink);
      background: var(--mdcc-navy-deep);
      pointer-events: auto;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      text-rendering: optimizeLegibility;
      font-kerning: normal;
      font-feature-settings: "kern" 1, "liga" 1;
      scroll-behavior: smooth;
      overscroll-behavior-y: contain;
      -webkit-text-size-adjust: 100%;
      text-size-adjust: 100%;
      -webkit-tap-highlight-color: rgba(184, 149, 44, 0.18);
    }
    #${PUBLIC_LANDING_ID} *,
    #${PUBLIC_LANDING_ID} *::before,
    #${PUBLIC_LANDING_ID} *::after {
      box-sizing: border-box;
    }
    #${PUBLIC_LANDING_ID} img,
    #${PUBLIC_LANDING_ID} svg {
      max-width: 100%;
      height: auto;
    }
    #${PUBLIC_LANDING_ID} .pl-hero {
      position: relative;
      min-height: 100vh;
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      padding: clamp(2rem, 5vw, 4.5rem);
      padding-bottom: clamp(2.75rem, 8vh, 5rem);
      color: #f4f6f9;
      isolation: isolate;
      overflow: hidden;
    }
    #${PUBLIC_LANDING_ID} .pl-hero__media {
      position: absolute;
      inset: 0;
      z-index: 0;
      background: var(--mdcc-navy) center/cover no-repeat;
      overflow: hidden;
      contain: paint;
    }
    #${PUBLIC_LANDING_ID} .pl-hero__media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: 68% center;
      display: block;
      transform: scale(1.04);
      transform-origin: 68% center;
      will-change: transform;
      animation: pl-hero-drift 28s ease-in-out infinite alternate;
    }
    @keyframes pl-hero-drift {
      from { transform: scale(1.04) translate3d(0, 0, 0); }
      to { transform: scale(1.08) translate3d(-1.2%, -0.6%, 0); }
    }
    #${PUBLIC_LANDING_ID} .pl-hero__scrim {
      position: absolute;
      inset: 0;
      z-index: 1;
      background:
        linear-gradient(108deg, rgba(7, 21, 38, 0.98) 0%, rgba(7, 21, 38, 0.94) 34%, rgba(7, 21, 38, 0.78) 58%, rgba(7, 21, 38, 0.48) 100%),
        linear-gradient(180deg, rgba(7, 21, 38, 0.45) 0%, rgba(7, 21, 38, 0.12) 42%, rgba(7, 21, 38, 0.9) 100%);
    }
    #${PUBLIC_LANDING_ID} .pl-hero__content {
      position: relative;
      z-index: 2;
      max-width: 36rem;
      padding-left: 1.15rem;
      border-left: 2px solid var(--mdcc-gold);
    }
    #${PUBLIC_LANDING_ID} .pl-lockup {
      margin: 0 0 1.5rem;
    }
    #${PUBLIC_LANDING_ID} .pl-lockup__row {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    #${PUBLIC_LANDING_ID} .pl-mark {
      width: 58px;
      height: 58px;
      flex: 0 0 auto;
      display: block;
      shape-rendering: geometricPrecision;
      filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.28));
    }
    #${PUBLIC_LANDING_ID} .pl-lockup__text { min-width: 0; }
    #${PUBLIC_LANDING_ID} .pl-logo {
      display: block;
      height: 52px;
      width: auto;
      max-width: min(300px, 64vw);
      object-fit: contain;
      object-position: left center;
      filter: brightness(0) invert(1);
    }
    #${PUBLIC_LANDING_ID} .pl-logo-fallback {
      font-family: var(--mdcc-serif);
      font-size: 2.1rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #fff;
    }
    #${PUBLIC_LANDING_ID} .pl-maturity {
      margin: 0.45rem 0 0;
      font-size: max(16px, 1rem);
      font-weight: 700;
      letter-spacing: 0.12em;
      color: var(--mdcc-gold-soft);
      line-height: 1.4;
    }
    #${PUBLIC_LANDING_ID} .pl-legal-line {
      margin: 0.7rem 0 0;
      font-size: max(16px, 1rem);
      color: rgba(244, 246, 249, 0.72);
      letter-spacing: 0.01em;
      font-weight: 500;
      line-height: 1.45;
    }
    #${PUBLIC_LANDING_ID} .pl-hero__rule {
      width: 3.5rem;
      height: 1px;
      background: linear-gradient(90deg, var(--mdcc-gold), transparent);
      margin: 0 0 1.35rem;
    }
    #${PUBLIC_LANDING_ID} .pl-brand {
      font-family: var(--mdcc-serif);
      font-weight: 700;
      font-size: clamp(2.05rem, 5.4vw, 3.15rem);
      line-height: 1.2;
      letter-spacing: -0.01em;
      margin: 0 0 1.15rem;
      color: #fff;
      max-width: 15ch;
      text-wrap: balance;
    }
    #${PUBLIC_LANDING_ID} .pl-product {
      font-size: max(16px, 1.0625rem);
      font-weight: 600;
      margin: 0 0 0.75rem;
      max-width: 34rem;
      color: rgba(248, 250, 252, 0.96);
      letter-spacing: 0.005em;
      line-height: 1.5;
    }
    #${PUBLIC_LANDING_ID} .pl-support {
      font-size: max(16px, 1.0625rem);
      line-height: 1.7;
      color: rgba(236, 241, 248, 0.9);
      margin: 0 0 2rem;
      max-width: 34rem;
      font-weight: 400;
    }
    #${PUBLIC_LANDING_ID} .pl-ctas {
      display: flex;
      flex-wrap: wrap;
      gap: 0.85rem 1.25rem;
      align-items: center;
    }
    #${PUBLIC_LANDING_ID} .pl-cta-primary {
      appearance: none; text-decoration: none;
      border: 1px solid var(--mdcc-gold);
      background: var(--mdcc-gold);
      color: var(--mdcc-navy-deep);
      font: inherit;
      font-weight: 700;
      font-size: max(16px, 1rem);
      letter-spacing: 0.03em;
      text-transform: uppercase;
      padding: 0.95rem 1.45rem;
      border-radius: 1px;
      cursor: pointer;
      transition: background 160ms ease, box-shadow 160ms ease, transform 160ms ease;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22);
    }
    #${PUBLIC_LANDING_ID} .pl-cta-primary:hover {
      background: var(--mdcc-gold-soft);
      transform: translateY(-1px);
      box-shadow: 0 14px 32px rgba(0, 0, 0, 0.28);
    }
    #${PUBLIC_LANDING_ID} .pl-cta-primary:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 3px;
    }
    #${PUBLIC_LANDING_ID} .pl-cta-secondary {
      color: rgba(255,255,255,0.94); background: transparent; border: 0; cursor: pointer;
      font-weight: 600;
      font-size: max(16px, 1rem);
      text-decoration: none;
      padding: 0.4rem 0;
      border-bottom: 1px solid rgba(255,255,255,0.28);
      letter-spacing: 0.01em;
    }
    #${PUBLIC_LANDING_ID} .pl-cta-secondary:hover {
      border-bottom-color: var(--mdcc-gold-soft);
      color: var(--mdcc-gold-soft);
    }
    #${PUBLIC_LANDING_ID} .pl-body {
      background:
        linear-gradient(180deg, #e8ecf1 0%, var(--mdcc-paper) 10%, var(--mdcc-paper) 100%);
      color: var(--mdcc-ink);
      padding: 0.25rem 0 0;
    }
    #${PUBLIC_LANDING_ID} .pl-section {
      padding: clamp(2.75rem, 6vw, 4rem) clamp(1.25rem, 5vw, 4rem);
      max-width: var(--mdcc-measure);
      margin: 0 auto;
    }
    #${PUBLIC_LANDING_ID} .pl-section + .pl-section {
      border-top: 1px solid var(--mdcc-line);
    }
    #${PUBLIC_LANDING_ID} .pl-section h2 {
      font-family: var(--mdcc-serif);
      font-size: clamp(1.45rem, 3.4vw, 1.7rem);
      margin: 0 0 0.35rem;
      font-weight: 700;
      color: var(--mdcc-navy);
      letter-spacing: -0.005em;
      line-height: 1.3;
      text-wrap: balance;
    }
    #${PUBLIC_LANDING_ID} .pl-section h2::after {
      content: "";
      display: block;
      width: 2.25rem;
      height: 2px;
      background: var(--mdcc-gold);
      margin: 0.8rem 0 1.25rem;
    }
    #${PUBLIC_LANDING_ID} .pl-section p {
      margin: 0 0 1rem;
      color: var(--mdcc-muted);
      line-height: 1.75;
      font-size: max(16px, 1.0625rem);
      max-width: 40rem;
      font-weight: 400;
    }
    #${PUBLIC_LANDING_ID} .pl-lead {
      color: var(--mdcc-ink) !important;
      font-size: max(16px, 1.125rem) !important;
      line-height: 1.7 !important;
      font-weight: 500;
      max-width: 40rem;
    }
    #${PUBLIC_LANDING_ID} .pl-topics {
      display: flex;
      flex-wrap: wrap;
      gap: 0.55rem;
      margin: 1.35rem 0 0;
      padding: 0;
      list-style: none;
    }
    #${PUBLIC_LANDING_ID} .pl-topics li {
      font-size: max(16px, 1rem);
      font-weight: 600;
      letter-spacing: 0.03em;
      text-transform: none;
      color: var(--mdcc-navy);
      background: var(--mdcc-paper-card);
      border: 1px solid var(--mdcc-line);
      border-left: 2px solid var(--mdcc-gold);
      padding: 0.55rem 0.8rem;
      line-height: 1.35;
    }
    #${PUBLIC_LANDING_ID} .pl-links {
      display: flex;
      flex-wrap: wrap;
      gap: 0.55rem 0.35rem;
      margin: 1.15rem 0 0;
      padding: 0;
      list-style: none;
    }
    #${PUBLIC_LANDING_ID} .pl-links a {
      color: var(--mdcc-blue);
      text-decoration: none;
      font-size: max(16px, 1rem);
      font-weight: 600;
      letter-spacing: 0.005em;
      padding: 0.5rem 0.9rem;
      border: 1px solid var(--mdcc-line);
      background: var(--mdcc-paper-card);
      border-radius: 1px;
    }
    #${PUBLIC_LANDING_ID} .pl-links a:hover {
      border-color: rgba(26, 74, 148, 0.35);
      color: var(--mdcc-navy);
    }
    #${PUBLIC_LANDING_ID} .pl-social {
      display: flex;
      flex-wrap: wrap;
      gap: 0.55rem 1.1rem;
      margin: 1.35rem 0 0;
      padding: 1.1rem 0 0;
      list-style: none;
      border-top: 1px solid var(--mdcc-line);
    }
    #${PUBLIC_LANDING_ID} .pl-social a {
      color: var(--mdcc-navy);
      text-decoration: none;
      font-size: max(16px, 1rem);
      font-weight: 700;
      letter-spacing: 0.02em;
      text-transform: none;
      border-bottom: 1px solid transparent;
      padding: 0.2rem 0;
    }
    #${PUBLIC_LANDING_ID} .pl-social a:hover {
      color: var(--mdcc-blue);
      border-bottom-color: var(--mdcc-gold);
    }
    #${PUBLIC_LANDING_ID} .pl-social--footer {
      margin: 1rem 0 0;
      padding: 0;
      border: none;
    }
    #${PUBLIC_LANDING_ID} .pl-social--footer a {
      color: rgba(244, 246, 249, 0.82);
      font-size: max(16px, 1rem);
      letter-spacing: 0.02em;
    }
    #${PUBLIC_LANDING_ID} .pl-social--footer a:hover {
      color: var(--mdcc-gold-soft);
      border-bottom-color: var(--mdcc-gold-soft);
    }
    #${PUBLIC_LANDING_ID} .pl-eyebrow {
      font-size: max(16px, 1rem);
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--mdcc-gold);
      margin: 0 0 0.6rem;
      line-height: 1.4;
    }
    #${PUBLIC_LANDING_ID} .pl-motto {
      font-family: var(--mdcc-serif);
      font-size: clamp(1.2rem, 2.6vw, 1.35rem);
      color: var(--mdcc-navy);
      margin: 0 0 1rem;
      font-style: italic;
      line-height: 1.45;
    }
    #${PUBLIC_LANDING_ID} .pl-powered {
      font-size: max(16px, 1rem) !important;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--mdcc-navy) !important;
      margin: 0 0 0.9rem !important;
      line-height: 1.45 !important;
    }
    #${PUBLIC_LANDING_ID} .pl-steps {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 0.55rem;
      margin: 0.35rem 0 1.5rem;
      padding: 0;
      list-style: none;
      counter-reset: bicstep;
    }
    #${PUBLIC_LANDING_ID} .pl-steps li {
      counter-increment: bicstep;
      font-size: max(16px, 1rem);
      font-weight: 700;
      letter-spacing: 0.02em;
      text-transform: none;
      color: var(--mdcc-navy);
      background: var(--mdcc-paper-card);
      border: 1px solid var(--mdcc-line);
      border-top: 2px solid var(--mdcc-gold);
      border-radius: 1px;
      padding: 0.9rem 0.7rem 0.8rem;
      line-height: 1.4;
      box-shadow: 0 8px 20px rgba(11, 31, 58, 0.04);
      min-width: 0;
      overflow-wrap: anywhere;
      hyphens: auto;
    }
    #${PUBLIC_LANDING_ID} .pl-steps li::before {
      content: counter(bicstep, decimal-leading-zero);
      display: block;
      color: var(--mdcc-gold);
      font-size: max(16px, 1rem);
      font-weight: 700;
      letter-spacing: 0.08em;
      margin-bottom: 0.4rem;
    }
    #${PUBLIC_LANDING_ID} .pl-meta {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1rem 1.25rem;
      margin: 0.25rem 0 0;
      padding: 1.25rem 0 0;
      border-top: 1px solid var(--mdcc-line);
    }
    #${PUBLIC_LANDING_ID} .pl-meta__label {
      font-size: max(16px, 1rem) !important;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--mdcc-gold) !important;
      margin: 0 0 0.5rem !important;
      line-height: 1.4 !important;
    }
    #${PUBLIC_LANDING_ID} .pl-meta__value {
      font-size: max(16px, 1rem) !important;
      line-height: 1.6 !important;
      color: var(--mdcc-ink) !important;
      margin: 0 0 0.4rem !important;
      max-width: none !important;
    }
    #${PUBLIC_LANDING_ID} .pl-meta__value:last-child { margin-bottom: 0 !important; }
    #${PUBLIC_LANDING_ID} .pl-cap-list {
      margin: 1.1rem 0 0;
      padding: 0;
      list-style: none;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0;
      background: var(--mdcc-paper-card);
      border: 1px solid var(--mdcc-line);
      box-shadow: 0 12px 36px rgba(11, 31, 58, 0.05);
    }
    #${PUBLIC_LANDING_ID} .pl-cap-list li {
      margin: 0;
      padding: 1.2rem 1.3rem;
      border-bottom: 1px solid var(--mdcc-line);
      border-right: 1px solid var(--mdcc-line);
    }
    #${PUBLIC_LANDING_ID} .pl-cap-list li:nth-child(2n) { border-right: none; }
    #${PUBLIC_LANDING_ID} .pl-cap-list li:nth-last-child(-n+2) { border-bottom: none; }
    #${PUBLIC_LANDING_ID} .pl-cap-list strong {
      display: block;
      color: var(--mdcc-navy);
      font-size: max(16px, 1.05rem);
      margin-bottom: 0.4rem;
      letter-spacing: 0.005em;
      line-height: 1.35;
      font-weight: 700;
    }
    #${PUBLIC_LANDING_ID} .pl-cap-list span {
      color: var(--mdcc-muted);
      font-size: max(16px, 1rem);
      line-height: 1.65;
      display: block;
    }
    #${PUBLIC_LANDING_ID} .pl-bic-img {
      display: block;
      width: 100%;
      max-width: 44rem;
      height: auto;
      margin: 1.15rem 0 1.15rem;
      border: 1px solid var(--mdcc-line);
      box-shadow: 0 18px 48px rgba(11, 31, 58, 0.08);
    }
    #${PUBLIC_LANDING_ID} .pl-bic-sample {
      margin: 2rem 0 1.5rem;
      padding: 1.35rem 1.25rem 1.4rem;
      background: var(--mdcc-paper-card);
      border: 1px solid var(--mdcc-line);
      border-left: 3px solid var(--mdcc-gold);
      box-shadow: 0 14px 40px rgba(11, 31, 58, 0.06);
    }
    #${PUBLIC_LANDING_ID} .pl-bic-sample__title {
      font-family: var(--mdcc-serif);
      font-size: clamp(1.2rem, 2.8vw, 1.4rem);
      font-weight: 700;
      color: var(--mdcc-navy);
      margin: 0 0 0.75rem;
      line-height: 1.3;
    }
    #${PUBLIC_LANDING_ID} .pl-bic-sample__img {
      display: block;
      width: 100%;
      max-width: 36rem;
      min-height: 16rem;
      height: auto;
      margin: 1rem auto 1.1rem;
      background: var(--mdcc-paper, #f4f6f9);
      border: 1px solid var(--mdcc-line);
      box-shadow: 0 16px 40px rgba(11, 31, 58, 0.1);
      object-fit: cover;
      object-position: center top;
    }
    #${PUBLIC_LANDING_ID} .pl-bic-sample__caption {
      margin: 0;
      font-size: max(16px, 1.02rem);
      line-height: 1.65;
      color: var(--mdcc-ink);
      font-weight: 500;
      max-width: 40rem;
    }
    #${PUBLIC_LANDING_ID} .pl-section--wide { max-width: 52rem; }
    #${PUBLIC_LANDING_ID} [data-role="public-strategy"] .pl-topics + h2 { margin-top: 2.4rem; }
    #${PUBLIC_LANDING_ID} [data-role="public-strategy"] .pl-motto { overflow-wrap: anywhere; max-width: 40rem; }
    #${PUBLIC_LANDING_ID} .pl-footer {
      padding: 2.4rem clamp(1.25rem, 5vw, 4rem) max(3.2rem, env(safe-area-inset-bottom, 0px));
      font-size: max(16px, 1rem);
      color: rgba(244, 246, 249, 0.68);
      background: var(--mdcc-navy-deep);
      border-top: 2px solid var(--mdcc-gold);
      line-height: 1.55;
    }
    #${PUBLIC_LANDING_ID} .pl-footer-inner { max-width: var(--mdcc-measure); margin: 0 auto; }
    #${PUBLIC_LANDING_ID} .pl-footer-sites {
      display: flex;
      flex-wrap: wrap;
      gap: 0.55rem 1.25rem;
      margin: 0.85rem 0 0;
      font-size: max(16px, 1rem);
      line-height: 1.4;
    }
    #${PUBLIC_LANDING_ID} .pl-footer-sites a {
      color: var(--mdcc-gold, #c9a227);
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    #${PUBLIC_LANDING_ID} .pl-footer-sites span {
      color: rgba(240, 230, 192, 0.78);
    }
    #${PUBLIC_LANDING_ID} .pl-footer address {
      font-style: normal;
      margin: 0.55rem 0 0;
      line-height: 1.6;
      color: rgba(244, 246, 249, 0.8);
      max-width: 30rem;
      font-size: max(16px, 1rem);
    }
    @media (max-width: 1279px) {
      #${PUBLIC_LANDING_ID} .pl-steps {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      #${PUBLIC_LANDING_ID} .pl-steps li:nth-child(4),
      #${PUBLIC_LANDING_ID} .pl-steps li:nth-child(5) {
        grid-column: span 1;
      }
    }
    @media (max-width: 900px) {
      #${PUBLIC_LANDING_ID} .pl-steps {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      #${PUBLIC_LANDING_ID} .pl-steps li:last-child {
        grid-column: 1 / -1;
      }
      #${PUBLIC_LANDING_ID} .pl-meta {
        grid-template-columns: 1fr;
        gap: 1.15rem;
      }
      #${PUBLIC_LANDING_ID} .pl-cap-list {
        grid-template-columns: 1fr;
      }
      #${PUBLIC_LANDING_ID} .pl-cap-list li {
        border-right: none;
      }
      #${PUBLIC_LANDING_ID} .pl-cap-list li:nth-last-child(-n+2) {
        border-bottom: 1px solid var(--mdcc-line);
      }
      #${PUBLIC_LANDING_ID} .pl-cap-list li:last-child { border-bottom: none; }
    }
    @media (max-width: 719px) {
      body.${PUBLIC_LANDING_BODY_CLASS} {
        font-size: 16px;
      }
      #${PUBLIC_LANDING_ID} .pl-hero__scrim {
        background:
          linear-gradient(180deg, rgba(7, 21, 38, 0.52) 0%, rgba(7, 21, 38, 0.86) 40%, rgba(7, 21, 38, 0.98) 100%);
      }
      #${PUBLIC_LANDING_ID} .pl-hero {
        justify-content: flex-end;
        min-height: 100svh;
        min-height: 100dvh;
        padding:
          max(1.25rem, env(safe-area-inset-top, 0px))
          max(1rem, env(safe-area-inset-right, 0px))
          max(1.75rem, env(safe-area-inset-bottom, 0px))
          max(1rem, env(safe-area-inset-left, 0px));
        /* Keep hero copy in the lower band without starving short phones. */
        padding-top: max(12vh, env(safe-area-inset-top, 0px));
      }
      #${PUBLIC_LANDING_ID} .pl-hero__content {
        max-width: none;
        width: 100%;
        padding-left: 0.65rem;
        border-left-width: 2px;
      }
      #${PUBLIC_LANDING_ID} .pl-hero__media img {
        object-position: 72% center;
        animation: none;
        transform: none;
        will-change: auto;
      }
      #${PUBLIC_LANDING_ID} .pl-lockup { margin-bottom: 1.1rem; }
      #${PUBLIC_LANDING_ID} .pl-lockup__row {
        flex-wrap: wrap;
        gap: 0.75rem;
        align-items: flex-start;
      }
      #${PUBLIC_LANDING_ID} .pl-section h2,
      #${PUBLIC_LANDING_ID} .pl-bic-sample__title,
      #${PUBLIC_LANDING_ID} .pl-brand {
        overflow-wrap: anywhere;
        word-break: break-word;
        hyphens: auto;
      }
      #${PUBLIC_LANDING_ID} .pl-mark { width: 44px; height: 44px; }
      #${PUBLIC_LANDING_ID} .pl-logo { height: 34px; max-width: min(220px, 62vw); }
      #${PUBLIC_LANDING_ID} .pl-maturity {
        letter-spacing: 0.08em;
        font-size: max(16px, 1rem);
        max-width: 100%;
        overflow-wrap: anywhere;
      }
      #${PUBLIC_LANDING_ID} .pl-legal-line {
        font-size: max(16px, 1rem);
        max-width: 100%;
      }
      #${PUBLIC_LANDING_ID} .pl-brand {
        max-width: none;
        font-size: clamp(1.7rem, 7.2vw, 2.25rem);
        line-height: 1.22;
        margin-bottom: 0.9rem;
      }
      #${PUBLIC_LANDING_ID} .pl-product,
      #${PUBLIC_LANDING_ID} .pl-support {
        max-width: none;
        font-size: max(16px, 1rem);
        line-height: 1.55;
      }
      #${PUBLIC_LANDING_ID} .pl-support { margin-bottom: 1.35rem; }
      #${PUBLIC_LANDING_ID} .pl-ctas {
        flex-direction: column;
        align-items: stretch;
        gap: 0.65rem;
        width: 100%;
      }
      #${PUBLIC_LANDING_ID} .pl-cta-primary {
        width: 100%;
        text-align: center;
        min-height: 48px;
        padding: 0.95rem 1.1rem;
        font-size: max(16px, 1rem);
        letter-spacing: 0.02em;
      }
      /* Company + LinkedIn — full-width touch targets (not tiny text links). */
      #${PUBLIC_LANDING_ID} .pl-cta-secondary {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        min-height: 48px;
        text-align: center;
        align-self: stretch;
        padding: 0.85rem 1rem;
        border: 1px solid rgba(255, 255, 255, 0.38);
        border-bottom-width: 1px;
        border-radius: 1px;
        background: rgba(255, 255, 255, 0.06);
        color: #fff;
        font-size: max(16px, 1rem);
      }
      #${PUBLIC_LANDING_ID} .pl-cta-secondary:hover {
        border-color: var(--mdcc-gold-soft);
        color: var(--mdcc-gold-soft);
        background: rgba(255, 255, 255, 0.1);
      }
      #${PUBLIC_LANDING_ID} .pl-body {
        padding-left: env(safe-area-inset-left, 0px);
        padding-right: env(safe-area-inset-right, 0px);
      }
      #${PUBLIC_LANDING_ID} .pl-section {
        padding-top: 2.1rem;
        padding-bottom: 2.1rem;
        padding-left: max(1rem, env(safe-area-inset-left, 0px));
        padding-right: max(1rem, env(safe-area-inset-right, 0px));
        max-width: none;
      }
      #${PUBLIC_LANDING_ID} .pl-section p,
      #${PUBLIC_LANDING_ID} .pl-lead { max-width: none; }
      #${PUBLIC_LANDING_ID} .pl-steps {
        grid-template-columns: 1fr 1fr;
        gap: 0.5rem;
      }
      #${PUBLIC_LANDING_ID} .pl-steps li {
        font-size: max(16px, 1rem);
        padding: 0.85rem 0.65rem 0.75rem;
      }
      #${PUBLIC_LANDING_ID} .pl-section p { font-size: max(16px, 1.02rem); line-height: 1.65; }
      #${PUBLIC_LANDING_ID} .pl-lead { font-size: max(16px, 1.05rem) !important; line-height: 1.6 !important; }
      #${PUBLIC_LANDING_ID} .pl-steps li:last-child {
        grid-column: 1 / -1;
      }
      #${PUBLIC_LANDING_ID} .pl-cap-list li { padding: 1rem 1rem; }
      #${PUBLIC_LANDING_ID} .pl-cap-list strong { font-size: max(16px, 1rem); }
      #${PUBLIC_LANDING_ID} .pl-cap-list span { font-size: max(16px, 1rem); }
      #${PUBLIC_LANDING_ID} .pl-bic-img {
        margin-left: 0;
        margin-right: 0;
        width: 100%;
      }
      #${PUBLIC_LANDING_ID} .pl-bic-sample {
        margin: 1.35rem 0 1.15rem;
        padding: 1.1rem 0.95rem 1.15rem;
      }
      #${PUBLIC_LANDING_ID} .pl-bic-sample__img {
        max-width: none;
        min-height: 12rem;
        margin: 0.85rem 0 0.95rem;
      }
      #${PUBLIC_LANDING_ID} .pl-bic-sample__caption {
        font-size: max(16px, 1rem);
        line-height: 1.55;
      }
      #${PUBLIC_LANDING_ID} .pl-links {
        flex-direction: column;
        gap: 0.45rem;
      }
      #${PUBLIC_LANDING_ID} .pl-links a {
        display: flex;
        align-items: center;
        justify-content: center;
        text-align: center;
        padding: 0.8rem 1rem;
        min-height: 48px;
        width: 100%;
      }
      #${PUBLIC_LANDING_ID} .pl-social {
        gap: 0.5rem;
      }
      #${PUBLIC_LANDING_ID} .pl-social a,
      #${PUBLIC_LANDING_ID} .pl-social--footer a {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        padding: 0.45rem 0.15rem;
      }
      #${PUBLIC_LANDING_ID} .pl-topics { gap: 0.4rem; }
      #${PUBLIC_LANDING_ID} .pl-topics li {
        font-size: max(16px, 1rem);
        letter-spacing: 0.015em;
        flex: 1 1 calc(50% - 0.4rem);
        min-width: 0;
        text-align: center;
        padding: 0.5rem 0.55rem;
      }
      #${PUBLIC_LANDING_ID} [data-role="public-strategy"] .pl-topics + h2 { margin-top: 2rem; }
      #${PUBLIC_LANDING_ID} [data-role="public-strategy"] .pl-motto {
        max-width: none; font-size: max(16px, 1.05rem); line-height: 1.45;
      }
      #${PUBLIC_LANDING_ID} .pl-footer {
        padding-left: max(1rem, env(safe-area-inset-left, 0px));
        padding-right: max(1rem, env(safe-area-inset-right, 0px));
      }
      #${PUBLIC_LANDING_ID} .pl-footer address {
        max-width: none;
        font-size: max(16px, 1rem);
      }
    }
    @media (max-width: 719px) and (max-height: 700px) {
      #${PUBLIC_LANDING_ID} .pl-hero {
        min-height: auto;
        padding-top: max(1rem, env(safe-area-inset-top, 0px));
        padding-bottom: max(1.25rem, env(safe-area-inset-bottom, 0px));
      }
      #${PUBLIC_LANDING_ID} .pl-support { margin-bottom: 1rem; }
      #${PUBLIC_LANDING_ID} .pl-lockup { margin-bottom: 0.85rem; }
    }
    @media (max-width: 719px) and (orientation: landscape) {
      #${PUBLIC_LANDING_ID} .pl-hero {
        min-height: auto;
        padding-top: max(0.75rem, env(safe-area-inset-top, 0px));
        padding-bottom: max(1rem, env(safe-area-inset-bottom, 0px));
      }
      #${PUBLIC_LANDING_ID} .pl-hero__content {
        max-width: 36rem;
      }
      #${PUBLIC_LANDING_ID} .pl-ctas {
        flex-direction: row;
        flex-wrap: wrap;
      }
      #${PUBLIC_LANDING_ID} .pl-cta-primary,
      #${PUBLIC_LANDING_ID} .pl-cta-secondary {
        width: auto;
        flex: 1 1 10rem;
      }
    }
    @media (max-width: 380px) {
      #${PUBLIC_LANDING_ID} .pl-steps {
        grid-template-columns: 1fr;
      }
      #${PUBLIC_LANDING_ID} .pl-steps li:last-child { grid-column: auto; }
      #${PUBLIC_LANDING_ID} .pl-topics li { flex: 1 1 100%; }
      #${PUBLIC_LANDING_ID} .pl-cta-primary {
        font-size: max(16px, 1rem);
        letter-spacing: 0.015em;
        padding-left: 0.85rem;
        padding-right: 0.85rem;
      }
      #${PUBLIC_LANDING_ID} .pl-bic-sample__img { min-height: 10rem; }
    }
    @media (prefers-reduced-motion: reduce) {
      #${PUBLIC_LANDING_ID} .pl-hero__media img {
        animation: none;
        transform: none;
      }
      #${PUBLIC_LANDING_ID} .pl-cta-primary { transition: none; }
      #${PUBLIC_LANDING_ID} .pl-cta-primary:hover { transform: none; }
      #${PUBLIC_LANDING_ID} { scroll-behavior: auto; }
    }
  `;
  doc.head.appendChild(style);
}
