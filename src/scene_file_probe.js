/**
 * Why a 3D model did not open — asked of the file itself.
 *
 * xeokit reports every failed download the same way ("loadArrayBuffer error : null") whatever the HTTP
 * status, so the error card could only say "did not open". A missing or private object on Spaces answers
 * 403 (404 when listing is allowed), a blocked or dropped request answers nothing. One small request to
 * the same URL names which, so the card can say "missing / not public" or "couldn't reach" with the right
 * next move. Loaded lazily, only after a failure.
 */

const DOWNLOAD_FAILURE = /loadArrayBuffer error|failed to fetch|networkerror|load failed/i;

/** True when the loader's message is a failed download (not a file it could not parse). */
export function looksLikeDownloadFailure(detail) {
  return DOWNLOAD_FAILURE.test(String(detail || ""));
}

/**
 * The error-card context for a failed model URL: ``{ status }`` for an HTTP answer other than 200,
 * ``{ kind: "network" }`` when nothing answered, or a ``detail`` saying the file downloads but is not a
 * readable model. Null when the URL is not a web address.
 * @param {string} url
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [opts]
 */
export async function probeSceneFile(url, opts = {}) {
  const src = String(url || "");
  if (!/^https?:\/\//i.test(src)) return null;
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  try {
    const response = await fetchImpl(src, {
      method: "GET",
      headers: { Range: "bytes=0-0" },
      cache: "no-store",
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
    });
    const status = Number(response?.status) || 0;
    if (status === 200 || status === 206) {
      return { status: 0, detail: "the file downloads, but it could not be read as a 3D model — Request reprocess rebuilds it" };
    }
    return { status, detail: `HTTP ${status} for ${src.split("?")[0].split("/").pop() || "the model file"}` };
  } catch {
    return { kind: "network" };
  }
}

export default { looksLikeDownloadFailure, probeSceneFile };
