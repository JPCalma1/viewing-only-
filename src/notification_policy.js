/**
 * S11-8 — Notification suppression + debounce policy (pure module).
 *
 * The shell's ``notify()`` entrypoint runs every candidate toast
 * through ``shouldSuppressNotification`` and ``shouldDebounceFetchError``
 * before persisting + rendering it. Together they implement §6 of
 * ``app/docs/UI_SURFACE_INVENTORY.md``:
 *
 *  - Self-initiated EA decisions, parameter saves, workflow-efficiency
 *    jumps, and resume actions: SUPPRESS (the originating surface
 *    already reflects the change).
 *  - SSE ``decision_recorded`` / ``parameter_changed`` /
 *    ``vendor_status_changed`` events with ``actor === principal``:
 *    SUPPRESS (the row already moved optimistically).
 *  - Cross-operator events from other principals: KEEP (with the
 *    actor identifier displayed in the toast meta).
 *  - Repeated fetch failures with the same ``(method, url, status)``:
 *    DEBOUNCE to one per 60s.
 *  - DFMA lane warnings + window errors + unhandled rejections:
 *    KEEP (the kernel and global error wrap already dedupe these).
 *
 * The module is pure — it holds the debounce ledger in a single
 * ``Map`` keyed by ``(method, url, status)`` and is reset by
 * ``resetForTests``. Behaviour is independent of DOM and of the
 * viewer's specific principal lookup, which is injected.
 */

const _DEFAULT_DEBOUNCE_MS = 60 * 1000;
const _SELF_INITIATED_TAGS = new Set([
  "ea.decision.self",
  "param.save.self",
  "workflow_efficiency.self",
  "resume.self",
]);

const _SUPPRESSIBLE_SSE_KINDS = new Set([
  "decision_recorded",
  "parameter_changed",
  // ``vendor_status_changed`` is intentionally NOT suppressed when
  // self-initiated, because the vendor flip is a procurement-side
  // event that does not have a "self" UI surface that already
  // reflects it. Pinned by the inventory's §6 "Keep" list.
]);

/** @type {Map<string, number>} */
const _debounceLedger = new Map();

/** Pure: build the debounce key for a fetch failure. */
function _fetchKey(method, url, status) {
  return `${String(method || "").toUpperCase()} ${String(url || "")} ${String(status || "")}`;
}

/**
 * Benign browser noise. A ResizeObserver loop is not an operator fault and
 * must not land in the shell toast or the Notification Center.
 * @param {unknown} message
 * @returns {boolean}
 */
export function isBenignResizeObserverNoise(message) {
  const msg = String(message || "");
  return (
    msg.includes("ResizeObserver loop completed with undelivered notifications") ||
    msg.includes("ResizeObserver loop limit exceeded")
  );
}

/**
 * S11-8 — should this notification be suppressed entirely?
 *
 * Returns ``true`` when the originating surface already reflects the
 * action (self-initiated case) OR when the event is an SSE echo of
 * a decision the operator just made. Returns ``false`` for anything
 * the operator must see (other-operator events, DFMA warnings,
 * fetch failures, window errors).
 *
 * @param {{ level: string, msg: string, meta?: Record<string, unknown> | null }} event
 * @param {{ currentPrincipalHash?: string, currentPrincipal?: string }} [ctx]
 * @returns {boolean}
 */
export function shouldSuppressNotification(event, ctx = {}) {
  if (!event || typeof event !== "object") return false;
  const meta = (event.meta || {});
  // Explicit tag set by the call site — wins over heuristics.
  const tag = String(meta.tag || meta.source_tag || "");
  if (_SELF_INITIATED_TAGS.has(tag)) return true;
  // SSE echo of a self-initiated event — payload carries the actor
  // hash and the event kind.
  if (meta.source === "sse" || meta.sse === true) {
    const kind = String(meta.kind || "");
    if (_SUPPRESSIBLE_SSE_KINDS.has(kind)) {
      const actorHash = String(meta.actor_subject_hash || "");
      const principalHash = String(
        ctx.currentPrincipalHash || meta.principal_subject_hash || "",
      );
      if (actorHash && principalHash && actorHash === principalHash) {
        return true;
      }
    }
  }
  return false;
}

/**
 * S11-8 — should this fetch-failure notification be debounced (i.e.
 * dropped because we just showed an identical one)?
 *
 * The ledger persists across all calls until ``resetForTests`` clears
 * it. ``now`` is injectable so tests can pin a deterministic clock.
 *
 * @param {{ method?: string, url?: string, status?: number|string }} key
 * @param {{ now?: number, windowMs?: number }} [opts]
 * @returns {boolean} ``true`` to debounce (drop); ``false`` to keep.
 */
export function shouldDebounceFetchError(key, opts = {}) {
  if (!key || typeof key !== "object") return false;
  if (!key.method || !key.url || !key.status) return false;
  const status = Number(key.status);
  if (!Number.isFinite(status) || status < 400) return false;
  const ledgerKey = _fetchKey(key.method, key.url, key.status);
  const now = Number(opts.now ?? Date.now());
  const window = Number(opts.windowMs ?? _DEFAULT_DEBOUNCE_MS);
  const last = _debounceLedger.get(ledgerKey);
  if (last != null && Number.isFinite(last) && now - last < window) {
    return true;
  }
  _debounceLedger.set(ledgerKey, now);
  return false;
}

/**
 * Pure: extract the ``(method, url, status)`` key from a notification
 * meta. Returns null when the meta isn't a fetch-failure shape. The
 * meta shape is set by ``viewer_shell._installFetchWrap``.
 */
export function extractFetchErrorKey(meta) {
  if (!meta || typeof meta !== "object") return null;
  const status =
    meta.status != null
      ? Number(meta.status)
      : meta.code != null
        ? Number(meta.code)
        : null;
  if (!status || !Number.isFinite(status) || status < 400) return null;
  const url = String(meta.url || "");
  const method = String(meta.method || "GET").toUpperCase();
  if (!url) return null;
  return { method, url, status };
}

export function resetForTests() {
  _debounceLedger.clear();
}

/** Internal: read the current ledger size — for tests / observability. */
export function _ledgerSizeForTests() {
  return _debounceLedger.size;
}
