/**
 * Always-visible active-bid + snapshot chrome for the identity header chips row.
 * Absolute SOS reference: Snapshot chip always names the open compute run (or
 * honest "No snapshot open") and deep-links Versions.
 */

import { pathwayButton } from "./pathway_button.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import { prefixFromBidContext } from "./active_bid_prefix.js";
import { tr } from "./i18n.js";
import { mountClassicWaitingChip } from "./classic_runtime_chrome.js";
import { mountVendorClimbProbe } from "./vendor_climb_probe.js";
import { mountOpsAfterOpen } from "./ops_after_open.js";
import { mountDayOneJourneyStrip } from "./day_one_journey_strip.js";
import { mountPlatformCommandDock } from "./platform_command_dock.js";
import { mountContextualLocation } from "./contextual_location.js";
import { mountResumeNotice } from "./resume_notice.js";
import { mountFrictionCollector } from "./friction_evidence.js";
import { snapshotChipModel } from "./snapshot_ref.js";
import * as eventBus from "./event_bus.js";

/** @type {WeakMap<HTMLElement, () => void>} */
const _classicChipDispose = new WeakMap();
let _vendorProbeDispose = null;
let _openableProbeDispose = null;
let _opsAfterOpenDispose = null;
let _dayOneJourneyDispose = null;
let _platformCommandDockDispose = null;

/**
 * @param {object|null|undefined} bid  identity bidState shape or bidContext
 * @returns {{
 *   hasBid: boolean,
 *   project: string,
 *   bid: string,
 *   version: string,
 *   label: string,
 *   whyEmpty: string,
 *   pathway: { id: string },
 *   snapshotLabel: string,
 *   hasSnapshot: boolean,
 * }}
 */
export function bidContextViewModel(bid) {
  const project = String(bid?.project || bid?.projectSlug || "").trim();
  const bidName = String(bid?.bid || bid?.bidSlug || "").trim();
  const snap = snapshotChipModel(bid);
  const version = snap.id;
  const prefix = prefixFromBidContext(bid) || String(bid?.prefix || "").trim();
  const hasBid = Boolean(prefix || (project && bidName));
  if (hasBid) {
    const pair = project && bidName ? `${project}/${bidName}` : prefix;
    return {
      hasBid: true,
      project,
      bid: bidName,
      version,
      label: `Active bid: ${pair}`,
      whyEmpty: "",
      pathway: { id: "versions" },
      snapshotLabel: snap.label,
      hasSnapshot: snap.hasSnapshot,
    };
  }
  return {
    hasBid: false,
    project: "",
    bid: "",
    version: "",
    label: tr("No bid loaded"),
    whyEmpty: tr(
      "Panels stay empty until you open a snapshot in Versions.",
    ),
    pathway: { id: "versions" },
    snapshotLabel: snap.label,
    hasSnapshot: false,
  };
}

/**
 * Paint bid chips + Snapshot + Switch / Do-this into the identity chips host.
 * @param {HTMLElement} chipsEl
 * @param {object|null|undefined} bid
 * @param {Document} [doc]
 */
export function paintBidContextChips(chipsEl, bid, doc = document) {
  if (!chipsEl) return;
  chipsEl.replaceChildren();
  const vm = bidContextViewModel(bid);

  const label = doc.createElement("span");
  label.setAttribute("class", "luxon-pill id-header-chip");
  label.setAttribute("data-id-header", "");
  label.dataset.bidContextLabel = "1";
  label.textContent = vm.label;
  chipsEl.appendChild(label);

  // Absolute snapshot reference — always present when a bid is loaded (or
  // honest empty). Click opens Versions at every SOS step (②–⑤ included).
  const snapBtn = doc.createElement("button");
  snapBtn.type = "button";
  snapBtn.setAttribute("class", "luxon-pill id-header-chip");
  snapBtn.setAttribute("data-id-header", "");
  snapBtn.dataset.bidContextSnapshot = "1";
  snapBtn.dataset.hasSnapshot = vm.hasSnapshot ? "1" : "0";
  snapBtn.textContent = vm.hasSnapshot
    ? vm.snapshotLabel
    : tr(vm.hasBid ? "No snapshot open" : "No snapshot");
  snapBtn.title = tr("Open Versions — reference the active snapshot");
  snapBtn.setAttribute(
    "style",
    "cursor:pointer;border:1px solid var(--lux-border,#3a3f48);background:transparent;color:inherit;font:inherit;margin-left:4px;padding:1px 8px;font-size:var(--lux-fs-xs, 0.8rem)",
  );
  snapBtn.addEventListener("click", () => {
    try {
      eventBus.publish("request:open_panel", { id: "versions" });
    } catch {
      /* best-effort */
    }
  });
  chipsEl.appendChild(snapBtn);

  if (!vm.hasBid && vm.whyEmpty) {
    const why = doc.createElement("span");
    why.className = "id-header-bid-why";
    why.dataset.bidContextWhy = "1";
    why.textContent = vm.whyEmpty;
    why.setAttribute(
      "style",
      "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin-left:4px;max-width:16rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis",
    );
    chipsEl.appendChild(why);
  }

  const switchLabel = vm.hasBid
    ? tr("Switch snapshot →")
    : doThisPathwayLabel(vm.pathway.id);
  const btn = pathwayButton(switchLabel, vm.pathway, { document: doc });
  btn.dataset.bidContextSwitch = "1";
  btn.setAttribute(
    "style",
    (btn.getAttribute("style") || "") +
      ";margin:0 0 0 4px;padding:1px 8px;font-size:var(--lux-fs-xs, 0.8rem);vertical-align:middle",
  );
  chipsEl.appendChild(btn);

  // One quiet trail: stage · SOS position · panel · snapshot. It lives in the
  // existing identity chips row and reuses the same deep-link contracts.
  mountContextualLocation(chipsEl, { document: doc, bid });

  // Arrival honesty: auto-resume landed here silently before — say it once,
  // with the switch (never a trap; dismiss is local).
  mountResumeNotice(chipsEl, { document: doc });

  // Friction evidence collector — aggregate stuck-moment counts, batched.
  // Best-effort side hook; never blocks chrome (FRICTION_EVIDENCE.md).
  mountFrictionCollector();

  // Classic shell: mount autocomplete waiting chip once beside the chips row.
  // Spine owns its own chip — mountClassicWaitingChip no-ops when spine is live.
  if (!_classicChipDispose.has(chipsEl)) {
    const dispose = mountClassicWaitingChip(chipsEl);
    _classicChipDispose.set(chipsEl, dispose);
  }

  // Vendor climb probe (global catalog) — once per session; feeds nextActionPlan.
  if (!_vendorProbeDispose) {
    _vendorProbeDispose = mountVendorClimbProbe();
  }

  // Openable / needs-Process probe — once per session; keeps Suggested next
  // honest without opening Versions (Visibility V2c).
  // Lazy: a background read, so the probe stays out of the entry chunk.
  if (!_openableProbeDispose) {
    _openableProbeDispose = import("./versions_openable_probe.js").then((m) =>
      m.mountVersionsOpenableProbe(),
    );
  }

  // Day-one path strip (Upload → Process → Open → STEP library → Platform Command).
  if (!_dayOneJourneyDispose || !doc.getElementById("day_one_journey_strip")) {
    _dayOneJourneyDispose = mountDayOneJourneyStrip({ document: doc });
  }

  // Post-open orientation — "ano ang next?" after opening a bid (dismissible).
  if (!_opsAfterOpenDispose || !doc.getElementById("ops_after_open_banner")) {
    // Train A #8: a re-mount (classic re-render dropped the banner) disposes the old mount — its observer and subscriptions.
    try { _opsAfterOpenDispose?.(); } catch { /* ignore */ }
    _opsAfterOpenDispose = mountOpsAfterOpen({ document: doc });
  }

  // Strategy C — persistent Platform Command dock (glance + quiet open).
  if (!_platformCommandDockDispose || !doc.getElementById("platform_command_dock")) {
    _platformCommandDockDispose = mountPlatformCommandDock({ document: doc });
  }
}
