/**
 * See-Decide seed — unmatched canvas pick writes one DecisionEntry
 * on the existing create lane (SEE_DECIDE.md). Existing kind + exact id.
 * Never Accept, never spend, never a guessed object, never a mesh edit.
 */
import { resolveGatewayAuth } from "./gateway_settings.js";

const PICK_KEYS = [
  "id",
  "objectId",
  "object_id",
  "entityId",
  "globalId",
  "global_id",
  "ifc_global_id",
  "section_path",
];

function pickKeys(pick) {
  if (!pick || typeof pick !== "object") return [];
  const out = [];
  for (const key of PICK_KEYS) {
    const v = pick[key];
    if (v != null && String(v).trim()) out.push(String(v).trim());
  }
  return [...new Set(out)];
}

export const SCENE_SEED_INTERPRETER = "rule:scene_pick";

/**
 * Stable dedup for an exact pick — retries and rematch use this.
 * @param {object|null|undefined} pick
 * @returns {string}
 */
export function sceneSeedDedupKey(pick) {
  const keys = pickKeys(pick);
  const id = keys[0] || "";
  return id ? `scene:${id}` : "";
}

/**
 * Prefer manufacturing_strategy when ifc_type is present; else assembly_candidate.
 * @param {object|null|undefined} pick
 * @returns {"assembly_candidate"|"manufacturing_strategy"}
 */
export function sceneSeedKind(pick) {
  const ifcType = String(pick?.ifc_type || "").trim();
  return ifcType ? "manufacturing_strategy" : "assembly_candidate";
}

/**
 * Body for POST /v1/decision-space/entries — existing kind, exact ids.
 * @param {string} prefix
 * @param {object|null|undefined} pick
 * @returns {object|null}
 */
export function sceneSeedBody(prefix, pick) {
  const kp = String(prefix || "").trim();
  const dedup = sceneSeedDedupKey(pick);
  if (!kp || !dedup) return null;
  const objectId = String(pick?.id || pick?.objectId || pick?.object_id || "").trim();
  const globalId = String(pick?.globalId || pick?.ifc_global_id || "").trim();
  const section_path = String(pick?.section_path || "").trim();
  const ifc_type = String(pick?.ifc_type || "").trim();
  const objectIds = [...new Set([objectId, globalId].filter(Boolean))];
  const payload = {
    dedup_key: dedup,
    object_id: objectId || globalId,
    objectIds,
    globalId,
    section_path,
    description: "Picked object is not on a live proposal.",
    rationale:
      "Exact pick from the Open snapshot — Validate on Decision Space. The mint changes only after Request reprocess → Approve → Open.",
    member_count: 1,
  };
  if (ifc_type) payload.ifc_type = ifc_type;
  return {
    key_prefix: kp,
    entry_kind: sceneSeedKind(pick),
    interpreter: SCENE_SEED_INTERPRETER,
    source_status: "requires_validation",
    engineering_status: "missing",
    confidence: 0.4,
    risk_tier: "review",
    triggered_by: "see_decide:pick",
    payload,
  };
}

/**
 * @param {object[]|null|undefined} entries
 * @param {object|null|undefined} pick
 * @returns {object|null}
 */
export function existingSceneSeed(entries, pick) {
  const dedup = sceneSeedDedupKey(pick);
  const list = Array.isArray(entries) ? entries : [];
  if (dedup) {
    const hit = list.find((e) => String(e?.payload?.dedup_key || "").trim() === dedup);
    if (hit) return hit;
  }
  return null;
}

/**
 * @param {string} prefix
 * @param {object|null|undefined} pick
 * @param {{
 *   fetchImpl?: typeof fetch,
 *   createEntry?: Function,
 * }} [opts]
 * @returns {Promise<{ ok: boolean, entry?: object, status?: number, error?: string }>}
 */
export async function seedSceneProposal(prefix, pick, opts = {}) {
  const body = sceneSeedBody(prefix, pick);
  if (!body) return { ok: false, error: "missing-pick" };
  if (typeof opts.createEntry === "function") {
    try {
      return await opts.createEntry(body);
    } catch (e) {
      return { ok: false, error: e?.message || "seed-failed" };
    }
  }
  const doFetch = opts.fetchImpl || (typeof fetch !== "undefined" ? fetch : null);
  if (!doFetch) return { ok: false, error: "no-fetch" };
  try {
    const auth = await resolveGatewayAuth();
    if (!auth.configured) return { ok: false, error: "gateway" };
    const url = auth.gatewayUrl.replace(/\/+$/, "") + "/v1/decision-space/entries";
    const r = await doFetch(url, {
      method: "POST",
      mode: "cors",
      cache: "no-store",
      headers: {
        Authorization: auth.authorization,
        "Content-Type": "application/json",
        "Idempotency-Key": `see-decide:${body.key_prefix}:${body.payload.dedup_key}`,
      },
      body: JSON.stringify(body),
    });
    if (r.status === 404) return { ok: false, status: 404, error: "disabled" };
    if (r.status === 401 || r.status === 403) {
      return { ok: false, status: r.status, error: "role" };
    }
    if (!r.ok) return { ok: false, status: r.status, error: `HTTP ${r.status}` };
    const entry = await r.json();
    return { ok: true, entry };
  } catch (e) {
    return { ok: false, error: e?.message || "seed-failed" };
  }
}

export default {
  SCENE_SEED_INTERPRETER,
  sceneSeedDedupKey,
  sceneSeedKind,
  sceneSeedBody,
  existingSceneSeed,
  seedSceneProposal,
};
