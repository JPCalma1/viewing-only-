/**
 * PO confirm client — stable Idempotency-Key, in-progress memory, Check status.
 *
 * The gateway is the fence (one confirm per bid+order+notes). This module
 * sends the same key on retry, keeps enough session state to recover after
 * reload, and never treats a timeout as proof the spend failed.
 */

import { FETCH_DEADLINE_MS, fetchFailureText } from "./fetch_deadline.js";
import { tr } from "./i18n.js";
import {
  keyForRetryableWrite,
  settleRetryableWrite,
  withIdempotencyKey,
} from "./idempotency_header.js";

export const CONFIRM_STORE_PREFIX = "luxon:po-confirm:";

export function confirmStorageKey(prefix, orderId) {
  return `${CONFIRM_STORE_PREFIX}${String(prefix || "")}:${String(orderId || "")}`;
}

export function confirmFingerprint(prefix, orderId, notes) {
  return `po-confirm:${prefix}:${orderId}:${notes || ""}`;
}

export function rememberConfirmOperation(prefix, orderId, rec) {
  try {
    sessionStorage.setItem(confirmStorageKey(prefix, orderId), JSON.stringify(rec || {}));
  } catch {
    /* private mode */
  }
}

export function loadConfirmOperation(prefix, orderId) {
  try {
    const raw = sessionStorage.getItem(confirmStorageKey(prefix, orderId));
    if (!raw) return null;
    const rec = JSON.parse(raw);
    return rec && typeof rec === "object" ? rec : null;
  } catch {
    return null;
  }
}

export function clearConfirmOperation(prefix, orderId) {
  try {
    sessionStorage.removeItem(confirmStorageKey(prefix, orderId));
  } catch {
    /* ignore */
  }
}

/** Test hook — never call from production mounts. */
export function resetConfirmOperationsForTests() {
  try {
    const keys = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(CONFIRM_STORE_PREFIX)) keys.push(k);
    }
    for (const k of keys) sessionStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}

async function _gw(path, init = {}) {
  // On the call, so the entry graph does not take the gateway client.
  const { gatewayFetch } = await import("./gateway/client.js");
  try {
    return await gatewayFetch(path, init);
  } catch (err) {
    if (err && err.code === "no_gateway") throw new Error("Gateway not configured.");
    throw err;
  }
}

async function _parseJson(r) {
  const raw = await r.text().catch(() => "");
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return { detail: raw };
  }
}

/**
 * Confirm a submitted PO. Same fingerprint reuses the Idempotency-Key.
 * Timeout / network → ``uncertain`` (Check status), never "submit again".
 */
export async function confirmPurchaseOrder(orderId, prefix, overrideNotes, fetchImpl) {
  const notes = overrideNotes || "";
  const fp = confirmFingerprint(prefix, orderId, notes);
  const key = keyForRetryableWrite(fp, `po-confirm:${prefix}:${orderId}`);
  rememberConfirmOperation(prefix, orderId, { status: "in_progress", key, notes });
  const fetchFn = fetchImpl || _gw;
  try {
    const r = await fetchFn(
      `/v1/procurement/orders/${encodeURIComponent(orderId)}/confirm?prefix=${encodeURIComponent(prefix)}`,
      {
        method: "POST",
        body: JSON.stringify({ override_notes: notes }),
        headers: withIdempotencyKey({}, key),
      },
    );
    const body = await _parseJson(r);
    if (r.status === 409 && body?.detail === "requires_override_notes") {
      settleRetryableWrite(fp, r.status);
      clearConfirmOperation(prefix, orderId);
      return { ok: false, requiresNotes: true, detail: body.detail };
    }
    if (r.status === 409) {
      settleRetryableWrite(fp, r.status);
      rememberConfirmOperation(prefix, orderId, { status: "conflict", detail: body.detail, notes });
      return { ok: false, detail: body.detail || "conflict" };
    }
    if (!r.ok) {
      settleRetryableWrite(fp, r.status);
      const failedBefore = r.status >= 500;
      rememberConfirmOperation(prefix, orderId, {
        status: failedBefore ? "failed" : "conflict",
        detail: body.detail,
        notes,
      });
      return { ok: false, detail: body.detail || `HTTP ${r.status}`, failedBeforeCommit: failedBefore };
    }
    settleRetryableWrite(fp, r.status);
    if (body?.status === "confirmed") {
      rememberConfirmOperation(prefix, orderId, {
        status: body?.confirm_operation?.status || "confirmed",
        orderId,
        notes,
      });
    }
    return { ok: true, order: body, replay: Boolean(body?.idempotent_replay) };
  } catch (e) {
    const named = fetchFailureText("Purchase Orders", e);
    rememberConfirmOperation(prefix, orderId, { status: "uncertain", detail: named, notes, key });
    return { ok: false, uncertain: true, detail: named };
  }
}

export async function checkConfirmStatus(orderId, prefix, fetchImpl) {
  const fetchFn = fetchImpl || _gw;
  const got = await fetchFn(
    `/v1/procurement/orders/${encodeURIComponent(orderId)}?prefix=${encodeURIComponent(prefix)}`,
  );
  if (got.status === 401 || got.status === 403) {
    return { ok: false, denied: true, status: got.status };
  }
  if (!got.ok) {
    const body = await _parseJson(got);
    return { ok: false, detail: body.detail || `HTTP ${got.status}` };
  }
  const order = await got.json();
  const op = order.confirm_operation || null;
  if (order.status === "confirmed") {
    clearConfirmOperation(prefix, orderId);
  } else if (op?.status === "in_progress") {
    rememberConfirmOperation(prefix, orderId, { status: "in_progress", notes: op.override_notes || "" });
  }
  return { ok: true, order, operation: op };
}

export function paintUncertainConfirm(host, opts = {}) {
  const doc = opts.document || host?.ownerDocument || document;
  const text =
    opts.text ||
    tr("This confirm may have landed — Check status rather than submit again.");
  host.textContent = text;
  host.dataset.kind = "info";
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "step-dec-btn";
  btn.textContent = tr("Check status");
  btn.addEventListener("click", async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      if (typeof opts.onCheck === "function") await opts.onCheck();
    } finally {
      btn.disabled = false;
    }
  });
  host.appendChild(doc.createTextNode(" "));
  host.appendChild(btn);
  return btn;
}

export function recoverConfirmHint(prefix, orders) {
  const list = Array.isArray(orders) ? orders : [];
  for (const order of list) {
    const rec = loadConfirmOperation(prefix, order.order_id);
    if (!rec) continue;
    if (order.status === "confirmed") {
      clearConfirmOperation(prefix, order.order_id);
      return { kind: "confirmed", order, rec };
    }
    if (rec.status === "in_progress" || rec.status === "uncertain") {
      return { kind: rec.status, order, rec };
    }
  }
  return null;
}

export { FETCH_DEADLINE_MS };
