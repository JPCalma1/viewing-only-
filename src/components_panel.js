/**
 * STEP library panel — Luxon Component Ontology Phase B
 * (see ``app/docs/LUXON_COMPONENT_ONTOLOGY.md``).
 *
 * Reads the bid's ``components.csv`` (one row per known component,
 * joined across BOQ × scope × document_control × costing hints) and
 * renders it as a single axonometric table so the reviewer sees every
 * layer of every component at once: identity, drawing, 3D entity,
 * fabrication file, history rate, maturity stage.
 *
 * The "maturity funnel" header at the top of the panel is the bid's
 * progress meter:
 *
 *     boq-only → quantified → costed → coordinated → fabrication-ready
 *
 * A row whose controlling drawing is superseded / needs_review is
 * highlighted so the reviewer can refresh the link before pricing.
 *
 * Data flow: pure GET on the public URL the manifest advertises at
 * ``viewer.outputArtifacts.componentsCsv``. No gateway call — the file
 * is read-only and rendered client-side, identical to how the BOQ and
 * Scope previews work in main.js.
 */

import { onSettingsChange } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { friendlyErrorLine } from "./error_messages.js";
import { paintFailStatus } from "./status_pathway.js";
import * as eventBus from "./event_bus.js";
import { renderProductionSchedule } from "./production_schedule_view.js";
import {
  applyCommandBindToScheduleRows,
  fetchCommandBindPayload,
} from "./schedule_command_bind.js";
import { parseBidPrefixForViewer } from "./versions_bid_helpers.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { parseDelimited } from "./lib/csv.js";
import { loadCatalogue } from "./workspace/catalogue_source.js";
import { mountImageBank } from "./image_bank_panel.js";
import { mountAcrossProjectsBank } from "./across_projects_bank.js";
import { mountLeedCoverageStrip } from "./leed_coverage_strip.js";
import { attachClimbStrip } from "./climb_strip.js";
import { paintClimbBlockerFace } from "./climb_blocker_face.js";
import { mountLeedPartsFilter } from "./leed_parts_filter.js";
import {
  countByStage,
  renderFunnelHeader,
  renderTable,
} from "./components_table_view.js";
import { tr } from "./i18n.js";
import { refreshCatchJoinOn } from "./tuesday_rail_catch_join.js";
import { pathwayButton } from "./pathway_button.js";
import { mountStepHandoffStrip } from "./step_handoff.js";
import { mountPatternClimbStrip } from "./pattern_climb_handoff.js";
import {
  bidContext,
  bidHasOpenable,
  dfmaState,
  setPartsBankPartTypes,
} from "./state/stores.js";
import { isSosPatternGreen } from "./sos_doctrine.js";
import { markStepLibraryVisited } from "./day_one_parts_evidence.js";
import {
  STEP_LIBRARY_PURPOSE,
  STEP_NOT_RCD_FACE,
  renderStepLibraryGuidance,
  mountPartsBankDepositHowTo,
} from "./step_library_guidance.js";
import { bidIsOpened } from "./runtime_waiting_on.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import {
  readOwnerGltfDecomposeStatus,
  readOwnerGltfFiles,
} from "./primary_gltf_open.js";
import { mountOwnerStepLibrary } from "./owner_step_library_view.js";
import {
  siblingCsvUrl,
  fetchCsvRows,
  stepAtomsFrom,
  paintStepAtomsHonestyLine,
} from "./step_atoms_honesty_face.js";

/**
 * Mount the Components panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl   The #components_panel div.
 * @param {HTMLElement} opts.toggleBtn The toolbar button that opens it.
 * @param {() => string} opts.getComponentsUrl   Resolves to the
 *        public HTTPS URL of components.csv from the current
 *        manifest's viewer.outputArtifacts.componentsCsv. Returns
 *        empty string when no manifest is loaded.
 * @param {(row: object) => void} [opts.onRowSelect]   Optional row
 *        click handler (Phase B+: highlight the IFC entity in the
 *        viewer scene by ifc_global_id).
 * @param {() => void} [opts.onOpenDocs]
 * @param {() => void} [opts.onOpenVersions]
 * @param {() => void} [opts.onOpenEa]
 * @param {(prompt?: string) => void} [opts.onAskChat]
 */

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  return node;
}

export function mountComponentsPanel({
  panelEl,
  toggleBtn,
  getComponentsUrl,
  getProductionScheduleUrl,
  onOpenDocs,
  onOpenVersions,
  onOpenEa,
  onAskChat,
  onRowSelect,
  onAddToTray,
  // Image Bank (the "Images" tab) — the visual sibling of the parts bank, fed
  // by the SAME workspace. All optional: when unwired the tab still renders and
  // guides the operator to connect a workspace.
  discoverImages,
  resolveThumb,
  onOpenImagePicker,
  onUseImageInBuild,
  notify,
}) {
  if (!panelEl || !toggleBtn) return { dispose: () => {} };

  // One-time DOM scaffold. Re-renders only update the inner regions.
  panelEl.innerHTML = "";
  const header = el("div", { cls: "components-header" });
  header.appendChild(el("h4", { text: tr("STEP library") }));
  const subtitle = el("div", {
    cls: "components-subtitle",
    text: `${tr(STEP_LIBRARY_PURPOSE)} ${tr(STEP_NOT_RCD_FACE)}`,
  });
  panelEl.appendChild(header);
  panelEl.appendChild(subtitle);
  const disposeDeposit = mountPartsBankDepositHowTo(panelEl, {
    onMintCheckAgain: () => {
      refreshOwnerStepBank();
    },
  });
  const onmPath = el("div", { cls: "components-onm-path" });
  let patternGreen = false;
  try { patternGreen = isSosPatternGreen(dfmaState.get()?.sosLadder); } catch { /* store optional */ }
  // Deposit strip owns continue-climb to Platform Command after types exist.
  // A second yellow here bounced Open + empty parts (Understand ↔ Issue).
  onmPath.appendChild(
    pathwayButton(tr("Open Loop Monitor →"), { id: "loop_monitor" }, {
      quiet: true,
    }),
  );
  onmPath.appendChild(pathwayButton(
    patternGreen ? tr("Open the naming list (ONM) →") : tr("Finish pattern first → Loop Monitor"),
    { id: patternGreen ? "onm" : "loop_monitor" },
    { quiet: true },
  ));
  panelEl.appendChild(onmPath);
  mountPatternClimbStrip(panelEl, { current: "components" });
  mountStepHandoffStrip(panelEl, { current: "components" });
  // Harness map S4: the bid's climb note (first blocker + seeds) on the
  // library face — refreshed whenever the bid context changes.
  const climbStrip = attachClimbStrip({
    host: panelEl,
    getPrefix: () => String(bidContext.get?.()?.prefix || ""),
    onNote: (note) => paintClimbBlockerFace(panelEl, note, { currentPanelId: "components" }),
  });
  climbStrip.refresh();

  const noteStepVisit = () => {
    try {
      markStepLibraryVisited(bidContext.get?.() || null);
    } catch {
      /* store optional */
    }
  };

  // Four banks, one surface: This bid | Library growth | LEED | Images.
  // Tab strip keeps the drawer surface budget flat — no new panel id.
  const tabs = el("div", { cls: "components-tabs", attrs: { role: "tablist" } });
  const partsTab = el("button", {
    cls: "components-tab is-active",
    text: tr("This bid"),
    attrs: { type: "button", role: "tab", "aria-selected": "true", "data-tab": "parts" },
  });
  const acrossTab = el("button", {
    cls: "components-tab",
    text: tr("Library growth"),
    attrs: {
      type: "button",
      role: "tab",
      "aria-selected": "false",
      "data-tab": "across",
      title: tr("Geometry types that recur across published bids (not vendor SKUs)."),
    },
  });
  const leedTab = el("button", {
    cls: "components-tab",
    text: tr("LEED"),
    attrs: {
      type: "button",
      role: "tab",
      "aria-selected": "false",
      "data-tab": "leed",
      title: tr("LEED / WELL material evidence coverage for this bid’s parts."),
    },
  });
  const imagesTab = el("button", {
    cls: "components-tab",
    text: tr("Images"),
    attrs: { type: "button", role: "tab", "aria-selected": "false", "data-tab": "images" },
  });
  tabs.append(partsTab, acrossTab, leedTab, imagesTab);
  panelEl.appendChild(tabs);

  const partsView = el("div", { cls: "components-view components-view-parts" });
  const acrossView = el("div", { cls: "components-view components-view-across" });
  acrossView.hidden = true;
  const leedView = el("div", { cls: "components-view components-view-leed" });
  leedView.hidden = true;
  const imagesView = el("div", { cls: "components-view components-view-images" });
  imagesView.hidden = true;
  panelEl.appendChild(partsView);
  panelEl.appendChild(acrossView);
  panelEl.appendChild(leedView);
  panelEl.appendChild(imagesView);

  const quickActions = el("div", { cls: "panel-quick-actions" });
  const mkBtn = (label, onClick) => {
    if (typeof onClick !== "function") return;
    const btn = el("button", { cls: "panel-quick-btn", text: label });
    btn.type = "button";
    btn.addEventListener("click", onClick);
    quickActions.appendChild(btn);
  };
  mkBtn("Open Docs", onOpenDocs);
  mkBtn("Run Governance", onOpenEa);
  mkBtn(
    "Ask AI",
    onAskChat
      ? () =>
          onAskChat(
            "Which BOQ lines are still pointing to drawings that were replaced?",
          )
      : null,
  );
  mkBtn("Open Versions →", onOpenVersions);
  partsView.appendChild(quickActions);

  const status = el("div", {
    cls: "components-status",
    text: "Loads when a published bid is open.",
  });
  partsView.appendChild(status);

  const funnelHost = el("div", { cls: "components-funnel-host" });
  partsView.appendChild(funnelHost);

  const ownerStepHost = el("div", { cls: "components-owner-step-host" });
  partsView.appendChild(ownerStepHost);

  const leedFilterHost = el("div", { cls: "components-leed-filter-host" });
  partsView.appendChild(leedFilterHost);

  const tableHost = el("div", { cls: "components-table-host" });
  partsView.appendChild(tableHost);

  let ownerStepHandle = null;

  // "Fabrication order" sub-view: the same bid's fabrication-ready
  // components, sequenced + batched for the shop (production_schedule.csv).
  // Hidden until the operator opens it; lazy-loaded on first open.
  const scheduleHost = el("div", { cls: "components-schedule-host" });
  scheduleHost.hidden = true;
  partsView.appendChild(scheduleHost);
  let scheduleLoaded = false;

  let allRows = [];
  let activeStageFilter = "";
  // Track the cached row-array identity (not the URL): the shared catalogue
  // cache hands back a NEW array after a manifest re-load, so comparing
  // identity both skips redundant re-renders AND picks up a bid re-run.
  let lastRowsRef = null;

  const leedFilter = mountLeedPartsFilter({
    host: leedFilterHost,
    onChange: () => {
      if (allRows.length) refreshTable();
    },
  });

  function refreshTable() {
    let green = false;
    try {
      green = isSosPatternGreen(dfmaState.get()?.sosLadder);
    } catch {
      green = false;
    }
    patternGreen = green;
    // LEED filter is BOQ-table chrome — hide until components exist so a
    // loaded owner STEP glTF does not look like an empty "All parts" bank.
    leedFilterHost.hidden = allRows.length === 0;
    const rows = leedFilter.filterRows(allRows);
    renderTable(tableHost, rows, {
      stageFilter: activeStageFilter,
      onRowClick: onRowSelect,
      onAddToTray,
      patternGreen: green,
      // Cross-bank link: a row whose controlling drawing has reference imagery
      // gets a badge that opens the Images tab filtered to that drawing.
      imagesForDoc: (docId) => (imageBank ? imageBank.imagesForDoc(docId) : []),
      onOpenImages: (docId) => {
        showTab("images");
        ensureImageBank().focusDoc(docId);
      },
      emptyLeedFilter: allRows.length ? leedFilter.getMode() || "" : "",
    });
  }

  function applyFunnelFiltering() {
    funnelHost.querySelectorAll("button[data-stage]").forEach((btn) => {
      btn.classList.toggle(
        "is-active-filter",
        btn.dataset.stage === activeStageFilter,
      );
      // Bind the click handler exactly once per button element. Without
      // this guard every reload (and every filter click, which re-invokes
      // applyFunnelFiltering) stacked another listener on the same button.
      if (btn.dataset.funnelBound !== "1") {
        btn.dataset.funnelBound = "1";
        btn.addEventListener("click", () => {
          activeStageFilter =
            activeStageFilter === btn.dataset.stage ? "" : btn.dataset.stage;
          applyFunnelFiltering();
          refreshTable();
        });
      }
    });
  }

  function refreshOwnerStepBank() {
    const files = readOwnerGltfFiles(getOpenManifest());
    try {
      ownerStepHandle?.dispose?.();
    } catch {
      /* ignore */
    }
    ownerStepHandle = null;
    ownerStepHost.replaceChildren();
    if (!files.length) return files;
    ownerStepHandle = mountOwnerStepLibrary(ownerStepHost, {
      files,
      decomposeStatus: readOwnerGltfDecomposeStatus(getOpenManifest()),
      getViewer: () => window.__luxon_viewer__,
      setStatus: (s) => {
        try {
          status.textContent = s;
        } catch {
          /* ignore */
        }
      },
    });
    return files;
  }

  function _guidanceOpts() {
    let opened = false;
    let hasOpenable = false;
    try {
      opened = bidIsOpened(bidContext.get?.() || null);
    } catch {
      opened = false;
    }
    try {
      hasOpenable = Boolean(bidHasOpenable.get?.());
    } catch {
      hasOpenable = false;
    }
    return { hasOpenable, opened };
  }

  async function refreshCatch() {
    let pfx = "";
    try {
      pfx = String(bidContext.get?.()?.prefix || "").trim();
    } catch {
      pfx = "";
    }
    return refreshCatchJoinOn(status.parentElement || panelEl, pfx, {
      id: "luxon-components-catch-join",
      role: "components-catch-join",
    });
  }

  async function loadPartsCatalogue() {
    const ownerFiles = refreshOwnerStepBank();
    const url = (getComponentsUrl && getComponentsUrl()) || "";
    if (!url) {
      allRows = [];
      lastRowsRef = null;
      funnelHost.innerHTML = "";
      leedFilterHost.hidden = true;
      if (ownerFiles.length) {
        status.textContent = tr(
          "STEP geometry bank above · BOQ / LEED table empty until Hotel BOQ mints",
        );
        renderStepLibraryGuidance(tableHost, "not_ready", _guidanceOpts());
        return;
      }
      status.textContent = tr("Open a published bid to load components.");
      renderStepLibraryGuidance(tableHost, "no_url", _guidanceOpts());
      return;
    }
    status.textContent = `Loading components…`;
    try {
      // Shared loader: one fetch + parse per URL, deduped with the parts-bank
      // reuse bridge. Returns the same array reference while warm, so identity
      // tells us whether a re-render is actually needed.
      const { rows, total, truncated } = await loadCatalogue(url);
      if (rows === lastRowsRef && allRows.length && ownerStepHandle) {
        return;
      }
      lastRowsRef = rows;
      // Defensive copy: the panel sorts/filters its working set, and the cached
      // array is shared with the parts-bank bridge.
      allRows = rows.slice();
      if (!allRows.length) {
        funnelHost.innerHTML = "";
        leedFilterHost.hidden = true;
        if (ownerFiles.length) {
          status.textContent = tr(
            "STEP geometry bank above · BOQ / LEED table empty until Hotel BOQ mints",
          );
          renderStepLibraryGuidance(tableHost, "not_ready", _guidanceOpts());
          return;
        }
        status.textContent = tr("No parts on this snapshot yet");
        renderStepLibraryGuidance(tableHost, "not_ready", _guidanceOpts());
        paintStepAtomsHonestyLine(funnelHost, stepAtomsFrom({}), { tr, pathwayButton });
        return;
      }
      leedFilterHost.hidden = false;
      setPartsBankPartTypes(allRows.length || ownerFiles.length);
      status.textContent = truncated
        ? `Showing first ${allRows.length} of ${total} components.`
        : `${allRows.length} component${allRows.length === 1 ? "" : "s"} loaded.` +
          (ownerFiles.length
            ? ` · ${ownerFiles.length} STEP file(s) above`
            : "");
      const summary = countByStage(allRows);
      renderFunnelHeader(funnelHost, summary, { onOpenDocs });
      const partRows = await fetchCsvRows(siblingCsvUrl(url, "part_index.csv"));
      if (partRows.length) setPartsBankPartTypes(partRows.length);
      const planRows = await fetchCsvRows(siblingCsvUrl(url, "plan_index.csv"));
      paintStepAtomsHonestyLine(
        funnelHost,
        stepAtomsFrom({
          componentRows: allRows,
          partRows,
          planRows,
          ownerFileCount: ownerFiles.length,
        }),
        { tr, pathwayButton },
      );
      applyFunnelFiltering();
      void leedFilter.refresh().then(() => refreshTable());
      refreshTable();
    } catch (e) {
      // 404 is the "feature not yet on this publish" path -- the next publish
      // run will populate the file. Don't surface as an error; just guide.
      allRows = [];
      lastRowsRef = null;
      funnelHost.innerHTML = "";
      leedFilterHost.hidden = true;
      if (e && e.status === 404) {
        if (ownerFiles.length) {
          status.textContent = tr(
            "STEP geometry bank above · BOQ / LEED table empty until Hotel BOQ mints",
          );
          renderStepLibraryGuidance(tableHost, "not_ready", _guidanceOpts());
        } else {
          status.textContent = tr("No parts on this snapshot yet");
          renderStepLibraryGuidance(tableHost, "not_ready", _guidanceOpts());
        }
      } else {
        const errLine = paintFailStatus(status, tr("Could not load components"), e);
        renderStepLibraryGuidance(tableHost, "error", {
          errorLine: errLine,
          ..._guidanceOpts(),
        });
      }
    }
  }

  async function loadIfNeeded() {
    await loadPartsCatalogue();
    await refreshCatch();
  }

  async function loadSchedule() {
    const url = (getProductionScheduleUrl && getProductionScheduleUrl()) || "";
    if (!url) {
      renderProductionSchedule(scheduleHost, [], {
        emptyText: "Open a published bid to load the fabrication order.",
      });
      return;
    }
    renderProductionSchedule(scheduleHost, [], { loading: true });
    try {
      const r = await fetchWithDeadline(url, { mode: "cors", cache: "no-store" });
      if (!r.ok) {
        // 404 = this publish predates the schedule artifact; guide, don't error.
        renderProductionSchedule(scheduleHost, [], {
          emptyText:
            r.status === 404
              ? "No fabrication order on this snapshot yet. Re-publish to populate it."
              : "",
          error:
            r.status === 404
              ? undefined
              : friendlyErrorLine(`HTTP ${r.status}`, { action: "loading fabrication order" }),
        });
        return;
      }
      const text = await r.text();
      const parsed = parseDelimited(text);
      let rows = parsed.rows;
      try {
        const prefix = selectBidPrefix();
        const parsedPrefix = parseBidPrefixForViewer(prefix);
        if (parsedPrefix?.project) {
          const payload = await fetchCommandBindPayload(parsedPrefix.project);
          const prefixNow = selectBidPrefix();
          if (prefixNow === prefix) {
            rows = applyCommandBindToScheduleRows(rows, payload, parsedPrefix.bid);
          }
        }
      } catch {
        rows = parsed.rows;
      }
      renderProductionSchedule(scheduleHost, rows, {});
      scheduleLoaded = true;
    } catch (e) {
      renderProductionSchedule(scheduleHost, [], {
        error: friendlyErrorLine(e, { action: "loading fabrication order" }),
      });
    }
  }

  // The Fabrication order toggle only appears when a resolver is wired.
  let fabBtn = null;
  if (typeof getProductionScheduleUrl === "function") {
    fabBtn = el("button", {
      cls: "panel-quick-btn",
      text: "Fabrication order",
      title: "Show the batched, install-pulled production order for this bid.",
    });
    fabBtn.type = "button";
    fabBtn.addEventListener("click", () => {
      const show = scheduleHost.hidden;
      scheduleHost.hidden = !show;
      fabBtn.classList.toggle("is-active-filter", show);
      if (show && !scheduleLoaded) void loadSchedule();
    });
    quickActions.appendChild(fabBtn);
  }

  // U3-b — Issue stage "Fabrication order" deep-link; LEED tab via view:"leed".
  eventBus.subscribe("request:open_panel", (p) => {
    if (String(p?.id || p?.panel || "") !== "components") return;
    const view = String(p?.view || "");
    if (view === "schedule") {
      setTimeout(() => {
        showTab("parts");
        scheduleHost.hidden = false;
        fabBtn?.classList.add("is-active-filter");
        if (!scheduleLoaded) void loadSchedule();
      }, 120);
      return;
    }
    if (view === "leed") {
      setTimeout(() => showTab("leed"), 120);
      return;
    }
    const leedMode = String(p?.leedFilter || "");
    if (leedMode === "met" || leedMode === "gaps") {
      setTimeout(() => {
        showTab("parts");
        void leedFilter.refresh().then(() => leedFilter.setMode(leedMode));
      }, 120);
    }
  });

  // ---- Image Bank ("Images" tab) ---------------------------------------
  // Lazily mounted the first time the Images tab is shown, so the parts table
  // path pays nothing for it. The Image Bank talks to the SAME workspace the
  // parts-bank reuse bridge uses (callbacks threaded from main.js).
  let imageBank = null;
  // Across-projects bank — same lazy pattern; gateway read, not CSV.
  let acrossBank = null;
  let leedBank = null;
  let activeTab = "parts";
  // S12 gap-2 — workspace events mark the bank stale so the next Images-tab
  // view re-crawls instead of serving the first-load snapshot forever.
  let imagesStale = false;

  function ensureImageBank() {
    if (imageBank) return imageBank;
    imageBank = mountImageBank({
      host: imagesView,
      discoverImages,
      resolveThumb,
      onOpenPicker: onOpenImagePicker,
      onUseInBuild: onUseImageInBuild,
      onCite: (chip) => {
        if (typeof onAskChat === "function") {
          onAskChat(`Please factor in this reference image: ${chip.token}`);
        }
      },
      // S12 gap-2 — outward cross-bank link: image → its controlling drawing.
      // Routed over the bus so the spine-aware opener picks the right stage.
      // U3-a: the docId rides along so Document Control lands on (and
      // reveals, if filtered out as Replaced) that exact revision row.
      onOpenDoc: (docId) => {
        try {
          eventBus.publish("request:open_panel", {
            id: "docs",
            docId: String(docId || ""),
          });
        } catch {
          /* deep-link is best-effort */
        }
      },
      // When the bank's contents change, repaint the parts table so its
      // image-pairing badges reflect what's actually in the Image Bank.
      onChange: () => {
        if (allRows.length) refreshTable();
      },
      notify,
    });
    return imageBank;
  }

  function ensureAcrossBank() {
    if (acrossBank) return acrossBank;
    acrossBank = mountAcrossProjectsBank({ host: acrossView });
    return acrossBank;
  }

  function ensureLeedBank() {
    if (leedBank) return leedBank;
    leedBank = mountLeedCoverageStrip({ host: leedView });
    return leedBank;
  }

  function showImagesFresh() {
    const bank = ensureImageBank();
    if (imagesStale) {
      imagesStale = false;
      void bank.refresh();
    } else {
      bank.ensureLoaded();
    }
  }

  // S12 gap-2 — the bank is WORKSPACE-scoped: a new connect or a fresh pull
  // can add/supersede reference imagery, so those pulses refresh the grid
  // (immediately when the Images tab is in front, lazily otherwise).
  // main.js invalidates its discovery cache on the same topics, so refresh()
  // re-crawls rather than re-serving the memoized index.
  {
    const bus = eventBus;
    if (bus && typeof bus.subscribe === "function") {
      const onWorkspacePulse = () => {
        imagesStale = true;
        if (activeTab === "images" && panelEl.classList.contains("visible")) {
          showImagesFresh();
        }
      };
      bus.subscribe("workspace:connected", onWorkspacePulse);
      bus.subscribe("workspace:files_pulled", onWorkspacePulse);
    }
  }

  // Prime the Image Bank's index (discovery is metadata-only + cached) so the
  // parts table can show pairing badges even while the Parts tab is in front.
  // Only when a workspace is actually wired, and only once (ensureLoaded guards).
  function primeImageIndex() {
    if (typeof discoverImages === "function") ensureImageBank().ensureLoaded();
  }

  function showTab(which) {
    const next =
      which === "images"
        ? "images"
        : which === "across"
          ? "across"
          : which === "leed"
            ? "leed"
            : "parts";
    activeTab = next;
    partsView.hidden = next !== "parts";
    acrossView.hidden = next !== "across";
    leedView.hidden = next !== "leed";
    imagesView.hidden = next !== "images";
    partsTab.classList.toggle("is-active", next === "parts");
    acrossTab.classList.toggle("is-active", next === "across");
    leedTab.classList.toggle("is-active", next === "leed");
    imagesTab.classList.toggle("is-active", next === "images");
    partsTab.setAttribute("aria-selected", String(next === "parts"));
    acrossTab.setAttribute("aria-selected", String(next === "across"));
    leedTab.setAttribute("aria-selected", String(next === "leed"));
    imagesTab.setAttribute("aria-selected", String(next === "images"));
    if (next === "images") showImagesFresh();
    else if (next === "across") void ensureAcrossBank().refresh();
    else if (next === "leed") void ensureLeedBank().refresh();
    else {
      primeImageIndex();
      void loadIfNeeded();
    }
  }

  partsTab.addEventListener("click", () => showTab("parts"));
  acrossTab.addEventListener("click", () => showTab("across"));
  leedTab.addEventListener("click", () => showTab("leed"));
  imagesTab.addEventListener("click", () => showTab("images"));

  toggleBtn.addEventListener("click", () => {
    const willBeVisible = !panelEl.classList.contains("visible");
    panelEl.classList.toggle("visible");
    if (willBeVisible) {
      climbStrip.refresh();
      noteStepVisit();
      if (activeTab === "images") {
        showImagesFresh();
      } else if (activeTab === "across") {
        void ensureAcrossBank().refresh();
      } else if (activeTab === "leed") {
        void ensureLeedBank().refresh();
      } else {
        primeImageIndex();
        void loadIfNeeded();
      }
    }
  });

  // Menu / pathway opens also count as a STEP visit (graduate day-one Next).
  try {
    eventBus.subscribe?.("request:open_panel", (p) => {
      if (String(p?.id || "") === "components") noteStepVisit();
    });
  } catch {
    /* bus optional */
  }
  const visObs = new MutationObserver(() => {
    if (panelEl.classList.contains("visible")) {
      noteStepVisit();
      climbStrip.refresh();
    }
  });
  try {
    visObs.observe(panelEl, { attributes: true, attributeFilter: ["class"] });
  } catch {
    /* jsdom */
  }

  // Refresh when settings change (gateway URL etc) since the manifest
  // resolution can shift. Safe even if the helper is a no-op.
  onSettingsChange?.(() => {
    lastRowsRef = null;
    scheduleLoaded = false;
    if (panelEl.classList.contains("visible")) {
      if (activeTab === "across") void ensureAcrossBank().refresh();
      else if (activeTab === "leed") void ensureLeedBank().refresh();
      else if (activeTab === "parts") void loadIfNeeded();
    }
    if (!scheduleHost.hidden) void loadSchedule();
  });

  // Parts bank is bid-scoped (LEED strip already pulsed). Bid switch /
  // ingest while visible must drop the row cache — leftover lastRowsRef
  // painted the previous bid. The climb strip is the same leftover: it
  // must re-read GET /v1/climb/note for the new prefix, never keep the
  // previous bid's line.
  subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh: () => {
      lastRowsRef = null;
      scheduleLoaded = false;
      climbStrip.refresh();
      if (activeTab === "across") void ensureAcrossBank().refresh();
      else if (activeTab === "leed") void ensureLeedBank().refresh();
      else if (activeTab === "parts") void loadIfNeeded();
      else if (activeTab === "images") {
        imagesStale = true;
        showImagesFresh();
      }
      if (!scheduleHost.hidden) void loadSchedule();
    },
    also: ["ingest:row_added", "decision:row_added"],
  });

  return {
    /**
     * Open the Images tab focused on one controlling drawing's imagery — the
     * deep-link target for the Document Control "reference images" hint. The
     * caller is responsible for making the panel visible (the drawer toggles it
     * open first); here we just switch tabs + apply the doc filter.
     */
    focusImagesDoc: (docId) => {
      showTab("images");
      ensureImageBank().focusDoc(docId);
    },
    dispose: () => {
      try {
        disposeDeposit?.();
      } catch {
        /* best-effort */
      }
      try {
        visObs.disconnect();
      } catch {
        /* best-effort */
      }
      try {
        imageBank?.dispose?.();
      } catch {
        /* best-effort */
      }
      try {
        acrossBank?.dispose?.();
      } catch {
        /* best-effort */
      }
      try {
        leedBank?.dispose?.();
      } catch {
        /* best-effort */
      }
      try {
        leedFilter?.dispose?.();
      } catch {
        /* best-effort */
      }
      imageBank = null;
      acrossBank = null;
      leedBank = null;
      panelEl.innerHTML = "";
    },
  };
}
