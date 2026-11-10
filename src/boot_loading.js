/**
 * Boot loading overlay — show/hide + watchdog so bid-switch reloads
 * never trap the operator on a spinner until hard refresh.
 */

import { showBootError } from "./boot_error.js";

export const BOOT_LOADING_ID = "luxon-boot-loading";
export const BOOT_WATCHDOG_MS = 20_000;

let _watchdog = null;
let _hidden = false;

/** Idempotent hide of `#luxon-boot-loading`. */
export function hideBootLoading(doc = typeof document !== "undefined" ? document : null) {
  _hidden = true;
  if (_watchdog) {
    try {
      clearTimeout(_watchdog);
    } catch {
      /* ignore */
    }
    _watchdog = null;
  }
  try {
    const el = doc?.getElementById?.(BOOT_LOADING_ID);
    if (el) {
      el.classList.add("luxon-boot-loading--hide");
      setTimeout(() => {
        try {
          el.remove();
        } catch {
          /* ignore */
        }
      }, 280);
    }
  } catch {
    /* never let teardown throw */
  }
  try {
    const landingUp = Boolean(
      doc?.getElementById?.("luxon-public-landing") ||
        doc?.body?.classList?.contains("luxon-public-landing"),
    );
    if (!landingUp) {
      void import("./tuesday_rail_face.js")
        .then((m) => m.mountTuesdayRail?.({ document: doc }))
        .catch(() => {});
    }
  } catch {
    /* rail is best-effort */
  }
}

/**
 * If boot never reaches Viewer construct, drop the spinner and show recovery.
 * Call once at the start of the boot IIFE (before awaiting auth).
 */
export function armBootLoadingWatchdog(
  opts = {},
  doc = typeof document !== "undefined" ? document : null,
) {
  const ms = Number(opts.ms) > 0 ? Number(opts.ms) : BOOT_WATCHDOG_MS;
  if (_watchdog) {
    try {
      clearTimeout(_watchdog);
    } catch {
      /* ignore */
    }
  }
  _hidden = false;
  _watchdog = setTimeout(() => {
    _watchdog = null;
    if (_hidden) return;
    if (!doc?.getElementById?.(BOOT_LOADING_ID)) return;
    hideBootLoading(doc);
    try {
      showBootError({
        kind: "startup_failed",
        detail: "Startup took too long. Reload, or open the other bid in a new tab.",
        actions: [
          {
            label: "Reload page",
            primary: true,
            onClick: () => {
              try {
                window.location.reload();
              } catch {
                /* ignore */
              }
            },
          },
        ],
      });
    } catch {
      /* notice is best-effort */
    }
  }, ms);
  return () => {
    if (_watchdog) {
      try {
        clearTimeout(_watchdog);
      } catch {
        /* ignore */
      }
      _watchdog = null;
    }
  };
}

/** Test helper — reset module flags between specs. */
export function _resetBootLoadingForTests() {
  if (_watchdog) {
    try {
      clearTimeout(_watchdog);
    } catch {
      /* ignore */
    }
  }
  _watchdog = null;
  _hidden = false;
}
