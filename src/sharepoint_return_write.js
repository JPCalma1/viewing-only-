/**
 * Return write consent — do not POST without a write Graph token.
 *
 * Bind · Pull use read scopes. Return needs Files.ReadWrite.All.
 * An empty assertion is consent, not a SITE_IDS miss. Never fall back
 * to the gateway app.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { GRAPH_ASSERTION_HEADER } from "./sharepoint_graph_assertion.js";

export const RETURN_WRITE_CONSENT =
  "Return needs SharePoint write access (Files.ReadWrite.All). Sign in and accept write access, then Return again. An administrator may consent those delegated Graph permissions on the platform's app registration for OBO.";

export const RETURN_SIGN_IN_THEN = "Sign in, then Return again →";

export const RETURN_WRITE_PERMISSION =
  "Your Microsoft account cannot write that library. Sign in again and accept Files.ReadWrite.All, or ask the owner to share it, then Return again.";

/**
 * @param {Record<string, string> | null | undefined} headers
 * @returns {boolean}
 */
export function hasGraphAssertion(headers) {
  if (!headers || typeof headers !== "object") return false;
  const key = Object.keys(headers).find((k) => k.toLowerCase() === GRAPH_ASSERTION_HEADER.toLowerCase());
  return Boolean(key && String(headers[key] || "").trim());
}

export function returnWriteSignIn() {
  try {
    window.dispatchEvent(
      new CustomEvent("luxon:request-sign-in", { detail: { source: "return_write" } }),
    );
  } catch {
    /* best-effort */
  }
}

/**
 * @param {unknown} msg
 * @returns {"consent"|"permission"|""}
 */
export function classifyReturnWriteFailure(msg) {
  const raw = String(msg || "");
  if (/allowlist|SITE_IDS/i.test(raw)) return "";
  if (/consent|write access|Files\.ReadWrite|identity.?needed|Sign in with Microsoft and accept/i.test(raw)) {
    return "consent";
  }
  if (/Graph 403|accessDenied|cannot write|cannot read that library|delegated/i.test(raw)) {
    return "permission";
  }
  return "";
}

/**
 * @param {(tag: string, opts?: object) => HTMLElement} el
 * @param {{ document?: Document, message?: string }} [opts]
 * @returns {HTMLElement[]}
 */
export function returnWriteConsentNodes(el, opts = {}) {
  const doc = opts.document || document;
  const fail = el("div", { text: tr(opts.message || RETURN_WRITE_CONSENT) });
  fail.dataset.returnWriteConsent = "1";
  const paths = el("div");
  paths.appendChild(
    pathwayButton(tr(RETURN_SIGN_IN_THEN), { id: "chat" }, {
      document: doc,
      next: true,
      onClick: returnWriteSignIn,
    }),
  );
  return [fail, paths];
}
