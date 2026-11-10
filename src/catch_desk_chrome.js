/**
 * Catch desk chrome — Spectrum-inspired cards on Platform Command.
 * EVENT_CATCH.md: one desk, not a mega-dashboard. Motion: none beyond CSS hover.
 */
const STYLE_ID = "luxon-catch-desk-chrome";

export function ensureCatchDeskStyles(doc = document) {
  if (!doc?.head || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .catch-desk {
      margin: 10px 0 12px;
      display: grid;
      gap: 8px;
    }
    .catch-desk-head {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 2px 2px 4px;
    }
    .catch-desk-kicker {
      font-size: var(--lux-fs-xs, 0.8rem);
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #8b95a5;
      font-weight: 600;
    }
    .catch-desk-title {
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 650;
      color: #f2f5fa;
      line-height: 1.35;
    }
    .catch-desk-oe {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #9aa3b2;
      line-height: 1.4;
      margin-top: 2px;
    }
    .catch-desk-card {
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 12px;
      background: linear-gradient(180deg, var(--pc-raised, #222833) 0%, var(--pc-surface, #1a1e28) 100%);
      padding: 10px 12px 8px;
      min-width: 0;
    }
    .catch-desk-card-kicker {
      font-size: var(--lux-fs-xs, 0.8rem);
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #9aa3b2;
      font-weight: 600;
      margin-bottom: 6px;
    }
    .catch-desk-packets {
      display: grid;
      gap: 6px;
      margin: 0 0 8px;
    }
    .catch-desk-row {
      display: grid;
      gap: 2px;
      padding: 7px 8px;
      border-radius: 8px;
      background: rgba(255,255,255,0.03);
      border: 1px solid rgba(255,255,255,0.05);
    }
    .catch-desk-row-measured {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: var(--pc-next, #d6a84b);
      font-weight: 600;
      line-height: 1.3;
    }
    .catch-desk-row-skip {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #b9c1cc;
      line-height: 1.35;
    }
    .catch-desk-row-lean {
      font-size: var(--lux-fs-xs, 0.8rem);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #8b95a5;
      font-weight: 600;
    }
    .catch-desk-empty {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #b9c1cc;
      line-height: 1.4;
      margin: 0 0 8px;
    }
    .catch-desk[data-catch-armed="0"] .catch-desk-head,
    .catch-desk[data-catch-armed="0"] .catch-desk-card:not(.catch-desk-cold) {
      display: none;
    }
    .catch-desk[data-catch-armed="1"] .catch-desk-cold {
      display: none;
    }
  `;
  doc.head.appendChild(style);
}

export default { ensureCatchDeskStyles };
