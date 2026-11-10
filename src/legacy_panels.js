/**
 * Legacy drawer panels live under ``#luxon_legacy_panels``. Keep dismiss /
 * tab behavior registry-free so new panels (vendor_self_register, factories,
 * …) cannot be omitted from a hardcoded list again.
 *
 * A stage change used to dismiss from ``state/stores.js``. The store no longer
 * touches the DOM. This module, which ``main.js`` already loads, subscribes
 * to the stage atom and hides open flyouts. Bus event names are unchanged.
 */
import { activeStage } from "./state/stores.js";

/**
 * Hide open floating legacy panels. Skips spine-rehosted panels (stage content)
 * so Versions-in-Bring-in is not ripped out when Menu opens.
 * @param {ParentNode|Document|null|undefined} [root]
 * @returns {number}
 */
export function dismissVisibleLegacyPanels(root) {
  const doc = root && "getElementById" in root ? root : document;
  const host = doc.getElementById?.("luxon_legacy_panels");
  if (!host) return 0;
  let n = 0;
  for (const el of host.querySelectorAll(".visible")) {
    if (!(el instanceof HTMLElement)) continue;
    if (el.classList.contains("spine-rehosted")) continue;
    if (el.closest?.(".spine-rehosted")) continue;
    el.classList.remove("visible");
    n += 1;
  }
  return n;
}

/**
 * @param {ParentNode|Document|null|undefined} [root]
 * @returns {HTMLElement[]}
 */
export function listLegacyPanelElements(root) {
  const doc = root && "getElementById" in root ? root : document;
  const host = doc.getElementById?.("luxon_legacy_panels");
  if (!host) return [];
  return [...host.children].filter(
    (el) => el instanceof HTMLElement && /_panel$/.test(el.id || ""),
  );
}

let _stageSeen = String(activeStage.get() ?? "");
activeStage.subscribe((next) => {
  const stage = String(next ?? "");
  if (!stage || stage === _stageSeen) return;
  _stageSeen = stage;
  try {
    dismissVisibleLegacyPanels();
  } catch {
    /* best-effort */
  }
});
