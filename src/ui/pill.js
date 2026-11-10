/**
 * One luxon-pill — TARGET_STATE P6 design system (DoD §5 visual variants).
 *
 * Token tones only (`ui/tokens.js`). Same hex fallbacks so a later panel
 * migration does not change a pixel. Not a new drawer. Not a percent.
 * Callers own copy; this module never invents a label.
 */

const STYLE_ID = "lux-pill-styles";

export const PILL_TONES = Object.freeze(["idle", "go", "check", "act", "move", "human"]);

const TONE_ALIAS = Object.freeze({
  neutral: "idle",
  ready: "go",
  pass: "go",
  published: "go",
  warn: "check",
  parsed: "check",
  fail: "act",
  failed: "act",
  info: "move",
  received: "move",
  staged: "human",
});

const CSS = `
.luxon-pill{display:inline-flex;align-items:center;padding:0.12rem 0.45rem;border-radius:var(--lux-r-pill,999px);font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;letter-spacing:0.02em;border:1px solid transparent;white-space:nowrap;line-height:1.25}
.luxon-pill--idle{background:var(--lux-idle-bg,#1f232a);color:var(--lux-idle-fg,#c5c8cc);border-color:var(--lux-idle-border,#3a3f48)}
.luxon-pill--go{background:var(--lux-go-bg,#1f4f3a);color:var(--lux-go-fg,#b7f0d2);border-color:var(--lux-go-border,#2f7a5a)}
.luxon-pill--check{background:var(--lux-check-bg,#3a3520);color:var(--lux-check-fg,#ffe08a);border-color:var(--lux-check-border,#7a6520)}
.luxon-pill--act{background:var(--lux-act-bg,#5c2323);color:var(--lux-act-fg,#ffb4b4);border-color:var(--lux-act-border,#cc5555)}
.luxon-pill--move{background:var(--lux-move-bg,#2a3544);color:var(--lux-move-fg,#9bd3ff);border-color:var(--lux-move-border,#3d5a78)}
.luxon-pill--human{background:var(--lux-human-bg,#3a2a4a);color:var(--lux-human-fg,#d6c1ff);border-color:var(--lux-human-border,#8a6acb)}
`;

/**
 * @param {string} [tone]
 * @returns {string}
 */
export function pillTone(tone) {
  const raw = String(tone || "").toLowerCase().trim();
  if (PILL_TONES.includes(raw)) return raw;
  return TONE_ALIAS[raw] || "idle";
}

/**
 * @param {string} [tone]
 * @returns {string}
 */
export function pillClass(tone) {
  return `luxon-pill luxon-pill--${pillTone(tone)}`;
}

/**
 * @param {Document|null} [doc]
 */
export function ensurePillStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const s = doc.createElement("style");
  s.id = STYLE_ID;
  s.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(s);
}

/**
 * Build one status pill. Same colours as the token sheet.
 * @param {object} [opts]
 * @param {string} [opts.label]
 * @param {string} [opts.tone]
 * @param {string} [opts.title]
 * @param {string} [opts.className]
 * @param {"span"|"button"} [opts.tag]
 * @param {Document} [opts.document]
 * @returns {HTMLElement|null}
 */
export function createPill(opts = {}) {
  const doc =
    opts.document === undefined
      ? typeof document !== "undefined"
        ? document
        : null
      : opts.document;
  if (!doc) return null;
  ensurePillStyles(doc);
  const tag = opts.tag === "button" ? "button" : "span";
  const el = doc.createElement(tag);
  if (tag === "button") el.type = "button";
  const extra = opts.className ? ` ${opts.className}` : "";
  el.className = `${pillClass(opts.tone)}${extra}`;
  el.setAttribute("data-luxon-pill", pillTone(opts.tone));
  if (opts.label != null) el.textContent = String(opts.label);
  if (opts.title) el.title = String(opts.title);
  return el;
}
