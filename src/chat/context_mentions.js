/**
 * Phase 39 J2 — '@' Mentions circuit for the Chat '+' context menu.
 * Pins exact mark, sheet, deliverable pack, or vendor identifiers onto the
 * composer so Compass reads never guess from free-text subjects.
 */
import { tr } from "../i18n.js";
import { bidContext } from "../state/stores.js";

/**
 * Extract structured mention candidates from the active bid context.
 * @param {object|null} ctx
 * @returns {Array<{ kind: string, value: string, label: string }>}
 */
export function buildMentionsItems(ctx = bidContext.get()) {
  const c = ctx && typeof ctx === "object" ? ctx : {};
  const out = [];
  for (const m of Array.isArray(c.marks) ? c.marks : []) {
    const val = String(m || "").trim();
    if (val) out.push({ kind: "mark", value: val, label: `@${val}` });
  }
  for (const s of Array.isArray(c.sheets) ? c.sheets : []) {
    const val = String(s || "").trim();
    if (val) out.push({ kind: "sheet", value: val, label: `@${val}` });
  }
  for (const d of Array.isArray(c.deliverables) ? c.deliverables : []) {
    const val = String(d || "").trim();
    if (val) out.push({ kind: "deliverable_id", value: val, label: `@${val}` });
  }
  for (const v of Array.isArray(c.vendors) ? c.vendors : []) {
    const val = String(v || "").trim();
    if (val) out.push({ kind: "vendor", value: val, label: `@${val}` });
  }
  return out;
}

/**
 * Insert `@value` into `.llm-input` and merge structured `{ [kind]: value }`
 * into `inputEl.dataset.mentionContext`.
 * @param {HTMLTextAreaElement|HTMLInputElement|null} inputEl
 * @param {{ kind: string, value: string }} item
 */
export function insertMentionIntoInput(inputEl, item) {
  if (!inputEl || !item?.value) return;
  const token = `@${item.value}`;
  const cur = String(inputEl.value || "");
  if (cur.endsWith("@")) {
    inputEl.value = `${cur.slice(0, -1)}${token} `;
  } else {
    const sep = cur && !/\s$/.test(cur) ? " " : "";
    inputEl.value = `${cur}${sep}${token} `;
  }
  let pinned = {};
  try {
    pinned = JSON.parse(inputEl.dataset.mentionContext || "{}");
  } catch {
    pinned = {};
  }
  pinned[item.kind] = item.value;
  inputEl.dataset.mentionContext = JSON.stringify(pinned);
  inputEl.focus?.();
}

/**
 * Build the Mentions section inside the '+' context menu.
 * @param {{ doc: Document, inputEl: HTMLTextAreaElement|null, closeMenu: () => void }} opts
 * @returns {HTMLElement}
 */
export function renderMentionsSection({ doc, inputEl, closeMenu }) {
  const sec = doc.createElement("div");
  sec.className = "lux-ctx-section";
  sec.dataset.contextSection = "mentions";
  const heading = doc.createElement("div");
  heading.className = "lux-ctx-section-title";
  heading.textContent = tr("Mentions");
  sec.appendChild(heading);

  const items = buildMentionsItems();
  for (const item of items) {
    const mBtn = doc.createElement("button");
    mBtn.type = "button";
    mBtn.className = "lux-ctx-item";
    mBtn.dataset.contextMention = `${item.kind}:${item.value}`;
    mBtn.textContent = item.label;
    mBtn.addEventListener("click", () => {
      insertMentionIntoInput(inputEl, item);
      closeMenu();
    });
    sec.appendChild(mBtn);
  }
  return sec;
}
