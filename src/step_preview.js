/**
 * AE-F2 — STEP/glTF preview contract for xeokit (sprint: contract only).
 *
 * The xeokit viewer cannot render STEP solids directly; the bridge is a
 * separate STEP→glTF conversion (out of scope for this sprint, see
 * `XEOKIT_VIEWER_PLAN.md` §10). This module ships only the **contract** that
 * the viewer will speak to once a renderer is wired:
 *
 *   - `loadStepByGlobalId(globalId)` -> Promise<string>  (resolves to a glTF URL)
 *   - The promise rejects with a typed `StepPreviewMissingError` when no
 *     preview is registered for that GlobalId.
 *
 * The mapping itself lives in a JSON sidecar published alongside the run:
 *
 *     <prefix>/_outputs/manifests/step_preview_index.json
 *
 * with shape:
 *
 *     {
 *       "schemaVersion": 1,
 *       "computeRunId": "luxon-…",
 *       "entries": {
 *         "<IfcGlobalId>": { "gltfUrl": "https://…", "spacesKey": "…" }
 *       }
 *     }
 *
 * The manifest carries the URL under `outputArtifacts.stepPreviewIndexJson`
 * so a future renderer can find this index without environment knobs.
 *
 * NOTE: this file is intentionally renderer-free. Wiring xeokit GLTFLoader
 * to the resolved URL is a follow-up ticket (see `XEOKIT_VIEWER_PLAN.md`
 * Phase 4 + AE_COMPUTATIONAL_GAPS AE-F2 outcome class).
 */

/**
 * @typedef {Object} StepPreviewEntry
 * @property {string} gltfUrl       Public HTTPS URL of the converted glTF.
 * @property {string=} spacesKey    Spaces key for the glTF (debug / audit).
 * @property {string=} stepKey      Spaces key of the source STEP (provenance).
 * @property {string=} sha256       Hex sha256 of the glTF for integrity check.
 */

/**
 * @typedef {Object} StepPreviewIndex
 * @property {number} schemaVersion
 * @property {string} computeRunId
 * @property {Object<string, StepPreviewEntry>} entries
 */

/**
 * Thrown when an IfcGlobalId is not in the index. Renderers should treat
 * this as a non-fatal "no preview available" state and surface it as the
 * empty viewer with a 'request conversion' affordance.
 */
export class StepPreviewMissingError extends Error {
  constructor(globalId) {
    super(`step preview missing for IfcGlobalId=${globalId}`);
    this.name = "StepPreviewMissingError";
    this.globalId = globalId;
  }
}

const DEFAULT_INDEX_PATH = "_outputs/manifests/step_preview_index.json";

/**
 * Resolve the preview index URL from a publish manifest.
 *
 * Priority:
 *   1. `manifest.viewer.outputArtifacts.stepPreviewIndexJson`
 *   2. derived from `manifest.viewer.spacesKeyPrefix` + default path
 *      (when `LUXON_SPACES_PUBLIC_BASE` is exposed via `manifest.spaces.publicBase`)
 *
 * Returns `""` if neither path is available.
 *
 * @param {object} manifest
 * @returns {string}
 */
export function resolveStepPreviewIndexUrl(manifest) {
  if (!manifest || typeof manifest !== "object") return "";
  const viewer = manifest.viewer || {};
  const direct =
    (viewer.outputArtifacts && viewer.outputArtifacts.stepPreviewIndexJson) || "";
  if (typeof direct === "string" && direct.trim()) return direct.trim();

  const spaces = manifest.spaces || {};
  const publicBase = String(spaces.publicBase || "").replace(/\/+$/, "");
  const prefix = String(viewer.spacesKeyPrefix || spaces.keyPrefix || "")
    .replace(/^\/+|\/+$/g, "");
  if (!publicBase || !prefix) return "";
  return `${publicBase}/${prefix}/${DEFAULT_INDEX_PATH}`;
}

/**
 * Build a `loadStepByGlobalId` resolver bound to a specific manifest.
 *
 * The resolver is the single public surface the viewer will use:
 *
 *     const loadStepByGlobalId = createStepPreviewLoader({ manifest, fetch });
 *     const gltfUrl = await loadStepByGlobalId("3SaW8Jxo1CIx5Ogebsr1aQ");
 *
 * No actual rendering happens here -- callers feed `gltfUrl` to xeokit's
 * GLTFLoaderPlugin (or any other glTF consumer).
 *
 * @param {object} opts
 * @param {object} opts.manifest                 Publish manifest object.
 * @param {(url: string) => Promise<Response>} [opts.fetch]  Test injection.
 * @returns {(globalId: string) => Promise<string>}
 */
export function createStepPreviewLoader({ manifest, fetch: fetchImpl } = {}) {
  const fetcher = fetchImpl || (typeof fetch === "function" ? fetch : null);
  let cached = /** @type {StepPreviewIndex | null} */ (null);
  let loadingPromise = /** @type {Promise<StepPreviewIndex> | null} */ (null);

  function loadIndex() {
    if (cached) return Promise.resolve(cached);
    if (loadingPromise) return loadingPromise;
    const url = resolveStepPreviewIndexUrl(manifest);
    if (!url) {
      return Promise.reject(
        new Error(
          "step_preview_index.json url not advertised in manifest.viewer.outputArtifacts",
        ),
      );
    }
    if (!fetcher) {
      return Promise.reject(new Error("no fetch implementation available"));
    }
    loadingPromise = fetcher(url)
      .then((r) => {
        if (!r || !r.ok) {
          throw new Error(`step preview index HTTP ${r ? r.status : "?"}`);
        }
        return r.json();
      })
      .then((data) => {
        if (!data || typeof data !== "object" || !data.entries) {
          throw new Error("step preview index missing entries");
        }
        cached = data;
        return cached;
      });
    return loadingPromise;
  }

  return async function loadStepByGlobalId(globalId) {
    const id = String(globalId || "").trim();
    if (!id) throw new Error("globalId required");
    const index = await loadIndex();
    const entry = index.entries ? index.entries[id] : null;
    if (!entry || !entry.gltfUrl) {
      throw new StepPreviewMissingError(id);
    }
    return entry.gltfUrl;
  };
}

/**
 * Pure helper: validate a step_preview_index.json shape without performing
 * I/O. Useful for unit tests + for integration tests that pull the JSON via
 * other transports.
 *
 * @param {unknown} doc
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateStepPreviewIndex(doc) {
  const errors = [];
  if (!doc || typeof doc !== "object") {
    errors.push("doc must be an object");
    return { ok: false, errors };
  }
  if (typeof doc.schemaVersion !== "number") {
    errors.push("schemaVersion must be a number");
  }
  if (typeof doc.computeRunId !== "string") {
    errors.push("computeRunId must be a string");
  }
  if (!doc.entries || typeof doc.entries !== "object") {
    errors.push("entries must be an object");
    return { ok: false, errors };
  }
  for (const [gid, entry] of Object.entries(doc.entries)) {
    if (!gid) {
      errors.push("entries contains empty IfcGlobalId");
      continue;
    }
    if (!entry || typeof entry !== "object") {
      errors.push(`entry for ${gid} is not an object`);
      continue;
    }
    if (typeof entry.gltfUrl !== "string" || !entry.gltfUrl.trim()) {
      errors.push(`entry for ${gid} missing gltfUrl`);
    }
  }
  return { ok: errors.length === 0, errors };
}

export const STEP_PREVIEW_INDEX_DEFAULT_PATH = DEFAULT_INDEX_PATH;
