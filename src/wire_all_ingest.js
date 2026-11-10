/**
 * Thin main.js wiring for All-Ingest + verify-receipts sign callback.
 * Keeps the frozen god-file from growing.
 */

import { tr } from "./i18n.js";

/**
 * @param {HTMLElement|null|undefined} region
 * @param {{
 *   eventBus?: object,
 *   host?: object,
 *   signDownload?: (spacesKey: string) => Promise<string>,
 * }} [opts]
 */
export function wireAllIngestPanel(region, opts = {}) {
  let disposed = false;
  let panel;
  let loading = false;
  async function load() {
    if (disposed || loading || !region) return;
    loading = true;
    try {
      const { mountAllIngestPanel } = await import("./all_ingest_panel.js");
      if (disposed) return;
      region.replaceChildren();
      panel = mountAllIngestPanel(region, {
        eventBus: opts.eventBus,
        host: opts.host,
        onSignDownload: opts.signDownload,
      });
    } catch (err) {
      if (disposed) return;
      const retry = region.ownerDocument.createElement("button");
      retry.type = "button";
      retry.className = "panel-quick-btn";
      retry.textContent = tr("Try again");
      retry.onclick = load;
      region.replaceChildren(tr("Could not load File Ingestion."), " ", retry);
    } finally {
      loading = false;
    }
  }
  void load();
  return {
    id: "all-ingest-tracker",
    title: tr("All ingest"),
    dispose() { disposed = true; panel?.dispose(); },
  };
}
