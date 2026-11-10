/**
 * Pathway button — the "no dead ends" primitive.
 *
 * Every message that names a fix ("Open Versions, pick a project and bid…")
 * must carry the button that performs it. One module so every panel's pathway
 * looks and behaves the same.
 *
 * Depths (progressive disclosure):
 *   · `primary` — one loud Do this per face
 *   · default — secondary navigate
 *   · `quiet` — later / more pathways
 *   · `appendPathwayDepth` — face primaries + rest behind <details>
 */

import { tr } from "./i18n.js";
import { isAuthEnabled } from "./auth.js";
import * as eventBus from "./event_bus.js";

const STYLE_ID = "luxon-pathway-btn-styles";
const CSS = `
  .luxon-pathway-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin: 6px 6px 0 0;
    min-height: var(--lux-min-tap, 28px);
    background: var(--lux-surface-raised, #1b1e25);
    color: var(--lux-move-fg, #9ecbff);
    border: 1px solid var(--lux-move-border, #2e4a6b);
    border-radius: var(--lux-r-ctl, 6px);
    padding: 4px 12px;
    font-size: var(--lux-fs-sm, 0.875rem);
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
    pointer-events: auto;
    max-width: 100%;
    white-space: normal;
    box-sizing: border-box;
  }
  @media (pointer: coarse) {
    .luxon-pathway-btn { min-height: 44px; max-width: 100%; white-space: normal; }
  }
  .luxon-pathway-btn:hover { border-color: var(--lux-move, #4a7ab5); }
  .luxon-pathway-btn:focus-visible {
    outline: 2px solid var(--lux-focus, #4a90e2);
    outline-offset: 1px;
  }
  .luxon-pathway-btn:disabled {
    opacity: var(--lux-disabled-opacity, 0.5);
    cursor: not-allowed;
  }
  .luxon-pathway-btn--primary {
    background: var(--lux-move-strong, #2c5fb8);
    border-color: var(--lux-move-strong, #2c5fb8);
    color: #fff;
    font-weight: 700;
    padding: 8px 14px;
    font-size: var(--lux-fs-md, 1rem);
  }
  .luxon-pathway-btn--primary:hover {
    filter: brightness(1.08);
    border-color: var(--lux-move, #4a7ab5);
  }
  .luxon-pathway-btn--quiet {
    background: transparent;
    border-color: var(--lux-border, #3a3f48);
    color: var(--lux-text-muted, #9aa1ad);
    font-weight: 500;
    padding: 3px 10px;
    font-size: var(--lux-fs-xs, 0.8rem);
  }
  .luxon-pathway-btn--quiet:hover {
    border-color: var(--lux-move-border, #2e4a6b);
    color: var(--lux-move-fg, #9ecbff);
  }
  .luxon-pathway-btn--next {
    background: var(--lux-next-bg, #3d2e14);
    border-color: var(--lux-next-border, #c9a227);
    color: var(--lux-next-fg, #f5e6a8);
    font-weight: 700;
    padding: 8px 14px;
    font-size: var(--lux-fs-md, 1rem);
  }
  .luxon-pathway-btn--next:hover {
    filter: brightness(1.1);
    border-color: var(--lux-next-strong, #e0b93a);
    color: #fff8d6;
  }
  .luxon-pathway-btn--next:focus-visible {
    outline: 2px solid var(--lux-next-strong, #e0b93a);
    outline-offset: 1px;
  }
  .luxon-next-step {
    display: block;
    margin: 6px 0;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid var(--lux-next-border, #c9a227);
    background: var(--lux-next-strip, rgba(201, 162, 39, 0.12));
    color: var(--lux-next-text, #f0e6c0);
    font-size: var(--lux-fs-xs, 0.8rem);
    line-height: 1.45;
  }
  .luxon-next-step__label {
    display: inline-block;
    margin: 0 8px 6px 0;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #1a1408;
    background: var(--lux-next-strong, #e0b93a);
  }
  .versions-status--next {
    border: 1px solid var(--lux-next-border, #c9a227) !important;
    background: var(--lux-next-strip, rgba(201, 162, 39, 0.12)) !important;
    color: var(--lux-next-text, #f0e6c0) !important;
    border-radius: 8px;
    padding: 10px 12px;
  }
  .luxon-pathway-depth {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 4px 0 0;
  }
  .luxon-pathway-depth__face {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }
  .luxon-pathway-depth details {
    margin: 2px 0 0;
    font-size: var(--lux-fs-xs, 0.8rem);
    color: var(--lux-text-muted, #9aa1ad);
  }
  .luxon-pathway-depth summary {
    cursor: pointer;
    color: var(--lux-move-fg, #9ab4d8);
    user-select: none;
    list-style: none;
  }
  .luxon-pathway-depth summary::-webkit-details-marker { display: none; }
  .luxon-pathway-depth summary::before { content: "▸ "; color: #7a8aa0; }
  .luxon-pathway-depth details[open] summary::before { content: "▾ "; }
  .luxon-pathway-depth__more {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 4px;
  }
`;

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const styleEl = doc.createElement("style");
  styleEl.id = STYLE_ID;
  styleEl.textContent = CSS;
  doc.head.appendChild(styleEl);
}

/**
 * Build a pathway button.
 * @param {string} label   English label (translated here via tr()).
 * @param {object} payload `request:open_panel` payload, e.g. `{ id: "versions" }`.
 * @param {{
 *   document?: Document,
 *   primary?: boolean,
 *   quiet?: boolean,
 *   next?: boolean,
 *   onClick?: (ev: MouseEvent) => void,
 * }} [opts]
 * @returns {HTMLButtonElement}
 */
export function pathwayButton(label, payload, opts = {}) {
  const doc = opts.document || document;
  ensureStyles(doc);
  const btn = doc.createElement("button");
  btn.type = "button";
  const classes = ["luxon-pathway-btn"];
  // next (amber) wins over primary — stuck moments must be unmistakable.
  if (opts.next) classes.push("luxon-pathway-btn--next");
  else if (opts.primary) classes.push("luxon-pathway-btn--primary");
  else if (opts.quiet) classes.push("luxon-pathway-btn--quiet");
  btn.className = classes.join(" ");
  btn.dataset.pathway = String(payload?.id || "");
  const entryId = String(payload?.entry_id || payload?.entryId || "").trim();
  if (entryId) btn.dataset.pathwayEntry = entryId;
  if (opts.next) btn.dataset.pathwayTone = "next";
  else if (opts.primary) btn.dataset.pathwayTone = "primary";
  else if (opts.quiet) btn.dataset.pathwayTone = "quiet";
  btn.textContent = tr(label);
  const panelId = String(payload?.id || "").trim();
  if (!panelId) {
    btn.disabled = true;
    btn.style.cursor = "default";
  }
  btn.addEventListener("click", (ev) => {
    if (!panelId) return;
    if (typeof opts.onClick === "function") {
      try {
        opts.onClick(ev);
      } catch {
        /* custom pathway handler is best-effort */
      }
      return;
    }
    const msg = { ...payload, source: "pathway" };
    try {
      const winBus = typeof window !== "undefined" ? window.eventBus : null;
      if (winBus && typeof winBus.publish === "function") {
        winBus.publish("request:open_panel", msg);
        return;
      }
    } catch {
      /* fall through to the module bus */
    }
    try {
      eventBus.publish("request:open_panel", msg);
    } catch {
      /* the pathway is best-effort; the message itself still informs */
    }
  });
  return btn;
}

/**
 * Face + depth: first N items as primary/secondary on the face; remainder
 * behind a closed <details> "More pathways" so empty states stay scannable.
 *
 * @param {HTMLElement} host
 * @param {Array<{ label: string, id: string, primary?: boolean, quiet?: boolean }>} items
 * @param {{
 *   document?: Document,
 *   faceCount?: number,
 *   moreLabel?: string,
 * }} [opts]
 * @returns {HTMLElement|null}
 */
export function appendPathwayDepth(host, items, opts = {}) {
  if (!host || !Array.isArray(items) || !items.length) return null;
  const doc = opts.document || host.ownerDocument || document;
  ensureStyles(doc);
  const faceCount = Math.max(1, Number(opts.faceCount) || 2);
  const wrap = doc.createElement("div");
  wrap.className = "luxon-pathway-depth";
  wrap.dataset.pathwayDepth = "1";

  const face = doc.createElement("div");
  face.className = "luxon-pathway-depth__face";
  const faceItems = items.slice(0, faceCount);
  const moreItems = items.slice(faceCount);
  faceItems.forEach((item, i) => {
    // Calm hierarchy (Phase 28 R6): one loud action per face — the first face
    // item keeps its primary/next tone; later items render as links even if
    // they were flagged primary.
    const loud = i === 0;
    const primary = loud && (item.primary === true || (item.primary == null && !item.quiet));
    face.appendChild(
      pathwayButton(item.label, { id: item.id }, {
        document: doc,
        primary,
        next: loud && Boolean(item.next),
        quiet: !loud ? Boolean(item.quiet) : (!primary && Boolean(item.quiet)),
      }),
    );
  });
  wrap.appendChild(face);

  if (moreItems.length) {
    const details = doc.createElement("details");
    details.dataset.pathwayDepthMore = "1";
    const summary = doc.createElement("summary");
    summary.textContent = tr(opts.moreLabel || "More pathways");
    const more = doc.createElement("div");
    more.className = "luxon-pathway-depth__more";
    for (const item of moreItems) {
      more.appendChild(
        pathwayButton(item.label, { id: item.id }, {
          document: doc,
          quiet: item.quiet !== false,
        }),
      );
    }
    details.appendChild(summary);
    details.appendChild(more);
    wrap.appendChild(details);
  }

  host.appendChild(wrap);
  return wrap;
}

/**
 * Shared "gateway not configured" status: every panel that gates on
 * gateway_settings.js names the same fix (Chat → Settings), so this sets
 * `el`'s text and carries the button in one call instead of each call site
 * repeating both lines.
 * @param {HTMLElement} el
 * @param {string} message
 * @param {{ document?: Document }} [opts]
 */
/** Pathway when gateway/auth is missing — Microsoft first when Entra is on. */
export function connectPathwayButton(opts = {}) {
  let entra = false;
  try {
    entra = Boolean(isAuthEnabled());
  } catch {
    entra = false;
  }
  if (entra) {
    return pathwayButton("Sign in with Microsoft →", { id: "chat" }, {
      ...opts,
      primary: opts.primary !== false,
      onClick: () => {
        try {
          window.dispatchEvent(
            new CustomEvent("luxon:request-sign-in", {
              detail: { source: "pathway_connect" },
            }),
          );
        } catch {
          /* ignore */
        }
      },
    });
  }
  return pathwayButton("Open Chat settings →", { id: "chat" }, {
    ...opts,
    primary: opts.primary !== false,
  });
}

export function notConnectedStatus(el, message, opts = {}) {
  el.textContent = message;
  el.appendChild(connectPathwayButton(opts));
}
