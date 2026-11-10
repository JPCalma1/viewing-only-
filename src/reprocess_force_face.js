/**
 * Admin force on a Versions receipt row — reason box, never a silent live Process.
 * The input is shown only when pickDisplayRole (the header's /v1/me role) is admin
 * on this project. The gateway 403 stays the authority.
 */

import { fetchWithDeadline } from "./fetch_deadline.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { tr } from "./i18n.js";
import { pickDisplayRole } from "./identity_header.js";
import { parseSpacesPrefix } from "./lib/spaces_prefix.js";
import { forceLiveProcess } from "./reprocess_tickets_client.js";

export const FORCE_ADMIN_ONLY =
  "Force is admin-only — ask an admin on this project. Your dry run still runs.";

function projectSlug(opts) {
  if (opts.project) return String(opts.project);
  const prefix = String(typeof opts.getPrefix === "function" ? opts.getPrefix() : opts.prefix || "");
  return parseSpacesPrefix(prefix).project || "";
}

async function defaultFetchMe() {
  try {
    const auth = await resolveGatewayAuth();
    if (!auth?.configured || !auth.authorization) return null;
    const base = String(auth.gatewayUrl || "").replace(/\/+$/, "");
    const r = await fetchWithDeadline(`${base}/v1/me`, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r.ok) return null;
    const body = await r.json();
    return body && typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}

function failureLine(err) {
  const status = Number(err?.status);
  const msg = String(err?.message || "");
  if (status === 403 || msg === "HTTP 403") {
    return tr("Force is admin-only — ask an admin on this project. Your dry run still runs.");
  }
  return msg || tr("Force did not start.");
}

function paintForceBox(host, doc, opts) {
  const box = doc.createElement("details");
  box.dataset.reprocessForce = "1";
  box.style.cssText = "margin-top:6px;font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-2,#b9c1cc)";
  const sum = doc.createElement("summary");
  sum.textContent = tr("Force live (admin) — reason required");
  sum.style.cursor = "pointer";
  const reason = doc.createElement("input");
  reason.type = "text";
  reason.dataset.reprocessForceReason = "1";
  reason.placeholder = tr("Deny or force reason");
  reason.setAttribute("aria-label", tr("Deny or force reason"));
  reason.style.cssText = "display:block;margin:6px 0;width:100%;font:inherit";
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "versions-load-btn";
  btn.dataset.reprocessForceGo = "1";
  btn.textContent = tr("Force live (admin) →");
  const status = doc.createElement("p");
  status.dataset.reprocessForceStatus = "1";
  status.setAttribute("role", "status");
  status.style.cssText = "margin:6px 0 0;font-size:var(--lux-fs-xs, 0.8rem)";
  btn.addEventListener("click", async () => {
    const why = String(reason.value || "").trim();
    const prefix = String(typeof opts.getPrefix === "function" ? opts.getPrefix() : opts.prefix || "").trim();
    if (!why) {
      status.textContent = tr("Force needs a reason.");
      return;
    }
    if (!prefix) {
      status.textContent = tr("Bid prefix is required.");
      return;
    }
    btn.disabled = true;
    status.textContent = tr("Forcing live Process — admin only.");
    try {
      const post = typeof opts.forceLiveProcess === "function" ? opts.forceLiveProcess : forceLiveProcess;
      await post(prefix, why);
      status.textContent = tr("Forced live Process accepted.");
    } catch (err) {
      status.textContent = failureLine(err);
      btn.disabled = false;
    }
  });
  box.append(sum, reason, btn, status);
  host.appendChild(box);
  return box;
}

export function mountAdminForce(host, opts = {}) {
  if (!host || opts.relevant === false) return null;
  const doc = opts.document || host.ownerDocument || document;
  const existing = host.querySelector?.("[data-reprocess-force], [data-reprocess-force-note]");
  if (existing) return existing;
  const note = doc.createElement("p");
  note.dataset.reprocessForceNote = "1";
  note.textContent = tr("Force is admin-only — ask an admin on this project. Your dry run still runs.");
  note.style.cssText = "margin:6px 0 0;font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-2,#b9c1cc)";
  host.appendChild(note);

  const apply = (role) => {
    if (String(role || "").toLowerCase() !== "admin") return;
    if (host.querySelector("[data-reprocess-force]")) return;
    note.remove();
    paintForceBox(host, doc, opts);
  };

  if (opts.principal) {
    apply(pickDisplayRole(opts.principal, projectSlug(opts)));
    return host.querySelector("[data-reprocess-force]") || note;
  }

  const reader = typeof opts.fetchMe === "function" ? opts.fetchMe : defaultFetchMe;
  void Promise.resolve()
    .then(() => reader())
    .then((me) => apply(me ? pickDisplayRole(me, projectSlug(opts)) : ""))
    .catch(() => {});
  return note;
}
