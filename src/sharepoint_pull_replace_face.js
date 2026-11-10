import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { keyForRetryableWrite, settleRetryableWrite, withIdempotencyKey } from "./idempotency_header.js";
import { tr } from "./i18n.js";
import { pullCompletenessLine } from "./sharepoint_pull_completeness_line.js";

export const REPLACE_LABEL = "Pull again — replace every file";
export const REPLACE_REASON_REQUIRED = "A reason is required to replace every file.";
export const REPLACE_REASON_LABEL = "Why replace every file";

/**
 * Bound-bid action. Each click mints a new Idempotency-Key. The gateway
 * keeps the operator check. This pull skips unchanged-skip; the next one does not.
 * @param {ParentNode | null | undefined} root
 * @param {{ getPrefix?: () => string, notify?: Function, resolveAuth?: Function, fetchImpl?: Function }} [hooks]
 */
export function mountPullReplace(root, hooks = {}) {
  const pullBtn = root?.querySelector?.("[data-workspace-picker='pull']");
  const foot = pullBtn?.parentElement;
  if (!foot || foot.querySelector("[data-pull-replace]")) return null;
  const reason = root.ownerDocument
    ? root.ownerDocument.createElement("input")
    : document.createElement("input");
  reason.type = "text";
  reason.setAttribute("data-pull-replace-reason", "1");
  reason.setAttribute("aria-label", tr(REPLACE_REASON_LABEL));
  reason.placeholder = tr(REPLACE_REASON_LABEL);
  const btn = reason.ownerDocument.createElement("button");
  btn.type = "button";
  btn.setAttribute("data-pull-replace", "1");
  btn.textContent = tr(REPLACE_LABEL);
  let clicks = 0;
  btn.addEventListener("click", () => {
    const why = String(reason.value || "").trim();
    if (!why) {
      try {
        hooks.notify?.("warning", tr(REPLACE_REASON_REQUIRED));
      } catch {
        /* toast is advisory */
      }
      return;
    }
    const prefix = String(hooks.getPrefix?.() || "").trim();
    clicks += 1;
    const fp = `pull-replace:${prefix}:${clicks}`;
    const key = keyForRetryableWrite(fp, "pull-replace");
    void _postReplace(hooks, prefix, why, key, fp);
  });
  foot.append(reason, btn);
  return { reason, btn };
}

async function _postReplace(hooks, prefix, reason, key, fp) {
  const resolve = hooks.resolveAuth || resolveGatewayAuth;
  const auth = await resolve();
  if (!auth?.configured) return;
  const doFetch = hooks.fetchImpl || fetch;
  let response;
  try {
    response = await doFetch(gatewayUrl("/v1/workspace/sharepoint/pull-to-bid"), {
      method: "POST",
      mode: "cors",
      cache: "no-store",
      headers: withIdempotencyKey(
        {
          Authorization: auth.authorization,
          "Content-Type": "application/json",
        },
        key,
      ),
      body: JSON.stringify({ key_prefix: prefix, replace: true, reason }),
    });
  } catch {
    return;
  }
  settleRetryableWrite(fp, response.status);
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : tr(REPLACE_REASON_REQUIRED);
    try {
      hooks.notify?.("warning", detail);
    } catch {
      /* toast is advisory */
    }
    return;
  }
  if (body?.completeness) {
    try {
      hooks.notify?.("info", pullCompletenessLine(body.completeness));
    } catch {
      /* toast is advisory */
    }
  }
}
