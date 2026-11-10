/**
 * Drawer mount for Reuse Galaxy — kept out of reuseGalaxy.js (frozen ceiling).
 * Show/hide is owned by CSS `.visible`; never set inline display:flex.
 */

import {
  mountReuseGalaxy,
  parseReuseCatalogueCsv,
  renderPartAssemblyStrip,
  renderReuseGalaxy,
  summarizeAssemblyCatalogue,
  summarizePartVendorOptions,
} from "./reuseGalaxy.js";
import { fetchWithDeadline } from "../fetch_deadline.js";

function el(tag) {
  return document.createElement(tag);
}

async function fetchCsvRows(csvUrl) {
  const url = String(csvUrl || "").trim();
  if (!url) return [];
  try {
    const r = await fetchWithDeadline(url, { mode: "cors", cache: "no-store" });
    if (!r.ok) return [];
    return parseReuseCatalogueCsv(await r.text()).rows;
  } catch {
    return [];
  }
}

/**
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLElement} opts.toggleBtn
 * @param {() => string} opts.getReuseCatalogueUrl
 */
export function mountReuseGalaxyPanel({
  panelEl,
  toggleBtn,
  getReuseCatalogueUrl,
  getPartVendorUrl,
  getAssemblyCatalogueUrl,
}) {
  if (!panelEl || !toggleBtn) return { dispose: () => {} };

  let innerHost = null;
  let intelHost = null;
  let lastUrl = "";
  let lastIntelKey = "";
  let mountHandle = null;

  const publishExplore = (ifcType) => {
    if (typeof window === "undefined") return;
    try {
      window.eventBus?.publish?.("reuse:explored", {
        ifcType: String(ifcType || ""),
        source: "reuse_galaxy",
        at: Date.now(),
      });
    } catch {
      /* telemetry publish is best-effort */
    }
  };

  toggleBtn.addEventListener("click", () => {
    const willBeVisible = !panelEl.classList.contains("visible");
    panelEl.classList.toggle("visible");
    if (!willBeVisible) {
      try {
        panelEl.style.removeProperty("display");
      } catch {
        panelEl.style.display = "";
      }
    }
    if (willBeVisible) void loadIfNeeded();
  });

  function ensureHosts() {
    if (innerHost) return;
    panelEl.innerHTML = "";
    innerHost = el("div");
    innerHost.style.flex = "1";
    innerHost.style.minHeight = "0";
    intelHost = el("div");
    panelEl.style.flexDirection = "column";
    panelEl.appendChild(innerHost);
    panelEl.appendChild(intelHost);
  }

  async function updateIntel() {
    if (!intelHost) return;
    const pvUrl = (typeof getPartVendorUrl === "function" && getPartVendorUrl()) || "";
    const asmUrl =
      (typeof getAssemblyCatalogueUrl === "function" && getAssemblyCatalogueUrl()) || "";
    const key = `${pvUrl}|${asmUrl}`;
    if (key === lastIntelKey) return;
    lastIntelKey = key;
    if (!pvUrl && !asmUrl) {
      intelHost.innerHTML = "";
      return;
    }
    const [pvRows, asmRows] = await Promise.all([
      fetchCsvRows(pvUrl),
      fetchCsvRows(asmUrl),
    ]);
    renderPartAssemblyStrip(intelHost, {
      partVendor: summarizePartVendorOptions(pvRows),
      assembly: summarizeAssemblyCatalogue(asmRows),
    });
  }

  async function loadIfNeeded() {
    const url = (typeof getReuseCatalogueUrl === "function" && getReuseCatalogueUrl()) || "";
    ensureHosts();
    if (!url) {
      renderReuseGalaxy(innerHost, [], {
        emptyText: "Open a published bid to load the reuse galaxy.",
      });
      void updateIntel();
      return;
    }
    if (url !== lastUrl || !mountHandle) {
      lastUrl = url;
      mountHandle?.dispose?.();
      mountHandle = mountReuseGalaxy(innerHost, url, { onExplore: publishExplore });
    }
    void updateIntel();
  }

  return {
    refresh: () => {
      lastUrl = "";
      lastIntelKey = "";
      if (panelEl.classList.contains("visible")) void loadIfNeeded();
    },
    dispose: () => {
      mountHandle?.dispose?.();
      panelEl.innerHTML = "";
    },
  };
}
