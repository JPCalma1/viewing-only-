/**
 * China pilot — Confirm factory pack + next pathways (keeps decision_space thin).
 */

import {
  keyForRetryableWrite,
  settleRetryableWrite,
} from "./idempotency_header.js";

/**
 * @param {object} opts
 * @param {() => string} opts.getPrefix
 * @param {(path: string, init?: object) => Promise<Response|null>} opts.gatewayFetch
 * @param {(text: string, kind?: string, pathways?: Array) => void} opts.setStatus
 * @returns {(args: object) => Promise<void>}
 */
export function makeConfirmFactoryPackHandler({ getPrefix, gatewayFetch, setStatus }) {
  return async ({ sceneId, factoryId, stepKeys, checksum }) => {
    const sid = String(sceneId || "").trim();
    const fid = String(factoryId || "").trim();
    const prefix = typeof getPrefix === "function" ? getPrefix() : "";
    if (!sid || !fid) {
      setStatus("Confirm factory pack needs a scene and factory.", "warn");
      return;
    }
    setStatus(`Confirming factory pack ${fid} × ${sid}…`, "info");
    const fp = `fab-ack:${fid}:${sid}:${checksum || ""}`;
    try {
      const r = await gatewayFetch("/v1/fabrication/alignments/confirm", {
        method: "POST",
        headers: { "Idempotency-Key": keyForRetryableWrite(fp, `fab-ack:${fid}:${sid}`) },
        body: JSON.stringify({
          key_prefix: prefix,
          factory_id: fid,
          reference_scene_id: sid,
          step_key: Array.isArray(stepKeys) && stepKeys[0] ? String(stepKeys[0]) : "",
          step_checksum: String(checksum || "").trim(),
          note: "Confirmed from Decision Space reference scenes",
        }),
      });
      if (!r) {
        setStatus("Gateway unavailable — set Gateway in Settings.", "warn", [
          ["Open Chat settings →", { id: "chat" }],
        ]);
        return;
      }
      settleRetryableWrite(fp, r.status);
      if (r.status === 404) {
        setStatus("Factory alignment confirm disabled (vendor catalog flag off).", "warn", [
          ["Open Chat settings →", { id: "chat" }],
          ["Open Help →", { id: "help" }],
        ]);
        return;
      }
      if (r.status === 401 || r.status === 403) {
        setStatus("Confirm factory pack needs operator role on this bid.", "warn", [
          ["Open Help →", { id: "help" }],
          ["Open Chat settings →", { id: "chat" }],
        ]);
        return;
      }
      if (!r.ok) {
        const t = await r.text().catch(() => "");
        setStatus(`Confirm factory pack failed (${r.status}): ${t.slice(0, 120)}`, "warn", [
          ["Open Chat settings →", { id: "chat" }],
        ]);
        return;
      }
      setStatus(
        `Factory pack confirmed: ${fid} × ${sid}. Next: PO with scene + factory + checksum.`,
        "info",
        [
          ["Open Purchase Orders →", { id: "procurement" }],
          ["Open Deliverables →", { id: "withdraw" }],
        ],
      );
    } catch {
      setStatus("Confirm factory pack failed — check gateway and retry.", "warn", [
        ["Open Chat settings →", { id: "chat" }],
      ]);
    }
  };
}
