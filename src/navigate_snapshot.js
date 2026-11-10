/**
 * Safe navigation when opening / switching bids.
 *
 * Full reload is still the authority (manifest URL), but we tear down WebGL
 * first so the next boot isn't stuck behind a half-dead context. Multi-window:
 * `newTab: true` opens another bid without killing the current workspace.
 * It does not enable Remember — a tab-only key stays in this tab.
 */

import { prepareMultiWindowSession } from "./gateway_settings.js";
import { beginOpenAttempt, hrefWithOpenAttempt } from "./open_attempt.js";
import { replaceLocation } from "./state/address.js";

/**
 * Best-effort destroy of the live xeokit Viewer before leaving the page.
 */
export function destroyViewerForNavigation(
  win = typeof window !== "undefined" ? window : null,
) {
  if (!win) return false;
  try {
    const v = win.__luxon_viewer__;
    if (v && typeof v.destroy === "function") {
      try {
        v.scene?.clear?.();
      } catch {
        /* ignore */
      }
      v.destroy();
    }
  } catch {
    /* ignore */
  }
  try {
    delete win.__luxon_viewer__;
  } catch {
    try {
      win.__luxon_viewer__ = undefined;
    } catch {
      /* ignore */
    }
  }
  return true;
}

/**
 * Build the Versions → Open URL for a manifest key (same tab or new tab).
 * @param {string} manifestPublicUrl absolute or site-relative public manifest URL
 * @param {string} [href] current location
 */
export function buildSnapshotNavUrl(manifestPublicUrl, href = typeof location !== "undefined" ? location.href : "") {
  const url = new URL(href || "https://www.mdcc.online/");
  url.searchParams.set("manifest", String(manifestPublicUrl || "").trim());
  url.searchParams.delete("xkt");
  // A previous unapproved review must not describe this manifest.
  url.searchParams.delete("review");
  url.searchParams.delete("prefix");
  url.searchParams.delete("run");
  url.searchParams.delete("source");
  for (const key of ["panel", "instance_id", "case_id", "entry_id", "invocation_id"]) url.searchParams.delete(key);
  return url.toString();
}

/**
 * Navigate to a snapshot URL. Same tab: destroy viewer, then location.replace.
 * New tab: leave current bid running (multi-window).
 * @param {string} href
 * @param {{ newTab?: boolean, window?: Window, assign?: (u: string) => void }} [opts]
 */
export function openSnapshotUrl(href, opts = {}) {
  const target = String(href || "").trim();
  if (!target) return false;
  const win = opts.window || (typeof window !== "undefined" ? window : null);
  if (!win) return false;
  let attemptId = "";
  try {
    attemptId = beginOpenAttempt(target);
  } catch {
    attemptId = "";
  }
  const withAttempt = hrefWithOpenAttempt(target, attemptId);

  if (opts.newTab) {
    try {
      prepareMultiWindowSession();
    } catch {
      /* gateway mirror is best-effort */
    }
    try {
      win.open(withAttempt, "_blank", "noopener,noreferrer");
      return true;
    } catch {
      return false;
    }
  }

  destroyViewerForNavigation(win);
  const go = typeof opts.assign === "function" ? opts.assign : (u) => replaceLocation(win, u);

  try {
    if (typeof win.requestAnimationFrame === "function") {
      win.requestAnimationFrame(() => go(withAttempt));
    } else {
      go(withAttempt);
    }
  } catch {
    go(withAttempt);
  }
  return true;
}
