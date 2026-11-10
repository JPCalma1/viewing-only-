/**
 * Approver honesty — named ACL counts plus the default-class grant (G3).
 *
 * Field (2026-09-07): the production ACL named one user; the face said
 * everyone else hits 403 at Approve. Live default classes (`design_director`
 * on `mdcc`) grant approver to every unlisted org sign-in on that project —
 * so the 403 sentence became a lie. `GET /v1/admin/console/health` now
 * carries `acl.default_grant_approver_on` / `_global` beside the counts.
 * This leaf says the grant when it is on; the 403 line only when it is not.
 *
 * Admin-only read: a 401/403 (non-admin) paints nothing. Counts only, never names.
 */

import { tr } from "./i18n.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";

export const APPROVER_HONESTY_ATTR = "data-approver-honesty";

/** First Entra required-domain token. Empty when the glance omitted it. */
export function firstRequiredDomain(csv) {
  return (
    String(csv || "")
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .find(Boolean) || ""
  );
}

/**
 * @param {object|null|undefined} health tech.console.health.v1 payload
 * @returns {{
 *   hazard: boolean,
 *   grantOn: boolean,
 *   grantGlobal: boolean,
 *   approvers: number,
 *   defaultRole: string,
 *   domain: string,
 *   slug: string,
 *   text: string,
 * }}
 */
export function approverHonestyView(health) {
  const acl = health?.acl && typeof health.acl === "object" ? health.acl : {};
  const guest = health?.guest_defaults && typeof health.guest_defaults === "object" ? health.guest_defaults : {};
  const entra = health?.entra && typeof health.entra === "object" ? health.entra : {};
  const approvers = Number(acl.approvers_total);
  const known = Number.isFinite(approvers);
  const grantSlug = String(acl.default_grant_approver_on || "").trim();
  const grantOn = Boolean(grantSlug);
  const grantGlobal = Boolean(acl.default_grant_approver_global);
  const hazard = known ? Boolean(acl.approver_hazard) && !grantOn && !grantGlobal : false;
  const defaultRole = String(guest.default_auth_role || "viewer").trim() || "viewer";
  const domain = firstRequiredDomain(entra.required_domain_csv);
  const namedKey =
    approvers === 1
      ? "{n} named approver elsewhere"
      : "{n} named approvers elsewhere";
  let text = "";
  if (grantGlobal) {
    const head = domain
      ? tr("Everyone signed in at {domain} can Approve on every project (default role) — {named}.")
      : tr("Everyone signed in can Approve on every project (default role) — {named}.");
    text = head
      .replace("{domain}", domain)
      .replace("{named}", tr("{n} named in the ACL").replace("{n}", String(approvers)));
  } else if (grantOn) {
    const head = domain
      ? tr("Everyone signed in at {domain} approves on {slug} (default classes) — {named}.")
      : tr("Everyone signed in approves on {slug} (default classes) — {named}.");
    text = head
      .replace("{domain}", domain)
      .replace("{slug}", grantSlug)
      .replace("{named}", tr(namedKey).replace("{n}", String(approvers)));
  } else if (hazard) {
    text = tr(
      "Only {n} approver on this platform — everyone else signs in as {role} and hits 403 at Approve (Hand over · PO confirm · Promote). Add approvers.",
    )
      .replace("{n}", String(approvers))
      .replace("{role}", defaultRole);
  } else if (known) {
    text = tr("{n} approvers can Approve — Hand over is reachable for more than one person.").replace(
      "{n}",
      String(approvers),
    );
  }
  return {
    hazard,
    grantOn,
    grantGlobal,
    approvers: known ? approvers : 0,
    defaultRole,
    domain,
    slug: grantSlug,
    text,
  };
}

/**
 * Paint (or repaint) the honesty line. Nothing is painted when the payload is
 * absent (non-admin) — idempotent per host.
 * @param {HTMLElement|null} host
 * @param {object|null|undefined} health
 * @param {{ document?: Document, techHref?: string }} [opts]
 */
export function paintApproverHonesty(host, health, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let line = host.querySelector(`[${APPROVER_HONESTY_ATTR}]`);
  const view = approverHonestyView(health);
  if (!view.text) {
    if (line) line.remove();
    return null;
  }
  if (!line) {
    line = doc.createElement("p");
    line.setAttribute(APPROVER_HONESTY_ATTR, "1");
    line.className = "approver-honesty";
    line.style.cssText = "font-size:var(--lux-fs-sm, 0.875rem);margin:4px 0;line-height:1.4";
    host.appendChild(line);
  }
  const grant = view.grantOn || view.grantGlobal;
  line.dataset.hazard = view.hazard ? "1" : "0";
  line.dataset.grant = grant ? "1" : "0";
  line.style.color = view.hazard
    ? "#ffb3b3"
    : grant
      ? "#ffcc80"
      : "var(--lux-text-muted, #9aa1ad)";
  line.replaceChildren();
  line.appendChild(doc.createTextNode(view.text));
  if (view.hazard || grant) {
    const a = doc.createElement("a");
    a.href = opts.techHref || "/?face=tech";
    a.textContent = ` ${tr("Open Tech Console →")}`;
    a.title = grant
      ? tr("Keep or narrow OPENCLAW_DEFAULT_AUTH_CLASSES on the DO env — the named ACL is not the whole grant.")
      : tr("Add approvers on the Tech Console ACL (Spaces source) or the DO env OPENCLAW_PROJECT_ACL_JSON.");
    a.style.cssText = "color:#8ab4f8;text-decoration:underline;text-underline-offset:2px;margin-left:4px";
    line.appendChild(a);
  }
  return line;
}

export function clearApproverHonesty(host) {
  host?.querySelector?.(`[${APPROVER_HONESTY_ATTR}]`)?.remove();
}

async function _fetchHealth() {
  const auth = await resolveGatewayAuth();
  if (!auth?.configured) return null;
  const base = String(auth.gatewayUrl || "").replace(/\/+$/, "");
  const r = await fetchWithDeadline(`${base}/v1/admin/console/health`, {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (!r.ok) return null; // 401/403 = not admin — paint nothing, honestly
  return r.json();
}

/**
 * Read the admin glance and paint. Non-admins (401/403) and failures paint nothing.
 * @param {HTMLElement|null} host
 * @param {{ fetchHealth?: () => Promise<object|null>, document?: Document, techHref?: string }} [opts]
 */
export async function refreshApproverHonesty(host, opts = {}) {
  if (!host) return null;
  const fetchHealth = typeof opts.fetchHealth === "function" ? opts.fetchHealth : _fetchHealth;
  let health = null;
  try {
    health = await fetchHealth();
  } catch {
    health = null;
  }
  if (host.isConnected === false) return null;
  return paintApproverHonesty(host, health, opts);
}

export default { approverHonestyView, paintApproverHonesty, clearApproverHonesty, refreshApproverHonesty };
