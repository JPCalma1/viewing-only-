/**
 * AE-F2 (renderer) — wire the STEP/glTF preview *contract* to an actual
 * xeokit renderer. `step_preview.js` resolves an IfcGlobalId to a glTF URL
 * (from `step_preview_index.json`); this module is the follow-up that the
 * contract module called out: it feeds that URL to xeokit's
 * `GLTFLoaderPlugin` and manages the preview model's lifecycle.
 *
 * Design
 * ======
 * - **Honest on miss.** Until the OCC STEP->glTF converter runs on the
 *   publish runner, the index is an empty document, so every lookup misses.
 *   A miss is a normal "no preview for this element" state, never an error
 *   and never a pick failure — the controller still returns
 *   `{ status: "missing" }` and picking behaviour is unchanged. The miss
 *   is also published on `step_preview:missing` (plus an injectable
 *   `onStatus`) so Notification Center can name the gap and point at
 *   Versions. A notify/bus fault never breaks the pick.
 * - **One preview at a time.** Loading a new element's preview destroys the
 *   previous one, so repeated picks don't accumulate models.
 * - **Injectable.** `GLTFLoaderPlugin` + `fetch` + `publish` + `onStatus`
 *   are parameters, so the whole controller is unit-testable without a
 *   WebGL context or network.
 */

import { createStepPreviewLoader, StepPreviewMissingError } from "./step_preview.js";
import { publish as defaultPublish } from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import {
  beginSceneLoadMark,
  endSceneLoadMark,
  cancelSceneLoadMark,
} from "./scene/scene_load_timing.js";

/**
 * @param {object} opts
 * @param {object} opts.viewer                 xeokit Viewer (passed to the plugin).
 * @param {Function} opts.GLTFLoaderPlugin     xeokit GLTFLoaderPlugin constructor.
 * @param {object} opts.manifest               Publish manifest (carries the index URL).
 * @param {(url: string) => Promise<Response>} [opts.fetch]  fetch impl (test injection).
 * @param {(msg: string) => void} [opts.log]   debug sink.
 * @param {(topic: string, payload: object) => void} [opts.publish]  bus (test injection).
 * @param {(status: object) => void} [opts.onStatus]  miss-path callback (test injection).
 * @returns {{
 *   previewByGlobalId: (globalId: string, o?: {silent?: boolean}) => Promise<object>,
 *   clear: () => void,
 *   hasPreview: () => boolean,
 *   currentGlobalId: () => string,
 * }}
 */
export function createStepPreviewController({
  viewer,
  GLTFLoaderPlugin,
  manifest,
  fetch: fetchImpl,
  log,
  publish: publishImpl,
  onStatus,
} = {}) {
  const logger = typeof log === "function" ? log : () => {};
  const pub = typeof publishImpl === "function" ? publishImpl : defaultPublish;
  const resolveGltfUrl = createStepPreviewLoader({ manifest, fetch: fetchImpl });

  function signalMissing(gid) {
    const payload = { status: "missing", globalId: gid };
    try {
      if (typeof onStatus === "function") onStatus(payload);
    } catch {
      /* onStatus is best-effort */
    }
    try {
      pub(TOPICS.STEP_PREVIEW_MISSING, payload);
    } catch {
      /* bus is best-effort — never break the pick */
    }
  }

  let plugin = null;
  let currentModel = null;
  let currentGid = "";

  function ensurePlugin() {
    if (plugin) return plugin;
    if (typeof GLTFLoaderPlugin !== "function") {
      throw new Error("GLTFLoaderPlugin unavailable");
    }
    plugin = new GLTFLoaderPlugin(viewer);
    return plugin;
  }

  function clear() {
    try {
      if (currentGid) cancelSceneLoadMark(currentGid, "preview");
    } catch {
      /* timing is best-effort */
    }
    if (currentModel && typeof currentModel.destroy === "function") {
      try {
        currentModel.destroy();
      } catch {
        /* model already gone */
      }
    }
    currentModel = null;
    currentGid = "";
  }

  async function previewByGlobalId(globalId, { silent = false } = {}) {
    const gid = String(globalId || "").trim();
    if (!gid) return { status: "skipped", reason: "no-global-id" };

    let gltfUrl;
    try {
      gltfUrl = await resolveGltfUrl(gid);
    } catch (e) {
      if (e instanceof StepPreviewMissingError) {
        logger(`[step-preview] no preview registered for ${gid}`);
        signalMissing(gid);
        return { status: "missing", globalId: gid };
      }
      // No index advertised / fetch failure / malformed index: non-fatal.
      if (!silent) logger(`[step-preview] resolve failed for ${gid}: ${e?.message || e}`);
      return { status: "error", globalId: gid, error: String(e?.message || e) };
    }

    // Same element already shown -> keep it (idempotent picks).
    if (gid === currentGid && currentModel) {
      return { status: "loaded", globalId: gid, gltfUrl, modelId: currentModel.id, cached: true };
    }

    clear();
    let p;
    try {
      p = ensurePlugin();
    } catch (e) {
      if (!silent) logger(`[step-preview] ${e?.message || e}`);
      return { status: "error", globalId: gid, error: String(e?.message || e) };
    }

    const modelId = `luxonStepPreview-${gid}`;
    // NS-225: B5 mark for the preview path; ends when the model reports loaded.
    try {
      beginSceneLoadMark(gid, "preview");
    } catch {
      /* timing is best-effort */
    }
    try {
      currentModel = p.load({ id: modelId, src: gltfUrl });
      currentGid = gid;
    } catch (e) {
      try {
        cancelSceneLoadMark(gid, "preview");
      } catch {
        /* timing is best-effort */
      }
      currentModel = null;
      currentGid = "";
      if (!silent) logger(`[step-preview] glTF load failed for ${gid}: ${e?.message || e}`);
      return { status: "error", globalId: gid, gltfUrl, error: String(e?.message || e) };
    }
    if (currentModel && typeof currentModel.on === "function") {
      currentModel.on("loaded", () => {
        try {
          const mark = endSceneLoadMark(gid, "preview");
          if (mark?.consoleLine) logger(mark.consoleLine);
        } catch {
          /* timing is best-effort */
        }
      });
      currentModel.on("error", () => {
        try {
          cancelSceneLoadMark(gid, "preview");
        } catch {
          /* timing is best-effort */
        }
      });
    }

    logger(`[step-preview] loaded ${gid} <- ${gltfUrl}`);
    return { status: "loaded", globalId: gid, gltfUrl, modelId };
  }

  return {
    previewByGlobalId,
    clear,
    hasPreview: () => !!currentModel,
    currentGlobalId: () => currentGid,
  };
}
