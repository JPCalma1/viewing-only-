/**
 * Post-pull lineage + reuse signals — split from main.js (frozen god-file).
 *
 * After a SharePoint pull lands, record document-control lineage (current /
 * replaced, revision tag) so the Docs panel + "since last pull" delta have a
 * memory that survives a reload, and emit the reuse signal axis (stale
 * revisions · parts-bank matches · STEP-reuse nudges). Best-effort: a
 * failure here never breaks the staging flow.
 */

import * as eventBus from "../event_bus.js";

/**
 * @param {object[]} withContent pulled item descriptors
 * @param {{ loadCatalogue: () => Promise<Array<object>>, keyPrefix: string, notify?: (...args: unknown[]) => void }} deps
 */
export async function notePullLineageAndSignals(withContent, deps) {
  try {
    const { recordPull, isStale } = await import("./pulled_manifest.js");
    recordPull(withContent); // same-tab memory only — never the retired browser key
    // Lineage/reuse signal axis (once per pull): how many pulled files are
    // already-superseded revisions, and how many match the parts bank. The
    // scorecard grades document-control depth from these.
    const staleN = withContent.filter((it) => isStale(it)).length;
    if (staleN > 0) {
      eventBus.publish("workspace:revision_flagged", { count: staleN });
    }
    const [{ matchPulled, reuseSummary }, rows] = await Promise.all([
      import("./parts_bank.js"),
      deps.loadCatalogue(),
    ]);
    const partMatches = matchPulled(withContent, rows);
    const reuse = reuseSummary(partMatches);
    if (reuse.matched > 0) {
      eventBus.publish("workspace:reuse_surfaced", {
        count: reuse.matched,
        priced: reuse.priced,
        stepReady: reuse.stepReady,
      });
    }
    // Parts bank in aid of STEP creation: reuse nudge + create_new pathway.
    if (reuse.stepReady > 0) {
      const n = reuse.stepReady;
      const stepAction = reuse.stepUrl
        ? { type: "open-url", url: reuse.stepUrl, label: "Open the existing STEP" }
        : { type: "open-panel", panel: "components", label: "Open STEP library" };
      deps.notify?.(
        "info",
        `${n} pulled part${n === 1 ? "" : "s"} already ${n === 1 ? "has" : "have"} a STEP in the project library — reuse it instead of authoring a new one.`,
        {
          source: "parts_bank",
          category: "step_reuse",
          stepReady: n,
          stepUrl: reuse.stepUrl || "",
          dfmaAction: stepAction,
        },
      );
    }
    try {
      const { matchPartMaterialAware } = await import("./material_aware_parts_bank.js");
      const { notifyCreateNewStepPathways } = await import("./parts_bank_step_pathway.js");
      await notifyCreateNewStepPathways({
        partMatches,
        keyPrefix: deps.keyPrefix,
        notify: (...args) => deps.notify?.(...args),
        matchPartMaterialAware,
      });
    } catch {
      /* material guard is best-effort */
    }
  } catch {
    /* lineage memory + signals are best-effort */
  }
}

