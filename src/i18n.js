/**
 * Luxon i18n — product-wide English / Filipino language lever.
 *
 * Three layers (all active when locale is `fil`):
 *   1. `tr(s)` — call-site translation for strings in JS render code.
 *   2. `trHtml(html)` — bulk phrase replacement for static HTML blobs (Help).
 *   3. `installLiveTranslation()` — DOM sweep + MutationObserver so every
 *      mounted surface (panels, notifications, dynamic rows) picks up the
 *      dictionary even when the source file has not yet been wrapped with tr().
 *
 * Dictionary: `i18n/fil.json` (~600 operator-facing English keys).
 * English is always the lookup key and the fallback when a phrase is missing.
 * The JSON is fetched only when the locale is Filipino (TARGET_STATE P5 T1).
 */

import { FIL, filDict, installFilDict, loadFilDict } from "./i18n_fil_load.js";

export { FIL, installFilDict, loadFilDict };

export const STORAGE_KEY = "luxon.locale";
export const LOCALE_EN = "en";
export const LOCALE_FIL = "fil";
export const LOCALES = Object.freeze([LOCALE_EN, LOCALE_FIL]);

const _listeners = new Set();
let _locale = null;
let _sortedFilKeys = null;
let _filNormMap = null;

function _resetFilCaches() {
  _sortedFilKeys = null;
  _filNormMap = null;
}

try {
  if (_readStored() === LOCALE_FIL) {
    void loadFilDict().then(_resetFilCaches);
  }
} catch {
  /* private mode */
}

function _normWs(s) {
  return String(s).replace(/\s+/g, " ").trim();
}

function _filNormLookup() {
  if (!_filNormMap) {
    _filNormMap = new Map();
    for (const [k, v] of Object.entries(FIL)) {
      _filNormMap.set(_normWs(k), v);
    }
  }
  return _filNormMap;
}

/** Dynamic English → Filipino patterns (regex on full string). */
const FIL_PATTERNS = Object.freeze([
  [/^(\d+)\s+need attention$/, (m) => `${m[1]} nangangailangan ng atensyon`],
  [/^(\d+)\s+of\s+(\d+)\s+done$/, (m) => `${m[1]} sa ${m[2]} tapos na`],
  [/^Next:\s*(.+)$/, (m) => `Susunod: ${translateString(m[1])}`],
  [/^Gate:\s*(.+)$/, (m) => `Gate: ${m[1]}`],
  [/^Loading projects…$/, () => "Nilo-load ang mga proyekto…"],
  [/^Loading snapshots for\s(.+)…$/, (m) => `Nilo-load ang mga snapshot para sa ${m[1]}…`],
  [/^Loading\s+(.+?)…$/, (m) => `Naglo-load ng ${translateString(m[1])}…`],
  [/^Signed in as\s+(.+)$/, (m) => `Naka-sign in bilang ${m[1]}`],
  [/^Connected to\s+(.+)\.$/, (m) => `Nakakonekta sa ${m[1]}.`],
  [/^(\d+)\s+open decision(s)?$/i, (m) => `${m[1]} bukas na desisyon`],
  // RCD chip (Bring in pane) — weight summary parts render as separate spans.
  [/^Version\s(\S+)$/, (m) => `Bersyon ${m[1]}`],
  [/^(\d+)\sconstraints?\sin\s(\d+)\sgroups?$/, (m) => `${m[1]} constraint sa ${m[2]} grupo`],
  [/^(\d+)\sassumptions?\sto\sreview$/, (m) => `${m[1]} assumption na dapat suriin`],
  [/^Cost:\s*(\d+)\s*tok$/, (m) => `Gastos: ${m[1]} tok`],
  [/^Cost:\s*—$/, () => "Gastos: —"],
  [/^run\s*·\s*(.+)$/, (m) => `run · ${m[1]}`],
  [/^project:\s*(.+)$/, (m) => `proyekto: ${m[1]}`],
  [/^bid:\s*(.+)$/, (m) => `bid: ${m[1]}`],
  [/^version:\s*(.+)$/, (m) => `bersyon: ${m[1]}`],
  // Status + notification announcements (setStatus / notify / SSE)
  [/^Fetching manifest…\s(.+)…$/, (m) => `Kinukuha ang manifest… ${m[1]}…`],
  [/^Loading XKT…\s(.+)$/, (m) => `Nilo-load ang XKT… ${m[1]}`],
  [/^Loaded —\s(.+)$/, (m) => `Na-load — ${m[1]}`],
  [/^XKT load failed:\s(.+)$/, (m) => `Nabigo ang pag-load ng XKT: ${m[1]}`],
  [/^XKT load error:\s(.+)$/, (m) => `Error sa pag-load ng XKT: ${m[1]}`],
  [/^Could not open that bid:\s(.+)$/, (m) => `Hindi mabuksan ang bid na iyon: ${m[1]}`],
  [/^Warning:\s(.+)\s+— continuing \(xeokit may still load\)\.$/, (m) => `Babala: ${m[1]} — nagpapatuloy (maaaring ma-load pa rin ang xeokit).`],
  [/^Sign-in error:\s(.+)$/, (m) => `Error sa sign-in: ${m[1]}`],
  [/^Error:\s(.+)$/, (m) => `Error: ${m[1]}`],
  [/^New proposal landed:\s(.+)$/, (m) => `May bagong proposal: ${m[1]}`],
  [/^(.+)\s+recorded for\s(.+)$/, (m) => `${m[1]} naitala para sa ${m[2]}`],
  [/^Parameter changed on\s(.+)$/, (m) => `Binago ang parameter sa ${m[1]}`],
  [/^Vendor status changed:\s(.+)$/, (m) => `Binago ang status ng vendor: ${m[1]}`],
  [/^Opening\s(.+)\s+in the Decide stage$/, (m) => `Binubuksan ang ${translateString(m[1])} sa Decide stage`],
  [/^Resumed\s(\d+)\s+of\s(\d+)\s+workspace-session beats\.$/, (m) => `Na-resume ang ${m[1]} sa ${m[2]} workspace-session beats.`],
  [/^Network error:\s(.+)$/, (m) => `Network error: ${m[1]}`],
  [/^Unhandled rejection:\s(.+)$/, (m) => `Hindi nahawakan na rejection: ${m[1]}`],
  [/^System health: data is stale(?:\s\((.+)\))?$/, (m) => `Kalusugan ng system: luma na ang data${m[1] ? ` (${m[1]})` : ""}`],
  [/^(\d+)\s+files ready · (.+) total · uploaded (\d+) · errors (\d+)$/, (m) => `${m[1]} file handa · ${m[2]} kabuuan · na-upload ${m[3]} · error ${m[4]}`],
  [/^Could not load projects:\s(.+)$/, (m) => `Hindi ma-load ang mga proyekto: ${m[1]}`],
  [/^Could not load bids:\s(.+)$/, (m) => `Hindi ma-load ang mga bid: ${m[1]}`],
  [/^Could not load snapshots:\s(.+)$/, (m) => `Hindi ma-load ang mga snapshot: ${m[1]}`],
  // Coach overlay + scorecard (guided run / workspace tour)
  [/^Step\s(\d+)\sof\s(\d+)$/, (m) => `Hakbang ${m[1]} sa ${m[2]}`],
  [/^Step\s(\d+)$/, (m) => `Hakbang ${m[1]}`],
  [/^(\d+)\sof\s(\d+)\score stages fired — (\d+) still to prove\.$/, (m) => `${m[1]} sa ${m[2]} pangunahing stage ang gumana — ${m[3]} pa ang dapat patunayan.`],
  [/^(\d+)\sfiles? pulled into the bid\.$/, (m) => `${m[1]} file ang nahila papasok sa bid.`],
  [/^(\d+)\srows? reached the ingest path\.$/, (m) => `${m[1]} row ang umabot sa ingest path.`],
  [/^(\d+)\sproposal decisions? recorded\.$/, (m) => `${m[1]} desisyon sa proposal ang naitala.`],
  [/^Release gate resolved to “(.+)”\.$/, (m) => `Na-resolve ang release gate sa “${m[1]}”.`],
  [/^Engine proposed (\d+) next actions?, (\d+) accepted(?:\s\((\d+)%\))?\.$/, (m) => `Nagmungkahi ang engine ng ${m[1]} susunod na aksyon, ${m[2]} ang tinanggap${m[3] ? ` (${m[3]}%)` : ""}.`],
]);

const _SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "CODE",
  "PRE",
  "TEXTAREA",
  "SVG",
]);
const _TRANSLATABLE_ATTRS = ["title", "aria-label", "placeholder"];

function _sortedKeys() {
  if (!_sortedFilKeys) {
    _sortedFilKeys = Object.keys(FIL).sort((a, b) => b.length - a.length);
  }
  return _sortedFilKeys;
}

function _readStored() {
  try {
    if (typeof window !== "undefined" && window.location?.search) {
      const q = new URLSearchParams(window.location.search);
      const fromUrl = (q.get("lang") || q.get("locale") || "").trim().toLowerCase();
      if (LOCALES.includes(fromUrl)) {
        if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, fromUrl);
        if (typeof sessionStorage !== "undefined") sessionStorage.setItem(STORAGE_KEY, fromUrl);
        return fromUrl;
      }
    }
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (
      raw === LOCALE_FIL &&
      typeof window !== "undefined" &&
      /(^|\.)mdcc\.online$/i.test(String(window.location?.hostname || "")) &&
      typeof sessionStorage !== "undefined" &&
      sessionStorage.getItem(STORAGE_KEY) !== LOCALE_FIL
    ) {
      localStorage.removeItem(STORAGE_KEY);
      return LOCALE_EN;
    }
    return LOCALES.includes(raw) ? raw : null;
  } catch {
    return null;
  }
}

function _applyHtmlLang(locale) {
  try {
    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.lang = locale === LOCALE_FIL ? "fil" : "en";
    }
  } catch {
    /* cosmetic */
  }
}

/** Current locale ("en" | "fil"); defaults to English. */
export function getLocale() {
  if (_locale == null) {
    _locale = _readStored() || LOCALE_EN;
    _applyHtmlLang(_locale);
  }
  return _locale;
}

/** Persist and apply a locale. Returns the locale actually set. */
export function setLocale(next) {
  const v = LOCALES.includes(next) ? next : LOCALE_EN;
  _locale = v;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, v);
    if (typeof sessionStorage !== "undefined") sessionStorage.setItem(STORAGE_KEY, v);
  } catch {
    /* private mode */
  }
  _applyHtmlLang(v);
  if (v === LOCALE_FIL) void loadFilDict().then(_resetFilCaches);
  for (const fn of _listeners) {
    try {
      fn(v);
    } catch {
      /* listener errors must not break the switch */
    }
  }
  return v;
}

/** Subscribe to locale changes; returns an unsubscribe fn. */
export function onLocaleChange(fn) {
  if (typeof fn === "function") _listeners.add(fn);
  return () => _listeners.delete(fn);
}

/**
 * Translate one string (exact dictionary hit, then dynamic patterns, else English).
 * Safe to wrap any operator-facing literal.
 */
export function translateString(s) {
  if (s == null) return s;
  if (getLocale() !== LOCALE_FIL) return s;
  const key = String(s);
  if (Object.prototype.hasOwnProperty.call(FIL, key)) return FIL[key];
  const normHit = _filNormLookup().get(_normWs(key));
  if (normHit) return normHit;
  for (const [re, fn] of FIL_PATTERNS) {
    const m = key.match(re);
    if (m) return fn(m);
  }
  return key;
}

/** Translate operator announcements (notify / setStatus / banners). */
export function translateAnnouncement(s) {
  return translateString(s);
}

/** Alias — `tr("Cancel")` → `"Kanselahin"` under Filipino. */
export function tr(s) {
  return translateString(s);
}

/**
 * Replace known English phrases inside an HTML string (longest keys first).
 * Used for static help blobs and other large literal templates.
 */
export function trHtml(html) {
  if (html == null || getLocale() !== LOCALE_FIL) return html;
  let out = String(html);
  // Two-pass: replaced spans become NUL-framed tokens first, so a later
  // (shorter) key can never re-match inside an earlier translation
  // ("sign in" must not turn an already-translated "mag-sign in" into
  // "mag-mag-sign in").
  const subs = [];
  for (const k of _sortedKeys()) {
    if (k.length < 2 || !out.includes(k)) continue;
    const token = `\u0000${subs.length}\u0000`;
    // Short word-like keys ("and", "cost", "your") must only replace whole
    // words — raw substring splicing would mangle words that contain them
    // (e.g. "standard" must never become "statard").
    if (k.length < 6 && /^\w/.test(k) && /\w$/.test(k)) {
      const esc = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const next = out.replace(new RegExp(`(^|[^\\w\u0000])${esc}(?=$|[^\\w\u0000])`, "g"), `$1${token}`);
      if (next === out) continue;
      out = next;
    } else {
      out = out.split(k).join(token);
    }
    subs.push(FIL[k]);
  }
  if (subs.length) {
    out = out.replace(/\u0000(\d+)\u0000/g, (_m, i) => subs[Number(i)]);
  }
  return out;
}

function _shouldSkipEl(el) {
  if (!(el instanceof Element)) return true;
  if (el.closest("[data-i18n-skip]")) return true;
  if (el.isContentEditable) return true;
  return _SKIP_TAGS.has(el.tagName);
}

function _translateAttributes(el) {
  if (_shouldSkipEl(el)) return;
  for (const attr of _TRANSLATABLE_ATTRS) {
    if (!el.hasAttribute(attr)) continue;
    const raw = el.getAttribute(attr);
    const next = translateString(raw);
    if (next !== raw) el.setAttribute(attr, next);
  }
}

function _translateTextNode(node) {
  const raw = node.nodeValue;
  if (!raw || !raw.trim()) return;
  const next = translateString(raw);
  if (next !== raw) node.nodeValue = next;
}

/**
 * Translate static HTML banners that exist before the JS bundle mounts
 * (disclaimer, ingest connect strip, boot overlay).
 */
export function translateStaticBanners() {
  if (getLocale() !== LOCALE_FIL || typeof document === "undefined") return;

  const disclaimer = document.getElementById("disclaimer_banner");
  if (disclaimer) {
    for (const sel of [".disclaimer-tag", ".disclaimer-text", ".disclaimer-ack"]) {
      const el = disclaimer.querySelector(sel);
      if (!el) continue;
      if (el.textContent) el.textContent = translateString(el.textContent);
      if (el.title) el.title = translateString(el.title);
    }
  }

  const ingestText = document.getElementById("ingest_connect_text");
  if (ingestText?.textContent) {
    ingestText.textContent = translateString(ingestText.textContent);
  }
  const ingestSettings = document.getElementById("ingest_open_settings");
  if (ingestSettings?.textContent) {
    ingestSettings.textContent = translateString(ingestSettings.textContent);
  }

  const boot = document.getElementById("luxon-boot-loading");
  if (boot) {
    if (boot.getAttribute("aria-label")) {
      boot.setAttribute("aria-label", translateString(boot.getAttribute("aria-label")));
    }
    const title = boot.querySelector(".luxon-boot-loading__title");
    const sub = boot.querySelector(".luxon-boot-loading__sub");
    if (title?.textContent) title.textContent = translateString(title.textContent);
    if (sub?.textContent) sub.textContent = translateString(sub.textContent);
  }

  const guest = document.getElementById("luxon-guest-banner");
  if (guest) {
    const span = guest.querySelector("span");
    const btn = guest.querySelector("button");
    if (span?.textContent) span.textContent = translateString(span.textContent);
    if (btn?.textContent) btn.textContent = translateString(btn.textContent);
  }
}

/**
 * Walk `root` and translate visible text + common accessibility attributes.
 * Idempotent: already-translated nodes are left unchanged (no English key match).
 */
export function sweepDom(root) {
  if (getLocale() !== LOCALE_FIL) return;
  if (typeof document === "undefined" || !root) return;

  const tree = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node = tree.currentNode;
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentElement;
      if (parent && !_shouldSkipEl(parent)) _translateTextNode(node);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      _translateAttributes(node);
    }
    node = tree.nextNode();
  }
}

let _liveDispose = null;

/**
 * Install live DOM translation for Filipino locale: initial sweeps after mount
 * plus a debounced MutationObserver for dynamically rendered UI.
 * @returns {() => void} dispose
 */
function _bindLiveTranslation() {
  const run = () => {
    try {
      sweepDom(document.documentElement);
    } catch {
      /* sweep must never break the viewer */
    }
  };

  run();
  translateStaticBanners();
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(run);
  }
  const t1 = setTimeout(run, 120);
  const t2 = setTimeout(run, 600);
  const t3 = setTimeout(run, 2000);

  let debounce = null;
  const mo = new MutationObserver(() => {
    clearTimeout(debounce);
    debounce = setTimeout(run, 60);
  });
  if (document.body) {
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: _TRANSLATABLE_ATTRS,
    });
  }

  return () => {
    mo.disconnect();
    clearTimeout(debounce);
    clearTimeout(t1);
    clearTimeout(t2);
    clearTimeout(t3);
  };
}

export function installLiveTranslation() {
  if (typeof _liveDispose === "function") {
    _liveDispose();
    _liveDispose = null;
  }
  if (getLocale() !== LOCALE_FIL || typeof document === "undefined") {
    return () => {};
  }
  if (Object.keys(filDict()).length > 0) {
    _liveDispose = _bindLiveTranslation();
    return _liveDispose;
  }
  let disposed = false;
  let inner = () => {};
  void loadFilDict().then(() => {
    _resetFilCaches();
    if (!disposed) inner = _bindLiveTranslation();
  });
  _liveDispose = () => {
    disposed = true;
    inner();
  };
  return _liveDispose;
}

const STYLE_ID = "luxon-i18n-styles";
const CONTROL_CSS = `
  .luxon-lang {
    display: inline-flex;
    align-items: center;
    gap: 0.1rem;
    padding: 0.1rem 0.2rem;
    border: 1px solid var(--lux-border, #3a3f48);
    border-radius: 999px;
    background: var(--lux-surface-raised, #1f232b);
    color: var(--lux-text-2, #b9c1cc);
    line-height: 1;
    user-select: none;
  }
  .luxon-lang__icon {
    font-size: var(--lux-fs-xs, 0.8rem);
    padding: 0 0.1rem 0 0.2rem;
    opacity: 0.85;
    filter: grayscale(1);
  }
  .luxon-lang__btn {
    font-family: inherit;
    border: none;
    background: transparent;
    color: inherit;
    cursor: pointer;
    border-radius: 999px;
    min-width: 1.9rem;
    min-height: 1.5rem;
    font-weight: 600;
    font-size: var(--lux-fs-xs, 0.8rem);
    letter-spacing: 0.04em;
    transition: background-color var(--luxon-motion-fast, 0.12s) ease,
      color var(--luxon-motion-fast, 0.12s) ease;
  }
  .luxon-lang__btn:hover:not([aria-pressed="true"]) {
    background: rgba(74, 144, 226, 0.16);
    color: var(--lux-text, #e8eaed);
  }
  .luxon-lang__btn[aria-pressed="true"] {
    background: rgba(74, 144, 226, 0.28);
    color: var(--lux-text, #e8eaed);
    cursor: default;
  }
  .luxon-lang__btn:focus-visible {
    outline: 2px solid var(--lux-focus, #4a90e2);
    outline-offset: 1px;
  }
`;

function _ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CONTROL_CSS;
  (document.head || document.documentElement).appendChild(style);
}

/** Render the EN | FIL language toggle into `container`. */
export function mountLanguageToggle(container, opts = {}) {
  if (typeof document === "undefined") return null;
  if (!container || typeof container.appendChild !== "function") return null;
  _ensureStyles();

  const el = document.createElement("div");
  el.className = "luxon-lang";
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", tr("Language"));

  const icon = document.createElement("span");
  icon.className = "luxon-lang__icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "\u{1F310}";

  const btnEn = document.createElement("button");
  btnEn.type = "button";
  btnEn.className = "luxon-lang__btn";
  btnEn.dataset.locale = LOCALE_EN;
  btnEn.textContent = "EN";
  btnEn.title = tr("Switch to English");

  const btnFil = document.createElement("button");
  btnFil.type = "button";
  btnFil.className = "luxon-lang__btn";
  btnFil.dataset.locale = LOCALE_FIL;
  btnFil.textContent = "FIL";
  btnFil.title = tr("Switch to Filipino");

  el.append(icon, btnEn, btnFil);

  function refresh() {
    const cur = getLocale();
    btnEn.setAttribute("aria-pressed", cur === LOCALE_EN ? "true" : "false");
    btnFil.setAttribute("aria-pressed", cur === LOCALE_FIL ? "true" : "false");
  }

  function _switch(next) {
    if (next === getLocale()) return;
    setLocale(next);
    refresh();
    if (typeof opts.onSwitched === "function") {
      opts.onSwitched(next);
      return;
    }
    try {
      window.location.reload();
    } catch {
      /* jsdom */
    }
  }

  btnEn.addEventListener("click", () => _switch(LOCALE_EN));
  btnFil.addEventListener("click", () => _switch(LOCALE_FIL));

  const unsubscribe = onLocaleChange(refresh);
  refresh();

  if (opts.prepend && container.firstChild) {
    container.insertBefore(el, container.firstChild);
  } else {
    container.appendChild(el);
  }

  return {
    el,
    refresh,
    dispose() {
      unsubscribe();
      el.remove();
    },
  };
}

export default {
  STORAGE_KEY,
  LOCALES,
  LOCALE_EN,
  LOCALE_FIL,
  FIL,
  installFilDict,
  loadFilDict,
  getLocale,
  setLocale,
  onLocaleChange,
  tr,
  translateString,
  translateAnnouncement,
  trHtml,
  sweepDom,
  translateStaticBanners,
  installLiveTranslation,
  mountLanguageToggle,
};
