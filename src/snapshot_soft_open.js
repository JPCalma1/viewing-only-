import { openStatusLine, readSnapshotEvidence } from "./snapshot_evidence.js";

/**
 * Soft-open a ?manifest= snapshot when 3D/XKT is missing.
 *
 * UAT July 27: Open appeared to "stick" on the landing canvas because main.js
 * early-returned before Data/BOQ hydrate. Soft-open keeps full chrome, fills
 * evidence panels from the manifest, and leaves an honest "no 3D" status so
 * operators can still reach Parts → Pattern after Process.
 */

/**
 * @param {{
 *   manifestData?: object|null,
 *   populateDataPanel?: () => void,
 *   maybeLoadBoqPreview?: () => Promise<unknown>|void,
 *   maybeLoadScopePreview?: () => Promise<unknown>|void,
 *   setStatus?: (s: string) => void,
 *   openVersions?: () => void,
 *   rememberLastProject?: (args: { manifestUrl: string, project: string, bid: string }) => void,
 *   rawManifest?: string,
 *   guestMode?: boolean,
 *   project?: string,
 *   bid?: string,
 *   statusMessage?: string,
 *   skipOpenVersions?: boolean,
 * }} opts
 * @returns {{ hydrated: boolean }}
 */
export function hydrateSoftOpenSnapshot(opts = {}) {
  const hasManifest = Boolean(opts.manifestData && typeof opts.manifestData === "object");
  if (hasManifest && typeof opts.populateDataPanel === "function") {
    try {
      opts.populateDataPanel();
    } catch {
      /* hydrate is best-effort */
    }
  }
  if (typeof opts.maybeLoadBoqPreview === "function") {
    try {
      void opts.maybeLoadBoqPreview();
    } catch {
      /* ignore */
    }
  }
  if (typeof opts.maybeLoadScopePreview === "function") {
    try {
      void opts.maybeLoadScopePreview();
    } catch {
      /* ignore */
    }
  }
  if (opts.pinHost) {
    // NS-213: the notice module loads on demand so the entry chunk does not carry it.
    void import("./scene/scene_pin_notice.js")
      .then((m) => m.paintScenePinNotice(opts.pinHost, opts.versionManifests, opts.manifestData, opts))
      .catch(() => {});
  }
  if (typeof opts.setStatus === "function") {
    if (typeof opts.statusMessage === "string" && opts.statusMessage.trim()) {
      opts.setStatus(opts.statusMessage.trim());
    } else {
      opts.setStatus(
        hasManifest
          ? openStatusLine(readSnapshotEvidence(opts.manifestData))
          : "Opened — the manifest was not read. Pick another snapshot in Versions.",
      );
    }
  }
  if (
    !opts.guestMode &&
    opts.rawManifest &&
    typeof opts.rememberLastProject === "function"
  ) {
    try {
      opts.rememberLastProject({
        manifestUrl: String(opts.rawManifest),
        project: String(opts.project || ""),
        bid: String(opts.bid || ""),
      });
    } catch {
      /* ignore */
    }
  }
  // Default off — auto-opening Versions yanked the operator off the canvas
  // after Open (stage DoD silent bar). Callers that still want the yank must
  // pass skipOpenVersions: false explicitly (none in production today).
  // NS-220/NS-228 faces load only when a caller passes their host (none in production today), so the
  // entry chunk does not carry them.
  if (opts.snapshotHost) {
    import("./scene/snapshot_diff.js")
      .then((m) =>
        m.paintSnapshotDiffIfEnabled(opts.snapshotHost, opts.snapshotBase, opts.snapshotNext, opts.snapshotDrawn, {
          document: opts.document,
          canvas: opts.snapshotCanvas,
          search: opts.search,
          preselected: opts.snapshotKeys,
        }),
      )
      .catch(() => {
        /* a diff paint never fails the open */
      });
  }
  if (opts.skipOpenVersions === false && typeof opts.openVersions === "function") {
    try {
      opts.openVersions();
    } catch {
      /* ignore */
    }
  }
  if (opts.packHost) {
    import("./scene/pack_scene_notice.js")
      .then((m) => m.paintIssuedPack(opts.packHost, opts.packRecord, opts))
      .catch(() => {
        /* the pack line must not block open */
      });
  }
  return { hydrated: hasManifest };
}
