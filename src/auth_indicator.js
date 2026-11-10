/**
 * Auth status indicator — the signed-in UPN pill + sign-out button.
 *
 * Extracted verbatim from main.js (which is at its file-budget ceiling) so the
 * post-auth wiring can live in focused modules. Mounted by the boot IIFE once
 * `bootstrapAuth()` resolves with an account.
 */

import { signOut } from "./auth.js";

export function mountAuthIndicator(account) {
  if (!account) return;
  // Identity header already shows who is signed in + sign-out. A second
  // floating UPN pill on cold land was pure chrome noise.
  if (
    typeof document !== "undefined" &&
    (document.getElementById("luxon_shell") ||
      document.querySelector("[data-shell-region='header']") ||
      document.body?.classList?.contains("luxon-landing"))
  ) {
    document.getElementById("auth_indicator")?.remove();
    return;
  }
  const toolbar = document.querySelector(".topbar, .toolbar, header, body");
  if (!toolbar) return;
  let host = document.getElementById("auth_indicator");
  if (!host) {
    host = document.createElement("div");
    host.id = "auth_indicator";
    host.style.cssText =
      "position:fixed;top:48px;right:8px;z-index:60;font-size:var(--lux-fs-xs, 0.8rem);" +
      "background:#1f232b;color:#d2d6dc;border:1px solid #2c2f36;" +
      "border-radius:4px;padding:3px 8px;display:flex;align-items:center;" +
      "gap:6px;font-family:ui-sans-serif,system-ui,sans-serif";
    document.body.appendChild(host);
  }
  host.innerHTML = "";
  const upn = document.createElement("span");
  upn.textContent = account.username || "(signed in)";
  upn.title = `Entra ID: ${account.username || ""}`;
  host.appendChild(upn);
  const out = document.createElement("button");
  out.type = "button";
  out.textContent = "Sign out";
  out.style.cssText =
    "background:#2c5fb8;color:#fff;border:1px solid #3771d6;" +
    "border-radius:3px;padding:1px 6px;font-size:var(--lux-fs-xs, 0.8rem);cursor:pointer";
  out.addEventListener("click", () => {
    void signOut();
  });
  host.appendChild(out);
}
