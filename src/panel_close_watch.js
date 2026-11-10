/**
 * Attach Close (×) to every legacy drawer panel + install stacking CSS.
 * Kept out of frozen drawer.js / spine_shell.js.
 */

import { ensurePanelCloseChrome } from "./panel_dismiss.js";
import { installPanelStackingStyles } from "./panel_stacking.js";

/**
 * @param {Document} [doc]
 * @returns {{ dispose: () => void }}
 */
export function watchPanelsForClose(doc = typeof document !== "undefined" ? document : null) {
  if (!doc) return { dispose() {} };
  installPanelStackingStyles(doc);

  const apply = () => {
    const host = doc.getElementById("luxon_legacy_panels");
    const roots = [];
    if (host) roots.push(host);
    // Spine-rehosted panels leave the host — still need ×.
    for (const el of doc.querySelectorAll(".spine-rehosted")) {
      if (el instanceof HTMLElement) roots.push(el);
    }
    for (const root of roots) {
      if (root.id && root.id.endsWith("_panel")) {
        ensurePanelCloseChrome(root);
        continue;
      }
      for (const el of root.querySelectorAll("[id$='_panel']")) {
        if (el instanceof HTMLElement) ensurePanelCloseChrome(el);
      }
    }
    // Common floating panels that may sit outside the host id pattern.
    for (const id of ["help_panel", "side_panel", "chat_panel", "bid_panel"]) {
      const el = doc.getElementById(id);
      if (el) ensurePanelCloseChrome(el);
    }
  };

  apply();
  const mo =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver(() => apply())
      : null;
  const host = doc.getElementById("luxon_legacy_panels");
  const shell = doc.querySelector(".luxon-shell-root");
  mo?.observe?.(host || doc.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  if (shell && shell !== host) {
    mo?.observe?.(shell, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  return {
    dispose() {
      mo?.disconnect?.();
    },
  };
}
