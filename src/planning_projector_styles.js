const STYLE_ID = "luxon-planning-projector";

export function ensurePlanningProjectorStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  if (!doc.getElementById("luxon-planning-fonts")) {
    const link = doc.createElement("link");
    link.id = "luxon-planning-fonts";
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=Source+Sans+3:wght@400;500;600;700&display=swap";
    doc.head.appendChild(link);
  }
  style.textContent = `
    body.luxon-planning-face {
      margin: 0;
      background: #0b1524;
      color: #e8eef6;
      font-family: "Source Sans 3", "Source Sans Pro", system-ui, sans-serif;
      font-variant-numeric: lining-nums tabular-nums;
    }
    body.luxon-planning-face #xeokit_canvas,
    body.luxon-planning-face .spine-stages,
    body.luxon-planning-face .spine-copilot,
    body.luxon-planning-face .spine-shell,
    body.luxon-planning-face .spine-root,
    body.luxon-planning-face [data-shell-region],
    body.luxon-planning-face #luxon-first-visit-card,
    body.luxon-planning-face #landing_caption,
    body.luxon-planning-face #disclaimer_banner,
    body.luxon-planning-face #auth_indicator,
    body.luxon-planning-face #status,
    body.luxon-planning-face #pick,
    body.luxon-planning-face #side_panel,
    body.luxon-planning-face #luxon-runtime-toolbar,
    body.luxon-planning-face #scene_context_bar,
    body.luxon-planning-face .id-header,
    body.luxon-planning-face .viewer-shell {
      display: none !important;
    }
    #luxon-planning-projector {
      min-height: 100vh;
      box-sizing: border-box;
      padding: 2.25rem 1.5rem 3.5rem;
      max-width: 72rem;
      margin: 0 auto;
    }
    #luxon-planning-projector * { box-sizing: border-box; }
    .pp-kicker {
      font-size: var(--lux-fs-xs, 0.8rem);
      letter-spacing: 0.18em;
      text-transform: uppercase;
      font-weight: 600;
      color: #c4a35a;
      margin: 0 0 0.65rem;
    }
    .pp-title {
      font-family: "Libre Baskerville", "Times New Roman", serif;
      font-size: clamp(1.7rem, 3.4vw, 2.15rem);
      letter-spacing: -0.015em;
      line-height: 1.2;
      margin: 0 0 0.55rem;
      font-weight: 700;
    }
    .pp-lead {
      font-family: "Libre Baskerville", "Times New Roman", serif;
      font-size: var(--lux-fs-md, 1rem);
      line-height: 1.7;
      color: rgba(232, 238, 246, 0.82);
      max-width: 38rem;
      margin: 0 0 1.4rem;
    }
    .pp-actions { display: flex; flex-wrap: wrap; gap: 0.7rem; margin: 0 0 1.8rem; }
    .pp-btn {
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
    .pp-btn--ghost {
      background: transparent;
      color: #e8eef6;
      border-color: rgba(232, 238, 246, 0.28);
    }
    .pp-stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
      border: 1px solid rgba(232, 238, 246, 0.14);
      margin: 0 0 2rem;
    }
    .pp-stat { padding: 0.9rem 1rem; border-right: 1px solid rgba(232, 238, 246, 0.1); }
    .pp-stat:last-child { border-right: 0; }
    .pp-stat span {
      display: block;
      font-size: var(--lux-fs-xs, 0.8rem);
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: rgba(232, 238, 246, 0.55);
    }
    .pp-stat strong {
      display: block;
      margin-top: 0.35rem;
      font-size: 1.35rem;
      font-weight: 600;
    }
    .pp-section { margin: 0 0 2.1rem; }
    .pp-section h2 {
      font-family: "Libre Baskerville", serif;
      font-size: 1.2rem;
      margin: 0 0 0.35rem;
    }
    .pp-section h2::after {
      content: "";
      display: block;
      width: 2.5rem;
      height: 1px;
      background: #c4a35a;
      margin: 0.7rem 0 0.9rem;
    }
    .pp-why {
      color: rgba(232, 238, 246, 0.62);
      font-size: var(--lux-fs-sm, 0.875rem);
      line-height: 1.6;
      margin: 0 0 0.85rem;
      max-width: 40rem;
    }
    .pp-table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--lux-fs-xs, 0.8rem);
    }
    .pp-table th {
      text-align: left;
      font-size: var(--lux-fs-xs, 0.8rem);
      letter-spacing: 0.12em;
      text-transform: uppercase;
      font-weight: 600;
      color: rgba(232, 238, 246, 0.5);
      padding: 0.45rem 0.55rem;
      border-bottom: 1px solid rgba(232, 238, 246, 0.16);
    }
    .pp-table td {
      padding: 0.55rem;
      border-bottom: 1px solid rgba(232, 238, 246, 0.08);
      vertical-align: top;
    }
    .pp-table a { color: #c4a35a; }
    .pp-section .luxon-pill {
      display: inline-block;
      border: 1px solid rgba(196, 163, 90, 0.4);
      color: #e8d7a8;
      padding: 0.45rem 0.7rem;
      margin: 0 0.45rem 0.45rem 0;
      font-size: var(--lux-fs-xs, 0.8rem);
    }
    .pp-absent {
      border-top: 1px solid rgba(232, 238, 246, 0.12);
      padding-top: 1.2rem;
      color: rgba(232, 238, 246, 0.55);
      font-size: var(--lux-fs-sm, 0.875rem);
      line-height: 1.65;
    }
    .pp-absent li { margin: 0 0 0.35rem; }
    .pp-status[role="status"] { min-height: 1.2em; }
    @media (max-width: 719px) {
      #luxon-planning-projector { padding: 1.4rem 1rem 2.4rem; }
      .pp-stat { border-right: 0; border-bottom: 1px solid rgba(232, 238, 246, 0.1); }
    }
  `;
  doc.head.appendChild(style);
}
