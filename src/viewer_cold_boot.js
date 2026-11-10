/**
 * Cold boot: Arrive paints before MSAL initialize (L-FW-02).
 * Entra redirect return and signed-in resume keep the old order.
 * Public brochure is import() — not the employee entry graph.
 */

import { armBootLoadingWatchdog, hideBootLoading } from "./boot_loading.js";
import { showBootError } from "./boot_error.js";
import { bootstrapAuth, isAuthEnabled, signOut } from "./auth.js";
import { shouldBootstrapAuth } from "./guest_mode.js";
import { shouldPaintPublicLandingBeforeAuth } from "./auth_redirect_return.js";

export async function startViewerColdBoot({
  guestMode = false,
  href = typeof window !== "undefined" ? window.location.href : "",
  main,
  setStatus,
  mountAuthIndicator,
  bootstrapOnboarding,
}) {
  armBootLoadingWatchdog();
  const authEnabled = isAuthEnabled();
  let painted = false;
  if (shouldPaintPublicLandingBeforeAuth({ authEnabled, guestMode, href })) {
    const { haltForPublicGuest } = await import("./public_guest_boot.js");
    haltForPublicGuest({
      authEnabled: true,
      account: null,
      guestMode: Boolean(guestMode),
    });
    painted = true;
  }

  /** @type {{ enabled?: boolean, account?: object|null }} */
  let auth = { enabled: false, account: null };
  try {
    auth = shouldBootstrapAuth(guestMode) ? await bootstrapAuth() : { enabled: false };
    if (auth.enabled && auth.account) {
      if (painted) {
        const { dismissPublicLanding } = await import("./public_landing.js");
        dismissPublicLanding();
      }
      mountAuthIndicator(auth.account);
      void bootstrapOnboarding().catch(() => {});
    } else if (auth.enabled && !auth.account) {
      setStatus("MDCC — sign in to open the ops portal");
    }
  } catch (e) {
    const code = e?.message || String(e);
    hideBootLoading();
    if (code === "domain_not_allowed") {
      setStatus(
        "Access denied: your account is not in the allowed Entra ID domain. " +
          "Contact your administrator.",
      );
      showBootError({
        kind: "domain_not_allowed",
        actions: [
          { label: "Sign in with another account", primary: true, onClick: () => { void signOut(); } },
          { label: "Reload page", onClick: () => { try { window.location.reload(); } catch { /* ignore */ } } },
        ],
      });
    } else {
      setStatus(`Sign-in error: ${code}`);
      showBootError({
        kind: "signin_failed",
        detail: code,
        actions: [
          { label: "Try again", primary: true, onClick: () => { try { window.location.reload(); } catch { /* ignore */ } } },
        ],
      });
    }
    return;
  }
  if (!(auth.enabled && auth.account)) {
    const { haltForPublicGuest } = await import("./public_guest_boot.js");
    if (
      haltForPublicGuest({
        authEnabled: Boolean(auth.enabled),
        account: auth.account || null,
        guestMode: Boolean(guestMode),
      })
    ) {
      return;
    }
  }
  Promise.resolve(main()).catch((err) => {
    console.error("[luxon-main] startup failed", err);
    const detail = err instanceof Error ? err.message : String(err);
    setStatus(`Error: ${detail}`);
    hideBootLoading();
    showBootError({ kind: "startup_failed", detail });
  });
}
