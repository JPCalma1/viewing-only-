/**
 * Phase 39 J4 — Scene Pick & Human Field-Event Retest circuit for the Chat '+' menu.
 * Attaches the active 3D/PDF picked entity into the composer and lets a named person
 * prefill a retest confirmation for open FE-* rows without auto-submitting.
 */
import { tr } from "../i18n.js";
import { bidContext } from "../state/stores.js";

/**
 * Build the Scene / Retest section inside the '+' context menu.
 * @param {{ doc: Document, inputEl: HTMLTextAreaElement|null, closeMenu: () => void }} opts
 * @returns {HTMLElement}
 */
export function renderSceneRetestSection({ doc, inputEl, closeMenu }) {
  const sec = doc.createElement("div");
  sec.className = "lux-ctx-section";
  sec.dataset.contextSection = "scene";
  const heading = doc.createElement("div");
  heading.className = "lux-ctx-section-title";
  heading.textContent = tr("Scene & Retest");
  sec.appendChild(heading);

  const ctx = bidContext.get() || {};
  const entityId = String(ctx.pickedEntityGlobalId || ctx.pickedEntityId || "").trim();
  const sceneId = String(ctx.activeSceneId || "").trim();

  const pickBtn = doc.createElement("button");
  pickBtn.type = "button";
  pickBtn.className = "lux-ctx-item";
  pickBtn.dataset.contextScene = "pick";
  pickBtn.textContent = tr("Attach picked scene entity");
  pickBtn.addEventListener("click", () => {
    if (inputEl) {
      const ref = entityId ? `[entity:${entityId}]` : "[entity:none]";
      const sc = sceneId ? ` (${sceneId})` : "";
      const cur = String(inputEl.value || "");
      const sep = cur && !/\s$/.test(cur) ? " " : "";
      inputEl.value = `${cur}${sep}${ref}${sc} `;
      inputEl.focus?.();
    }
    closeMenu();
  });
  sec.appendChild(pickBtn);

  const retests = Array.isArray(ctx.awaitingRetest) ? ctx.awaitingRetest : [];
  for (const fe of retests) {
    const id = String(fe?.id || "").trim();
    if (!id) continue;
    const summary = String(fe?.summary || "").trim();
    for (const verdict of ["works", "still_broken"]) {
      const rBtn = doc.createElement("button");
      rBtn.type = "button";
      rBtn.className = "lux-ctx-item";
      rBtn.dataset.contextRetest = `${id}:${verdict}`;
      rBtn.textContent =
        verdict === "works"
          ? `${tr("Retest works")}: ${id}`
          : `${tr("Still broken")}: ${id}`;
      rBtn.addEventListener("click", () => {
        if (inputEl) {
          inputEl.value = `[retest ${id}: ${verdict}] ${summary}`.trim();
          inputEl.focus?.();
        }
        closeMenu();
      });
      sec.appendChild(rBtn);
    }
  }
  return sec;
}
