/**
 * S10-1 — Guest mode (no-auth demo landing).
 *
 * The platform is a live construction OS, not a BIM viewer. Before
 * this slice the only way to see anything was to open it with an
 * explicit ``?manifest=…`` URL (and, in production, sign in via
 * Entra). That's a hard sell for prospects / new employees /
 * stakeholders: nothing to look at without a guided handoff.
 *
 * Guest mode is opt-in at the URL: ``?demo=1`` (or
 * ``?manifest=demo``) loads a curated public publish from a
 * read-only Spaces prefix. Mutation endpoints are hidden in the UI
 * (the EA panel's accept/reject buttons, the apply-proposals admin
 * button, the upload portal, etc. all gate on ``canApprove`` /
 * ``canAdmin`` callbacks — guest mode pins these to ``false``).
 *
 * Doctrine:
 *   - Guest mode never bypasses auth on the *gateway*. It just
 *     points the viewer at a published artifact that doesn't need
 *     auth (the demo Spaces prefix is read-only and indexed in
 *     ``luxon-bids/demo/<bid>``).
 *   - Guest mode never silently uploads, decides, or applies.
 *     Every mutation button is hidden; a "Sign in to save changes"
 *     CTA replaces them.
 *   - Operators can flip the demo manifest URL via
 *     ``VITE_DEMO_MANIFEST_URL`` at build time, or via the
 *     ``?demo_manifest=…`` query parameter for ad-hoc previews.
 *
 * Pure layer + small DOM helper. Unit-tested via vitest; the DOM
 * helper is exercised through ``mountGuestBanner`` with an injected
 * host element.
 */

import { tr } from "./i18n.js";

const _GUEST_FLAGS = ["1", "true", "yes", "on"];

/** True if the URL signals guest mode. */
export function isGuestModeRequested(href) {
  try {
    const url = new URL(String(href || ""));
    const demo = String(url.searchParams.get("demo") || "").toLowerCase().trim();
    if (_GUEST_FLAGS.includes(demo)) return true;
    const manifest = String(url.searchParams.get("manifest") || "").toLowerCase().trim();
    if (manifest === "demo") return true;
    return false;
  } catch {
    return false;
  }
}

/** Guest/demo sessions must mount read-only without starting Entra redirect. */
export function shouldBootstrapAuth(guestMode) {
  return !Boolean(guestMode);
}

/**
 * Resolve the demo manifest URL with this precedence:
 *   1. ``?demo_manifest=…`` query parameter (ad-hoc previews)
 *   2. ``VITE_DEMO_MANIFEST_URL`` build-time env (production default)
 *   3. ``opts.fallback`` (the caller's hard-coded last-resort URL)
 *
 * Returns an empty string when nothing resolves; the caller must
 * decide how to surface "demo not configured".
 */
export function resolveDemoManifestUrl({ href = "", env = {}, fallback = "" } = {}) {
  try {
    const url = new URL(String(href || ""));
    const fromQuery = String(url.searchParams.get("demo_manifest") || "").trim();
    if (fromQuery) return fromQuery;
  } catch {
    /* ignore malformed href */
  }
  const fromEnv = String(env.VITE_DEMO_MANIFEST_URL || "").trim();
  if (fromEnv) return fromEnv;
  return String(fallback || "").trim();
}

/**
 * Build the role-gating callbacks the drawer expects. In guest mode
 * every mutation capability is denied — guest mode never expands
 * access regardless of what an upstream auth layer believes. Only
 * the implicit ``viewer`` role is granted so read-only panels still
 * render.
 *
 * The optional ``base`` argument is accepted for symmetry with
 * ``buildSignedInRoleGates``-shaped callers but its values are
 * ignored: guests get viewer-only, full stop.
 */
export function buildGuestRoleGates(_base = {}) {
  return {
    canExecute: () => false,
    canApprove: () => false,
    canAdmin: () => false,
    hasRole: (role) =>
      String(role || "").toLowerCase().trim() === "viewer",
  };
}

const BANNER_ID = "luxon-guest-banner";

/**
 * Render a small, dismissible guest-mode banner inside ``host``.
 * Returns a handle with ``dispose()`` for tests + a ``signInUrl``
 * getter so callers can route the sign-in CTA elsewhere if needed.
 *
 * The banner does NOT mount its own MSAL flow; it dispatches a
 * ``luxon:request-sign-in`` custom event that ``auth.js`` (or any
 * future replacement) can listen for. Keeping these decoupled means
 * the demo bundle can stay free of any actual auth provider.
 *
 * @param {HTMLElement} host
 * @param {{ manifestUrl?: string, signInLabel?: string, dpaUrl?: string }} [opts]
 */
export function mountGuestBanner(host, opts = {}) {
  if (!host || typeof host.appendChild !== "function") {
    return { dispose: () => {} };
  }
  if (host.querySelector(`#${BANNER_ID}`)) {
    return { dispose: () => {} };
  }
  const banner = document.createElement("div");
  banner.id = BANNER_ID;
  banner.setAttribute("data-luxon-guest", "1");
  banner.setAttribute(
    "style",
    [
      "position:relative",
      "background:#1f4f8a",
      "color:#f5faff",
      "padding:8px 12px",
      "font-size:var(--lux-fs-xs, 0.8rem)",
      "display:flex",
      "gap:12px",
      "align-items:center",
      "justify-content:center",
      "border-bottom:1px solid #2d6cc1",
      "z-index:6",
    ].join(";"),
  );

  const label = document.createElement("span");
  label.textContent = tr(
    "Demo mode — public read-only publish. Sign in to act on proposals or upload.",
  );
  banner.appendChild(label);

  const signInLabel = String(opts.signInLabel || "Sign in").trim();
  const signInBtn = document.createElement("button");
  signInBtn.type = "button";
  signInBtn.textContent = tr(signInLabel);
  signInBtn.setAttribute(
    "style",
    "background:#f5faff;color:#1f4f8a;border:0;border-radius:4px;padding:4px 12px;font:inherit;font-weight:600;cursor:pointer",
  );
  signInBtn.addEventListener("click", () => {
    try {
      window.dispatchEvent(
        new CustomEvent("luxon:request-sign-in", {
          detail: { source: "guest_banner" },
        }),
      );
    } catch {
      /* CustomEvent unsupported on very old browsers */
    }
  });
  banner.appendChild(signInBtn);

  if (opts.dpaUrl) {
    const dpa = document.createElement("a");
    dpa.href = String(opts.dpaUrl);
    dpa.target = "_blank";
    dpa.rel = "noopener noreferrer";
    dpa.textContent = tr("Data agreement");
    dpa.setAttribute(
      "style",
      "color:#f5faff;text-decoration:underline;font-size:var(--lux-fs-xs, 0.8rem)",
    );
    banner.appendChild(dpa);
  }

  host.insertBefore(banner, host.firstChild || null);

  return {
    el: banner,
    dispose() {
      try {
        banner.remove();
      } catch {
        /* ignore */
      }
    },
  };
}
