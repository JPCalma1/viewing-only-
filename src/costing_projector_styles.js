const STYLE_ID = "luxon-costing-projector";

export function ensureCostingProjectorStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  if (!doc.getElementById("luxon-planning-fonts") && !doc.getElementById("luxon-costing-fonts")) {
    const link = doc.createElement("link");
    link.id = "luxon-costing-fonts";
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=Source+Sans+3:wght@400;500;600;700&display=swap";
    doc.head.appendChild(link);
  }
  style.textContent = `
    body.luxon-costing-face {
      margin: 0;
      background: #0b1524;
      color: #e8eef6;
      font-family: "Source Sans 3", "Source Sans Pro", system-ui, sans-serif;
      font-variant-numeric: lining-nums tabular-nums;
    }
    body.luxon-costing-face #xeokit_canvas,
    body.luxon-costing-face .spine-stages,
    body.luxon-costing-face .spine-copilot,
    body.luxon-costing-face .spine-shell,
    body.luxon-costing-face .spine-root,
    body.luxon-costing-face [data-shell-region],
    body.luxon-costing-face #luxon-first-visit-card,
    body.luxon-costing-face #landing_caption,
    body.luxon-costing-face #disclaimer_banner,
    body.luxon-costing-face #auth_indicator,
    body.luxon-costing-face #status,
    body.luxon-costing-face #pick,
    body.luxon-costing-face #side_panel,
    body.luxon-costing-face #luxon-runtime-toolbar,
    body.luxon-costing-face #scene_context_bar,
    body.luxon-costing-face .id-header,
    body.luxon-costing-face .viewer-shell {
      display: none !important;
    }
    #luxon-costing-projector {
      min-height: 100vh;
      box-sizing: border-box;
      padding: 2.25rem 1.5rem 3.5rem;
      max-width: 72rem;
      margin: 0 auto;
    }
    #luxon-costing-projector * { box-sizing: border-box; }
    .cp-kicker {
      font-size: var(--lux-fs-xs, 0.8rem);
      letter-spacing: 0.18em;
      text-transform: uppercase;
      font-weight: 600;
      color: #c4a35a;
      margin: 0 0 0.65rem;
    }
    .cp-title {
      font-family: "Libre Baskerville", "Times New Roman", serif;
      font-size: clamp(1.7rem, 3.4vw, 2.15rem);
      letter-spacing: -0.015em;
      line-height: 1.2;
      margin: 0 0 0.55rem;
      font-weight: 700;
    }
    .cp-lead {
      font-family: "Libre Baskerville", "Times New Roman", serif;
      font-size: var(--lux-fs-md, 1rem);
      line-height: 1.7;
      color: rgba(232, 238, 246, 0.82);
      max-width: 38rem;
      margin: 0 0 1.4rem;
    }
    .cp-actions { display: flex; flex-wrap: wrap; gap: 0.7rem; margin: 0 0 1.8rem; }
    .cp-btn {
      appearance: none;
      border: 1px solid rgba(196, 163, 90, 0.55);
      background: #c4a35a;
      color: #0b1524;
      font: 600 0.875rem/1.2 "Source Sans 3", sans-serif;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 0.7rem 1rem;
      text-decoration: none;
      cursor: pointer;
    }
    .cp-btn--ghost {
      background: transparent;
      color: #e8eef6;
      border-color: rgba(232, 238, 246, 0.28);
    }
    .cp-stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
      border: 1px solid rgba(232, 238, 246, 0.14);
      margin: 0 0 2rem;
    }
    .cp-stat { padding: 0.9rem 1rem; border-right: 1px solid rgba(232, 238, 246, 0.1); }
    .cp-stat:last-child { border-right: 0; }
    .cp-stat span {
      display: block;
      font-size: var(--lux-fs-xs, 0.8rem);
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: rgba(232, 238, 246, 0.55);
    }
    .cp-stat strong {
      display: block;
      margin-top: 0.35rem;
      font-size: 1.35rem;
      font-weight: 600;
    }
    .cp-section { margin: 0 0 2.1rem; }
    .cp-section h2 {
      font-family: "Libre Baskerville", serif;
      font-size: 1.2rem;
      margin: 0 0 0.35rem;
    }
    .cp-section h2::after {
      content: "";
      display: block;
      width: 2.5rem;
      height: 1px;
      background: #c4a35a;
      margin: 0.7rem 0 0.9rem;
    }
    .cp-why {
      color: rgba(232, 238, 246, 0.62);
      font-size: var(--lux-fs-sm, 0.875rem);
      line-height: 1.6;
      margin: 0 0 0.85rem;
      max-width: 40rem;
    }
    .cp-table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--lux-fs-xs, 0.8rem);
    }
    .cp-table th {
      text-align: left;
      font-size: var(--lux-fs-xs, 0.8rem);
      letter-spacing: 0.12em;
      text-transform: uppercase;
      font-weight: 600;
      color: rgba(232, 238, 246, 0.5);
      padding: 0.45rem 0.55rem;
      border-bottom: 1px solid rgba(232, 238, 246, 0.16);
    }
    .cp-table td {
      padding: 0.55rem;
      border-bottom: 1px solid rgba(232, 238, 246, 0.08);
      vertical-align: top;
    }
    .cp-table a { color: #c4a35a; }
    .cp-section .luxon-pill {
      display: inline-block;
      border: 1px solid rgba(196, 163, 90, 0.4);
      color: #e8d7a8;
      padding: 0.45rem 0.7rem;
      margin: 0 0.45rem 0.45rem 0;
      font-size: var(--lux-fs-xs, 0.8rem);
    }
    .cp-absent {
      border-top: 1px solid rgba(232, 238, 246, 0.12);
      padding-top: 1.2rem;
      color: rgba(232, 238, 246, 0.55);
      font-size: var(--lux-fs-sm, 0.875rem);
      line-height: 1.65;
    }
    .cp-absent li { margin: 0 0 0.35rem; }
    .cp-status[role="status"] { min-height: 1.2em; }
    @media (max-width: 719px) {
      #luxon-costing-projector { padding: 1.4rem 1rem 2.4rem; }
      .cp-stat { border-right: 0; border-bottom: 1px solid rgba(232, 238, 246, 0.1); }
    }
  `;
  doc.head.appendChild(style);
}
