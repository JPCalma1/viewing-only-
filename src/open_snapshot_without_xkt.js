/**
 * Boot path when ?manifest= resolves with no XKT.
 *
 * Prefer owner STEP→glTF (`viewer.primaryGltfUrls`) so Open shows mesh.
 * Otherwise soft-open evidence panels with honest **Opened — no 3D**.
 */

import { hydrateSoftOpenSnapshot } from "./snapshot_soft_open.js";
import { openStatusLine, readSnapshotEvidence } from "./snapshot_evidence.js";
import {
  loadPrimaryGltfCanvas,
  probeGltfMeta,
  readOwnerGltfFiles,
  readPrimaryGltfUrls,
} from "./primary_gltf_open.js";
import {
  markGeometryEmpty,
  markGeometryFailed,
  markGeometryReady,
} from "./viewer_geometry_state.js";
import { setOpenManifest } from "./open_manifest_bridge.js";
import { reasonClause, reasonSentence } from "./reason_words.js";

/** R8: the bid's own summary replaces the empty canvas when there is no 3D model. */
function paintBidSummaryInMiddle(manifestData, opts) {
  void import("./model_less_summary.js").then((m) => m.paintBidSummary(manifestData, opts));
}

/**
 * @param {{
 *   viewer: object,
 *   GLTFLoaderPlugin?: new (viewer: object) => { load: (opts: object) => object },
 *   manifestData?: object|null,
 *   rawManifest?: string,
 *   guestMode?: boolean,
 *   populateDataPanel?: () => void,
 *   maybeLoadBoqPreview?: () => Promise<unknown>|void,
 *   maybeLoadScopePreview?: () => Promise<unknown>|void,
 *   setStatus?: (s: string) => void,
 *   rememberLastProject?: (args: object) => void,
 *   openVersions?: () => void,
 *   prefixProjectBid?: () => { project: string, bid: string },
 *   validateHttpUrl?: (u: string) => string,
 *   mountLandingObject?: (viewer: object) => void,
 *   mountWelcomeCard?: () => void,
 *   fetchFn?: typeof fetch,
 * }} opts
 * @returns {Promise<{ mode: "gltf"|"soft"|"landing" }>}
 */
export async function openSnapshotWithoutXkt(opts = {}) {
  const {
    viewer,
    GLTFLoaderPlugin,
    manifestData,
    rawManifest,
    guestMode,
    populateDataPanel,
    maybeLoadBoqPreview,
    maybeLoadScopePreview,
    setStatus,
    rememberLastProject,
    openVersions,
    prefixProjectBid,
    validateHttpUrl,
    mountLandingObject,
    mountWelcomeCard,
    fetchFn,
  } = opts;

  const failedSnapshotOpen = Boolean(String(rawManifest || "").trim());
  try {
    setOpenManifest(manifestData);
  } catch {
    /* ignore */
  }
  const gltfUrls = readPrimaryGltfUrls(manifestData);
  const gltfUrl = gltfUrls[0] || "";

  if (failedSnapshotOpen && gltfUrl && viewer && GLTFLoaderPlugin) {
    try {
      document.body.classList.remove("luxon-landing");
    } catch {
      /* ignore */
    }
    const { project, bid } =
      typeof prefixProjectBid === "function"
        ? prefixProjectBid()
        : { project: "", bid: "" };
    hydrateSoftOpenSnapshot({
      manifestData,
      populateDataPanel,
      maybeLoadBoqPreview,
      maybeLoadScopePreview,
      setStatus,
      rememberLastProject,
      rawManifest,
      guestMode,
      project,
      bid,
      statusMessage: "Loading STEP preview (glTF)…",
      skipOpenVersions: true,
    });
    const probe = await probeGltfMeta(gltfUrl, fetchFn || fetch);
    if (probe.error) {
      markGeometryFailed();
      setStatus?.(
        `STEP glTF unavailable (${reasonClause(probe.error)}). Re-Process the bid, or check Spaces CDN/CORS.`,
      );
      const m = /HTTP\s+(\d+)/i.exec(probe.error);
      void paintBidSummaryInMiddle(manifestData, {
        bid,
        failure: reasonSentence(probe.error),
        failureCode: probe.error,
      });
      const { showSceneLoadError } = await import("./scene_load_error.js");
      showSceneLoadError({
        sceneLabel: "STEP glTF",
        context: {
          status: m ? Number(m[1]) : 0,
          detail: probe.error,
        },
        onRetry: () => {
          try {
            window.location.reload();
          } catch {
            /* ignore */
          }
        },
        onBack: () => {
          try {
            openVersions?.();
          } catch {
            /* ignore */
          }
        },
      });
      return { mode: "gltf" };
    }
    const ownerFiles = readOwnerGltfFiles(manifestData);
    const firstIdx = ownerFiles.findIndex((f) => f.gltfUrl === gltfUrl);
    loadPrimaryGltfCanvas({
      viewer,
      GLTFLoaderPlugin,
      gltfUrl,
      gltfCount: Math.max(gltfUrls.length, ownerFiles.length),
      partIndex: firstIdx >= 0 ? firstIdx : 0,
      partName: firstIdx >= 0 ? ownerFiles[firstIdx]?.name || "" : "",
      validateHttpUrl,
      markGeometryReady,
      markGeometryFailed,
      setStatus,
      contentLengthBytes: probe.contentLength,
      timingPath: "gltf",
      onRetry: () => {
        try {
          window.location.reload();
        } catch {
          /* ignore */
        }
      },
    });
    if (ownerFiles.length) {
      try {
        const { installOwnerStepOpenUx } = await import("./owner_step_open_ux.js");
        installOwnerStepOpenUx({
          manifest: manifestData,
          viewer,
          GLTFLoaderPlugin,
          setStatus,
          validateHttpUrl,
        });
      } catch (e) {
        console.warn("[luxon] owner STEP Open UX skipped:", e);
      }
    }
    return { mode: "gltf" };
  }

  markGeometryEmpty();
  if (failedSnapshotOpen) {
    try {
      viewer?.__luxonLanding?.dismiss?.();
      document.getElementById("landing_caption")?.remove();
      document.body.classList.remove("luxon-landing");
    } catch {
      /* ignore */
    }
    const { project, bid } =
      typeof prefixProjectBid === "function"
        ? prefixProjectBid()
        : { project: "", bid: "" };
    // Do not yank Versions / Bring-in — yellow What's next owns the click.
    // Back on the load-error face still opens Versions when the operator asks.
    void paintBidSummaryInMiddle(manifestData, { bid });
    hydrateSoftOpenSnapshot({
      manifestData,
      populateDataPanel,
      maybeLoadBoqPreview,
      maybeLoadScopePreview,
      setStatus,
      rememberLastProject,
      rawManifest,
      guestMode,
      project,
      bid,
      skipOpenVersions: true,
      ...(manifestData
        ? { statusMessage: openStatusLine(readSnapshotEvidence(manifestData)) }
        : {}),
    });
    return { mode: "soft" };
  }

  if (typeof mountLandingObject === "function" && viewer) {
    try {
      mountLandingObject(viewer);
    } catch (e) {
      console.warn("[luxon] landing object mount failed:", e);
    }
  }

  if (typeof mountWelcomeCard === "function") {
    mountWelcomeCard();
  }
  return { mode: "landing" };
}
