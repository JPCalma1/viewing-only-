/**
 * Entra sign-out on the identity header.
 *
 * #luxon_shell removes the floating auth pill. The role pill is the
 * RBAC rank on a live /v1/me principal, so sign-out cannot overwrite it.
 * This control is the one product click that calls signOut().
 * After beginLocalLogout, lastMe must not keep painting the old /v1/me.
 */
import { getActiveAccount, signOut } from "./auth.js";
import { currentAuthEpoch, subscribeAuthSession, tabAuthEpoch } from "./credential_session.js";

const ATTR = "data-id-header-signout";

/**
 * @param {HTMLElement} root
 * @param {{ visible: boolean }} opts
 */
export function ensureHeaderSignOut(root, { visible }) {
  if (!(root instanceof HTMLElement)) return;
  let btn = root.querySelector(`[${ATTR}]`);
  if (!visible) {
    btn?.remove();
    return;
  }
  if (btn) return;
  btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute(ATTR, "1");
  btn.className = "id-header-signout id-header-action";
  btn.textContent = "sign out";
  btn.setAttribute("aria-label", "Sign out of this browser");
  btn.addEventListener("click", () => {
    void signOut();
  });
  const role = root.querySelector(".id-header-role");
  if (role && role.parentNode === root) role.after(btn);
  else root.appendChild(btn);
}

/** Drop the painted principal after this-browser logout (no MSAL redirect). */
export function paintLocallySignedOut(root) {
  if (!(root instanceof HTMLElement)) return;
  const subject = root.querySelector(".id-header-subject");
  const role = root.querySelector(".id-header-role");
  const avatar = root.querySelector(".id-header-avatar");
  if (subject) {
    subject.textContent = "Not signed in";
    subject.title = "Signed out of this browser";
    subject.onclick = null;
    subject.onkeydown = null;
    subject.classList.remove("id-header-action");
    subject.removeAttribute("role");
  }
  if (role) {
    role.textContent = "role —";
    role.setAttribute("class", "luxon-pill id-header-role");
    role.onclick = null;
    role.onkeydown = null;
    role.removeAttribute("role");
    role.removeAttribute("aria-label");
  }
  if (avatar instanceof HTMLElement) {
    avatar.textContent = "?";
    avatar.style.display = "none";
  }
  ensureHeaderSignOut(root, { visible: false });
}

/**
 * True when refresh must not revive lastMe / "Signing in…".
 * Epoch > 0 means this origin already ended a session.
 */
export function forgetHeldPrincipal(root) {
  if (getActiveAccount()) return false;
  if (currentAuthEpoch() <= 0 && tabAuthEpoch() <= 0) return false;
  paintLocallySignedOut(root);
  return true;
}

/** Clear a held principal as soon as beginLocalLogout notifies. */
export function bindHeaderLogout(root, { onLogout } = {}) {
  return subscribeAuthSession((detail) => {
    if (detail?.type !== "logout") return;
    try {
      onLogout?.();
    } catch {
      /* holder cleanup is best-effort */
    }
    paintLocallySignedOut(root);
  });
}
