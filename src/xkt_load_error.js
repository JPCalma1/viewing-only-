/**
 * Phase 36 J7 — an XKT model failure names its HTTP reason, like glTF (primary_gltf_open.js).
 *
 * xeokit's SceneModel "error" says "loadArrayBuffer error : null" for a 403, a 404 and a dropped request
 * alike. A failed download asks the file once (scene_file_probe.js) and the card says the real reason:
 * missing / not public (403·404), couldn't reach (network), or the file downloads but is not a model.
 * A parse failure keeps its own message. Loaded lazily from main.js, only after a failure.
 */
import { looksLikeDownloadFailure, probeSceneFile } from "./scene_file_probe.js";

/**
 * The error-card context for an XKT that failed to load.
 * @param {string} detail  the loader's message
 * @param {string} url     the XKT URL that failed
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [opts]
 */
export async function xktErrorContext(detail, url, opts = {}) {
  const text = String(detail || "");
  if (!looksLikeDownloadFailure(text)) return { kind: "unknown", detail: text };
  const found = await probeSceneFile(url, opts);
  if (found?.kind === "network") return { kind: "network", detail: text };
  return found ? { ...found, detail: found.detail || text } : { kind: "network", detail: text };
}

export default { xktErrorContext };
