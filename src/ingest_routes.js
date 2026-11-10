/**
 * Add Files route chooser wiring (legacy #ingest_panel).
 *
 * Kept out of frozen main.js so we can extend routes (Vendor Catalog,
 * Factories, From SharePoint) without growing the god-file. Each button
 * opens an existing drawer toggle — no competing upload paths.
 */
import { openSharePointAddFilesRoute } from "./sharepoint_add_files_route.js";
import { pathwayButton } from "./pathway_button.js";

/**
 * @param {{
 *   document?: Document,
 *   getGatewayConfig: () => { configured?: boolean, gatewayUrl?: string },
 *   onSettingsChange: (fn: () => void) => unknown,
 * }} opts
 */
export function installIngestRouteChooser(opts) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) return { dispose() {} };

  const ingestPanel = doc.getElementById("ingest_panel");
  const ingestConnectStrip = doc.getElementById("ingest_connect_strip");
  const ingestConnectText = doc.getElementById("ingest_connect_text");

  if (ingestConnectStrip && ingestConnectText) {
    const refresh = () => {
      const cfg = opts.getGatewayConfig();
      if (!cfg.configured) {
        ingestConnectStrip.classList.remove("connected");
        ingestConnectText.textContent =
          "Sign in with Microsoft to pull SharePoint. Chat → Settings is IT-only if the portal is not connected.";
        if (!ingestConnectStrip.querySelector('[data-pathway="chat"]')) {
          ingestConnectStrip.appendChild(pathwayButton("Open Chat settings →", { id: "chat" }));
        }
      } else {
        ingestConnectStrip.classList.add("connected");
        ingestConnectStrip.querySelector('[data-pathway="chat"]')?.remove();
        try {
          const u = new URL(cfg.gatewayUrl);
          ingestConnectText.textContent = `Connected to ${u.host}. Upload routes are ready.`;
        } catch {
          ingestConnectText.textContent =
            "Connected, but Service URL looks invalid. Check settings.";
        }
      }
    };
    refresh();
    opts.onSettingsChange(refresh);
  }

  const openIngestRoute = (toggleId) => {
    if (ingestPanel) ingestPanel.classList.remove("visible");
    doc.getElementById(toggleId)?.click();
  };

  const wire = (id, onClick) => {
    const btn = doc.getElementById(id);
    if (!btn || btn.dataset.luxonWired) return;
    btn.dataset.luxonWired = "1";
    btn.addEventListener("click", onClick);
  };

  wire("ingest_open_settings", () => openSharePointAddFilesRoute(doc));
  wire("ingest_open_bids", () => openIngestRoute("toggle_bid_upload"));
  wire("ingest_open_sharepoint", () => openSharePointAddFilesRoute(doc));
  wire("ingest_open_archive", () => openIngestRoute("toggle_archive"));
  wire("ingest_open_vendor_catalog", () => openIngestRoute("toggle_vendor_catalog"));
  wire("ingest_open_factories", () => openIngestRoute("toggle_factories"));

  return { dispose() {} };
}
