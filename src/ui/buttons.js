/**
 * Shared button primitive (BP-3) — one token-driven `button` builder so the
 * canvas floaters (driver seat, workspace resume, …) stop hand-rolling inline
 * styles. Class-based, so a single stylesheet owns the radius / height / focus
 * ring / disabled treatment; variants map to the semantic palette. Usable
 * OUTSIDE `.luxon-shell-root` (the runtime toolbar / welcome card live there),
 * which the shell-scoped `.panel-quick-btn` ladder cannot reach.
 *
 * Doctrine: every button gets `type="button"`, a visible `:focus-visible` ring,
 * and a real `:disabled` state — the accessibility floor the audit found
 * missing on the inline families.
 */

const STYLE_ID = "lux-btn-styles";
const VARIANTS = new Set(["primary", "secondary", "go", "ghost"]);

const CSS = `
  .lux-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: var(--lux-min-tap, 28px);
    padding: 4px 12px;
    border-radius: var(--lux-r-ctl, 6px);
    border: 1px solid var(--lux-border, #2a2f3a);
    background: var(--lux-surface-raised, #22262e);
    color: var(--lux-text, #d7dae0);
    font-family: inherit;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 600;
    cursor: pointer;
  }
  .lux-btn:hover:not(:disabled) { border-color: var(--lux-move, #4d6ea8); }
  .lux-btn:focus-visible { outline: 2px solid var(--lux-focus, #4a90e2); outline-offset: 1px; }
  .lux-btn:active:not(:disabled) { filter: brightness(0.92); }
  .lux-btn:disabled { opacity: var(--lux-disabled-opacity, 0.5); cursor: not-allowed; }
  .lux-btn--primary { background: var(--lux-move-strong, #2c5fb8); border-color: var(--lux-move-strong, #2c5fb8); color: #fff; }
  .lux-btn--go { background: var(--lux-go, #5ec06d); border-color: var(--lux-go, #5ec06d); color: #0b0d10; }
  .lux-btn--ghost { background: transparent; }
`;

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const s = doc.createElement("style");
  s.id = STYLE_ID;
  s.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(s);
}

/**
 * Build a shared-ladder button.
 * @param {object} opts
 * @param {string} [opts.label]        Visible text.
 * @param {"primary"|"secondary"|"go"|"ghost"} [opts.variant="secondary"]
 * @param {string} [opts.ariaLabel]    Accessible name (defaults to label).
 * @param {string} [opts.title]        Tooltip.
 * @param {boolean} [opts.disabled]
 * @param {string} [opts.className]    Extra classes (e.g. data hooks).
 * @param {(ev: Event) => void} [opts.onClick]
 * @param {Document} [opts.document]   Injectable (tests).
 * @returns {HTMLButtonElement|null}
 */
export function makeButton(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  ensureStyles(doc);
  const b = doc.createElement("button");
  b.type = "button";
  const variant = VARIANTS.has(opts.variant) ? opts.variant : "secondary";
  b.className = `lux-btn lux-btn--${variant}${opts.className ? ` ${opts.className}` : ""}`;
  if (opts.label != null) b.textContent = String(opts.label);
  const aria = opts.ariaLabel || opts.label;
  if (aria) b.setAttribute("aria-label", String(aria));
  if (opts.title) b.title = String(opts.title);
  if (opts.disabled) b.disabled = true;
  if (typeof opts.onClick === "function") b.addEventListener("click", opts.onClick);
  return b;
}
