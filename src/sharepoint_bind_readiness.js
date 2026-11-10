/**
 * Bind readiness — consent, unread, or folder denial before another paste.
 *
 * GET /v1/workspace/sharepoint/status names identity · consent.
 * GET /v1/bids/{prefix}/sharepoint/status names folder_access on a
 * stored Bind. A green token is not proof the bound folder can be read.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { bindTarget } from "./bid_upload_bind_context.js";
import {
  BIND_CONSENT,
  BIND_DELEGATED_PERMISSION,
  BIND_SIGN_IN_AGAIN,
  BIND_SIGN_IN_PATH,
} from "./sharepoint_bind_client.js";
import { resolveGatewayAuth } from "./gateway_settings.js";

export const BIND_ADMIN_CONSENT =
  "Sign in with Microsoft and accept SharePoint file access (Sites.Read.All · Files.Read.All). An administrator may consent those delegated Graph permissions on the platform's app registration for OBO.";
export const BIND_STATUS_UNREAD =
  "Could not check SharePoint access. Retry the check — a green token is not proof this folder can be read.";
export const BIND_RETRY_PATH = "Retry the check →";

function unreadReading(reason) {
  return {
    kind: "unread",
    identity: "",
    consent: "",
    folder_access: "unread",
    message: BIND_STATUS_UNREAD,
    reason: reason || "unread",
  };
}

export function classifyBindReadiness(status = {}) {
  const identity = String(status.identity || "").trim();
  const consent = String(status.consent || "").trim();
  const folder = String(status.folder_access || "").trim();
  const bound = status.bound === true;
  if (status.unread === true) return unreadReading("unread");
  if (identity === "needed" || consent === "needed") {
    const admin = String(status.admin_action || "").trim();
    return {
      kind: "consent",
      identity: identity || "needed",
      consent: "needed",
      folder_access: folder,
      message: admin || BIND_CONSENT,
      reason: "consent",
    };
  }
  if (folder === "denied") {
    return {
      kind: "denied",
      identity,
      consent,
      folder_access: "denied",
      message: BIND_DELEGATED_PERMISSION,
      reason: "permission",
    };
  }
  if (bound && folder !== "ok") return unreadReading("folder_unread");
  if (!identity && !consent && !folder) return unreadReading("empty");
  return {
    kind: "ok",
    identity,
    consent,
    folder_access: folder,
    message: "",
    reason: "",
  };
}

export async function fetchBindReadiness(hooks = {}) {
  const resolveAuth = hooks.resolveAuth || resolveGatewayAuth;
  const auth = await resolveAuth();
  if (!auth || !auth.configured) return unreadReading("unconfigured");
  const graphHeaders =
    hooks.graphHeaders ||
    (await import("./sharepoint_graph_assertion.js")).graphAssertionHeaders;
  const assertion = await graphHeaders(hooks);
  const doFetch = hooks.fetchImpl || fetch;
  const headers = {
    Authorization: auth.authorization,
    ...assertion,
  };
  const gw = String(auth.gatewayUrl || "").replace(/\/+$/, "");
  const r = await doFetch(`${gw}/v1/workspace/sharepoint/status`, {
    mode: "cors",
    cache: "no-store",
    headers,
  });
  if (!r.ok) return unreadReading("status");
  const body = await r.json().catch(() => null);
  if (!body || typeof body !== "object") return unreadReading("status");
  const head = classifyBindReadiness(body);
  if (head.kind !== "ok") return head;
  const prefix = String(hooks.prefix || "").trim();
  if (!prefix) return head;
  const bid = await doFetch(
    `${gw}/v1/bids/${encodeURIComponent(prefix).replace(/%2F/g, "/")}/sharepoint/status`,
    { mode: "cors", cache: "no-store", headers },
  );
  if (!bid.ok) return unreadReading("bid_status");
  const bidBody = await bid.json().catch(() => null);
  if (!bidBody || typeof bidBody !== "object") return unreadReading("bid_status");
  return classifyBindReadiness({ ...body, ...bidBody });
}

function readinessPathway(readiness, host, hooks, root) {
  if (readiness.kind === "unread") {
    return pathwayButton(tr(BIND_RETRY_PATH), { id: "bid_upload", route: "sharepoint" }, {
      document: root,
      onClick: () => {
        void refreshBindReadiness(host, { ...hooks, retried: true });
      },
    });
  }
  const signIn = () => {
    try {
      window.dispatchEvent(
        new CustomEvent("luxon:request-sign-in", {
          detail: { source: readiness.kind === "denied" ? "bind_folder" : "bind_readiness" },
        }),
      );
    } catch {
      /* ignore */
    }
  };
  const label = readiness.kind === "denied" ? BIND_SIGN_IN_AGAIN : BIND_SIGN_IN_PATH;
  return pathwayButton(tr(label), { id: "chat" }, { document: root, onClick: signIn });
}

export function paintBindReadiness(host, readiness, doc, hooks = {}) {
  if (!host) return null;
  for (const node of host.querySelectorAll("[data-role='tuesday-arrive-bind-readiness']")) {
    node.remove();
  }
  if (!readiness || readiness.kind === "ok") return null;
  const root = doc || host.ownerDocument || document;
  const box = root.createElement("div");
  box.dataset.role = "tuesday-arrive-bind-readiness";
  box.dataset.kind = readiness.kind;
  box.setAttribute("aria-live", "polite");
  const line = root.createElement("p");
  line.textContent = tr(readiness.message || BIND_STATUS_UNREAD);
  box.appendChild(line);
  box.appendChild(readinessPathway(readiness, host, hooks, root));
  host.appendChild(box);
  return box;
}

export function prefixForBindReadiness(host, hooks = {}) {
  const explicit = String(hooks.prefix || "").trim();
  if (explicit) return explicit;
  if (!host) return "";
  try {
    const panel = host.closest?.("#bid_panel") || host.parentElement;
    return String(bindTarget(panel, hooks).prefix || "").trim();
  } catch {
    return "";
  }
}

function watchBindName(host, hooks = {}) {
  const panel = host?.closest?.("#bid_panel") || host?.parentElement;
  const nameInput = panel?.querySelector(".bid-prefix-input");
  if (!nameInput || nameInput.dataset.bindReadinessWatch === "1") return;
  nameInput.dataset.bindReadinessWatch = "1";
  const refresh = () => {
    void refreshBindReadiness(host, hooks);
  };
  nameInput.addEventListener("change", refresh);
  nameInput.addEventListener("blur", refresh);
}

export async function refreshBindReadiness(host, hooks = {}) {
  if (!host) return unreadReading("no_host");
  watchBindName(host, hooks);
  const next = { ...hooks, prefix: prefixForBindReadiness(host, hooks) };
  try {
    const fetchFn = hooks.fetchReadiness || fetchBindReadiness;
    const readiness = await fetchFn(next);
    const shown = hooks.retried
      ? { ...readiness, message: `${readiness.message || ""} ${tr("Checked again.")}`.trim() }
      : readiness;
    paintBindReadiness(host, shown, hooks.document, next);
    return readiness;
  } catch {
    const unread = unreadReading("unread");
    if (hooks.retried) unread.message = `${unread.message || ""} ${tr("Checked again.")}`.trim();
    paintBindReadiness(host, unread, hooks.document, next);
    return unread;
  }
}
