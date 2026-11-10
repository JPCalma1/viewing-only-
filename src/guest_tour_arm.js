/**
 * Guest demo tour arm — Start / Skip, never auto-play.
 *
 * `?demo=1` used to fire the curated 8-step tour after 2.5s with no
 * consent. First-week and prospect landings got hijacked (view-mode
 * flips, panel pops, ~36s of narration). This module paints a choice
 * on the guest host and only starts when the operator clicks Start.
 *
 * Skip persists in localStorage so a refresh does not re-prompt.
 * Start is one-shot for this document (the arm unmounts).
 */

import { tr } from "./i18n.js";

export const GUEST_TOUR_SKIP_KEY = "luxon.guestTour.skipped.v1";
export const GUEST_TOUR_ARM_ID = "guest-tour-arm";

function _storage(explicit) {
  if (explicit !== undefined) return explicit;
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

/** True when this browser already skipped the demo tour. */
export function isGuestTourSkipped(storage) {
  const s = _storage(storage);
  if (!s || typeof s.getItem !== "function") return false;
  try {
    return s.getItem(GUEST_TOUR_SKIP_KEY) === "1";
  } catch {
    return false;
  }
}

/** Persist Skip so a refresh does not re-arm the tour. */
export function markGuestTourSkipped(storage) {
  const s = _storage(storage);
  if (!s || typeof s.setItem !== "function") return false;
  try {
    s.setItem(GUEST_TOUR_SKIP_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

/**
 * Paint Start / Skip. Does not call `start()` until Start is clicked.
 * @param {{ host?: HTMLElement, start?: Function, document?: Document, storage?: Storage|null }} [opts]
 * @returns {{ el: HTMLElement|null, dispose: Function }}
 */
export function armGuestTour(opts = {}) {
  const start = typeof opts.start === "function" ? opts.start : () => {};
  const host = opts.host;
  const doc =
    opts.document ||
    (host && host.ownerDocument) ||
    (typeof document !== "undefined" ? document : null);
  const storage = "storage" in opts ? opts.storage : _storage();

  if (!host || !doc || typeof host.appendChild !== "function") {
    return { el: null, dispose: () => {} };
  }
  if (isGuestTourSkipped(storage)) {
    return { el: null, dispose: () => {} };
  }
  const existing = doc.getElementById(GUEST_TOUR_ARM_ID);
  if (existing) {
    return {
      el: existing,
      dispose() {
        try {
          existing.remove();
        } catch {
          /* ignore */
        }
      },
    };
  }

  const bar = doc.createElement("div");
  bar.id = GUEST_TOUR_ARM_ID;
  bar.setAttribute("data-guest-tour-arm", "1");
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", tr("30-second tour — watch the demo, or skip."));
  bar.setAttribute(
    "style",
    [
      "position:relative",
      "background:#163a66",
      "color:#f5faff",
      "padding:8px 12px",
      "font-size:var(--lux-fs-xs, 0.8rem)",
      "display:flex",
      "flex-wrap:wrap",
      "gap:10px",
      "align-items:center",
      "justify-content:center",
      "border-bottom:1px solid #2d6cc1",
      "z-index:6",
    ].join(";"),
  );

  const label = doc.createElement("span");
  label.textContent = tr("30-second tour — watch the demo, or skip.");
  bar.appendChild(label);

  const startBtn = doc.createElement("button");
  startBtn.type = "button";
  startBtn.dataset.guestTourStart = "1";
  startBtn.textContent = tr("Start tour");
  startBtn.setAttribute(
    "style",
    "background:#f5faff;color:#1f4f8a;border:0;border-radius:4px;padding:4px 12px;font:inherit;font-weight:600;cursor:pointer",
  );
  startBtn.addEventListener("click", () => {
    try {
      bar.remove();
    } catch {
      /* ignore */
    }
    try {
      start();
    } catch {
      /* tour start is best-effort */
    }
  });
  bar.appendChild(startBtn);

  const skipBtn = doc.createElement("button");
  skipBtn.type = "button";
  skipBtn.dataset.guestTourSkip = "1";
  skipBtn.textContent = tr("Skip tour");
  skipBtn.setAttribute(
    "style",
    "background:transparent;color:#f5faff;border:1px solid #f5faff;border-radius:4px;padding:4px 12px;font:inherit;cursor:pointer",
  );
  skipBtn.addEventListener("click", () => {
    markGuestTourSkipped(storage);
    try {
      bar.remove();
    } catch {
      /* ignore */
    }
  });
  bar.appendChild(skipBtn);

  // Sit under the guest banner when both are present (sign-in stays first).
  const banner = host.querySelector("#luxon-guest-banner");
  if (banner && banner.nextSibling) {
    host.insertBefore(bar, banner.nextSibling);
  } else if (banner) {
    host.appendChild(bar);
  } else {
    host.insertBefore(bar, host.firstChild || null);
  }

  return {
    el: bar,
    dispose() {
      try {
        bar.remove();
      } catch {
        /* ignore */
      }
    },
  };
}

export default { armGuestTour, isGuestTourSkipped, markGuestTourSkipped };
