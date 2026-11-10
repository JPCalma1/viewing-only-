/**
 * Versions list paint fingerprint — quiet Process polls must not rebuild DOM
 * when the snapshot list + wait chrome are unchanged (blink / flake).
 */

import {
  isCurrentVersionManifest,
  isOpenableViewerManifest,
  openableRunIdsFromVersions,
  versionsOpenableSignal,
} from "./versions_openable.js";
import {
  newestOpenableManifestKey,
  resolveProcessWaitPaint,
  versionsListStatusAfterLoad,
} from "./versions_process_ux.js";

/**
 * @param {Array<Record<string, unknown>>} versions
 * @param {{
 *   showWaiting?: boolean,
 *   waitPrefix?: string,
 *   statusText?: string,
 *   timedOut?: boolean,
 *   currentManifestUrl?: string,
 * }} [opts]
 * @returns {string}
 */
export function versionsListPaintKey(versions, opts = {}) {
  const rows = Array.isArray(versions) ? versions : [];
  return JSON.stringify({
    w: Boolean(opts.showWaiting),
    wp: String(opts.waitPrefix || ""),
    st: String(opts.statusText || ""),
    to: Boolean(opts.timedOut),
    armed: Boolean(opts.armed),
    phase: String(opts.serverPhase || ""),
    m: String(opts.currentManifestUrl || ""),
    rows: rows.map((v) => [
      String(v?.runId || ""),
      String(v?.manifestKey || ""),
      String(v?.lastModified || ""),
      Number(v?.sizeBytes) || 0,
      Boolean(v?.openable),
    ]),
  });
}

/**
 * Resolve wait + status + paint key after a versions fetch — no DOM.
 * @param {{
 *   versions: Array<Record<string, unknown>>,
 *   atomWaiting?: boolean,
 *   processWait: {
 *     isActive: () => boolean,
 *     isSatisfied: (ids: Iterable<string>) => boolean,
 *     isTimedOut?: (maxMs?: number) => boolean,
 *     prefix?: () => string,
 *     clear?: () => void,
 *   },
 *   noteOpenableIds?: (ids: string[]) => void,
 *   currentManifestUrl?: string,
 * }} input
 */
export function resolveVersionsListLoadState(input) {
  const versions = Array.isArray(input.versions) ? input.versions : [];
  const signal = versionsOpenableSignal(versions);
  const openableIds = openableRunIdsFromVersions(versions);
  try {
    input.noteOpenableIds?.(openableIds);
  } catch {
    /* best-effort */
  }
  const serverPhase = String(input.processWait?.serverPhase?.() || "");
  let paint = resolveProcessWaitPaint({
    atomWaiting: Boolean(input.atomWaiting),
    processWait: input.processWait,
    openableRunIds: openableIds,
  });
  // A named server failure, completion, or unknown reading is not a busy wait.
  if (serverPhase === "failed" || serverPhase === "completed" || serverPhase === "unknown") {
    paint = {
      showWaiting: false,
      stopWait: serverPhase !== "unknown",
      waitDone: serverPhase === "completed",
      timedOut: false,
    };
  }
  const showWaiting = paint.showWaiting;
  let elapsedMs = 0;
  try {
    elapsedMs = Number(input.processWait?.elapsedMs?.()) || 0;
  } catch {
    /* optional accessor */
  }
  const curUrl = String(input.currentManifestUrl || "").trim();
  const newestKey = newestOpenableManifestKey(versions, (key, row) => isOpenableViewerManifest(key, row));
  const opened = Boolean(newestKey) && isCurrentVersionManifest(newestKey, curUrl);
  const st = versionsListStatusAfterLoad({
    openableCount: signal.openableCount,
    receiptCount: signal.receiptCount,
    waiting: showWaiting,
    waitDone: paint.waitDone,
    timedOut: paint.timedOut,
    failed: serverPhase === "failed",
    snapshotCount: versions.length,
    elapsedMs,
    opened,
    hasGeometry: Boolean(input.hasGeometry),
  });
  const paintKey = versionsListPaintKey(versions, {
    showWaiting,
    waitPrefix: String(input.processWait?.prefix?.() || ""),
    statusText: st.text,
    timedOut: paint.timedOut,
    armed: Boolean(input.processWait?.isActive?.()),
    serverPhase,
    currentManifestUrl: String(input.currentManifestUrl || ""),
  });
  return {
    signal,
    openableIds,
    paint,
    st,
    showWaiting,
    paintKey,
    hasOpenable: Boolean(signal.hasOpenable),
    needsProcess: Boolean(signal.needsProcess),
  };
}

/**
 * @param {{ quiet?: boolean, paintKey?: string, lastPaintKey?: string, rowCount?: number }} opts
 * @returns {boolean}
 */
export function shouldSkipVersionsPaint(opts = {}) {
  if (!opts.quiet) return false;
  if (!opts.lastPaintKey || opts.paintKey !== opts.lastPaintKey) return false;
  return Number(opts.rowCount) > 0;
}
