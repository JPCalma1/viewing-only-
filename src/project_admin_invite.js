/**
 * Project-admin invite — Help surface for the Spaces ACL overlay.
 * Entra stays identity. Overlay never creates guests and never grants admin.
 */

import { bidContext } from "./state/stores.js";
import { tr } from "./i18n.js";

export const PROJECT_ADMIN_INVITE_FACE =
  "A project operator can append a teammate onto this project. Entra stays the sign-in. Overlay is add-only and never grants admin.";

export const PROJECT_ADMIN_INVITE_NOT =
  "Not Tech Console ACL PUT. Not an Entra guest create. Not an AEP AI people roster. Not a silent tenant walker.";

export const PROJECT_ADMIN_INVITE_AA =
  "Approver is the Assembly Architect seat (Design Director) — not a new rank.";

export const OVERLAY_ROLES = Object.freeze(["viewer", "operator", "approver"]);

function projectFromContext(ctx) {
  return String(ctx?.project || ctx?.projectSlug || "").trim();
}

let _gwFn;
async function _gw(path, init = {}) {
  const fn = _gwFn || (_gwFn = (await import("./gateway/client.js")).gatewayFetch);
  return fn(path, init, { panel: "project_admin_invite" });
}

/**
 * @param {HTMLElement} host
 * @param {{ document?: Document, fetchImpl?: typeof fetch, getProject?: () => string }} [opts]
 * @returns {() => void}
 */
export function mountProjectAdminInvite(host, opts = {}) {
  const doc = opts.document || host?.ownerDocument || document;
  if (!host) return () => {};
  const box = doc.createElement("section");
  box.dataset.sosDyn = "1";
  box.dataset.projectAdminInvite = "1";
  box.style.cssText = "margin:12px 0 0;padding:8px 10px;border:1px solid #3a404a;border-radius:6px;";
  const title = doc.createElement("div");
  title.style.cssText = "font-weight:600;font-size:var(--lux-fs-xs, 0.8rem);color:#e8eef8";
  title.textContent = tr("Invite a teammate on this project");
  box.appendChild(title);
  const face = doc.createElement("p");
  face.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:4px 0";
  face.textContent = tr(PROJECT_ADMIN_INVITE_FACE);
  box.appendChild(face);
  const not = doc.createElement("p");
  not.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin:0 0 8px";
  not.textContent = tr(PROJECT_ADMIN_INVITE_NOT);
  box.appendChild(not);
  const aa = doc.createElement("p");
  aa.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:0 0 8px";
  aa.textContent = tr(PROJECT_ADMIN_INVITE_AA);
  box.appendChild(aa);

  const project = String(
    (typeof opts.getProject === "function"
      ? opts.getProject()
      : projectFromContext(bidContext.get?.() || null)) || "",
  ).trim();
  if (!project) {
    const empty = doc.createElement("p");
    empty.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:0";
    empty.textContent = tr("Open a bid first — Add Files names the project.");
    box.appendChild(empty);
    host.appendChild(box);
    return () => box.remove();
  }

  const email = doc.createElement("input");
  email.type = "email";
  email.placeholder = tr("Work email");
  email.setAttribute("aria-label", tr("Work email"));
  email.style.cssText = "display:block;width:100%;margin:4px 0;font-size:var(--lux-fs-xs, 0.8rem)";
  const role = doc.createElement("select");
  role.setAttribute("aria-label", tr("Overlay role"));
  role.style.cssText = "display:block;margin:4px 0;font-size:var(--lux-fs-xs, 0.8rem)";
  for (const r of OVERLAY_ROLES) {
    const opt = doc.createElement("option");
    opt.value = r;
    opt.textContent = r;
    role.appendChild(opt);
  }
  const submit = doc.createElement("button");
  submit.type = "button";
  submit.className = "panel-quick-btn";
  submit.textContent = tr("Append overlay role");
  const status = doc.createElement("p");
  status.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:6px 0 0";
  status.dataset.inviteStatus = "1";

  submit.addEventListener("click", async () => {
    const addr = String(email.value || "").trim();
    const grant = String(role.value || "").trim();
    status.textContent = tr("Sending invite…");
    try {
      const doFetch = opts.fetchImpl || _gw;
      const r = await doFetch("/v1/project-acl/invite", {
        method: "POST",
        body: JSON.stringify({ project, email: addr, role: grant }),
        headers: { "Idempotency-Key": `invite-${project}-${addr}-${grant}` },
      });
      if (r.status === 404) {
        status.textContent = tr(
          "Overlay is off — root ACL is not configured. IT still owns the env JSON.",
        );
        return;
      }
      if (!r.ok) {
        const detail = await r.text().catch(() => "");
        status.textContent = `${tr("Invite failed:")} ${detail.slice(0, 160)}`;
        return;
      }
      status.textContent = tr("Overlay appended — they still sign in with Entra.");
    } catch (e) {
      status.textContent = `${tr("Invite failed:")} ${String(e?.message || e)}`;
    }
  });

  box.appendChild(email);
  box.appendChild(role);
  box.appendChild(submit);
  box.appendChild(status);
  host.appendChild(box);
  return () => box.remove();
}
