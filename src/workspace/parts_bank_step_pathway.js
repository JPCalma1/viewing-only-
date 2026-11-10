/**
 * Parts-bank → STEP pathway helpers (keep main.js under the file budget).
 *
 * - After a SharePoint pull, material-aware create_new / violation nudges
 *   offer "Generate STEP draft".
 * - Notification clicks publish request:commit_generated_step; the subscriber
 *   posts to /v1/bids/{prefix}/generated-step/commit.
 */

import { resolveGatewayAuth } from "../gateway_settings.js";
import { fetchWithDeadline } from "../fetch_deadline.js";
import {
  keyForRetryableWrite,
  settleRetryableWrite,
  withIdempotencyKey,
} from "../idempotency_header.js";

/**
 * Run the material-aware guard over matched pull entries and notify with a
 * Generate STEP draft pathway when reuse is unsafe or no STEP exists.
 */
export async function notifyCreateNewStepPathways({
  partMatches,
  keyPrefix,
  notify,
  matchPartMaterialAware,
}) {
  const mpb = String(keyPrefix || "").match(/^(?:luxon|luxon-bids)\/([^/]+)\/([^/]+)/);
  if (!mpb || typeof notify !== "function" || typeof matchPartMaterialAware !== "function") {
    return;
  }
  const prefix = String(keyPrefix || "").replace(/\/+$/, "");
  const candidates = (partMatches || []).filter((x) => x.hint?.matched).slice(0, 5);
  for (const x of candidates) {
    const aware = await matchPartMaterialAware(
      { name: x.entry?.name || "" },
      mpb[1],
      mpb[2],
      x,
    );
    const needsDraft =
      (aware.material_violations || []).length > 0 ||
      aware.reuse_recommendation === "create_new" ||
      !x.hint?.hasStep;
    if (!needsDraft) continue;
    const componentId = String(x.hint?.docId || x.entry?.name || "").trim();
    const draftAction = prefix
      ? {
          type: "commit-generated-step",
          keyPrefix: prefix,
          componentIds: componentId ? [componentId] : [],
          label: "Generate STEP draft",
        }
      : {
          type: "open-panel",
          panel: "components",
          label: "Open STEP library",
        };
    const why =
      (aware.material_violations || []).length > 0
        ? `"${x.entry?.name || "part"}": the bank STEP has material violations (${aware.material_violations.join("; ")}) — generate a draft STEP instead of reusing.`
        : `"${x.entry?.name || "part"}": no reusable STEP in the bank — generate a draft from bid dimensions (bank envelopes fuel the mint when IFC lacks dims).`;
    notify("warning", why, {
      source: "parts_bank",
      category: "material_compliance",
      dfmaAction: draftAction,
    });
  }
}

/**
 * Subscribe to request:commit_generated_step and POST the commit endpoint.
 * Always leaves a pathway (Components panel) on miss/failure.
 */
export function subscribeCommitGeneratedStep(eventBus, { notify, openComponents }) {
  if (!eventBus || typeof eventBus.subscribe !== "function") return;
  const openLib = () => {
    if (typeof openComponents === "function") openComponents();
  };
  const warnOpen = (level, message) => {
    if (typeof notify === "function") {
      notify(level, message, {
        source: "parts_bank",
        dfmaAction: { type: "open-panel", panel: "components", label: "Open STEP library" },
      });
    } else {
      openLib();
    }
  };

  eventBus.subscribe("request:commit_generated_step", async (payload) => {
    const keyPrefix = String(payload?.keyPrefix || "").replace(/\/+$/, "");
    if (!keyPrefix) {
      openLib();
      return;
    }
    try {
      const auth = await resolveGatewayAuth();
      if (!auth.configured) {
        warnOpen("warning", "Gateway not configured — open STEP library to continue.");
        return;
      }
      const componentIds = Array.isArray(payload?.componentIds)
        ? payload.componentIds.map((x) => String(x || "").trim()).filter(Boolean)
        : [];
      const fp = `gen-step:${keyPrefix}:${componentIds.join(",")}`;
      const url =
        auth.gatewayUrl.replace(/\/+$/, "") +
        `/v1/bids/${encodeURIComponent(keyPrefix).replace(/%2F/g, "/")}/generated-step/commit`;
      const res = await fetchWithDeadline(url, {
        method: "POST",
        mode: "cors",
        cache: "no-store",
        headers: withIdempotencyKey(
          {
            Authorization: auth.authorization,
            "Content-Type": "application/json",
          },
          keyForRetryableWrite(fp, `gen-step:${keyPrefix}`),
        ),
        body: JSON.stringify({
          specs: [],
          component_ids: componentIds,
          material_ids_by_component: payload?.materialIdsByComponent || {},
        }),
      });
      settleRetryableWrite(fp, res.status);
      if (res.status === 404) {
        warnOpen(
          "warning",
          "STEP draft generation is unavailable for this bid (no dimensioned IFC/schedule and no parts-bank envelopes, or fabrication preview disabled). Open the STEP library to continue.",
        );
        return;
      }
      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        warnOpen(
          "error",
          `Could not generate STEP draft (${res.status}). ${detail || "Open STEP library to continue."}`,
        );
        return;
      }
      const body = await res.json();
      const n = Array.isArray(body?.committed) ? body.committed.length : 0;
      if (n > 0) {
        warnOpen(
          "success",
          `Generated ${n} STEP draft${n === 1 ? "" : "s"} in Outputs (CPC leftover folder) + legacy _generated_step — the parts bank can assume them on the next pull.`,
        );
      } else {
        warnOpen(
          "warning",
          "No STEP draft was generated (unsupported category or missing dimensions). Open the STEP library to continue.",
        );
      }
    } catch {
      warnOpen("error", "STEP draft request failed. Open the STEP library to continue.");
    }
  });
}
