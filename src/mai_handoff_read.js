/** GET /v1/decision-space/production-handoff/readiness — missing pieces stay named. */

function text(value) {
  return String(value == null ? "" : value).trim();
}

/**
 * Null when this body is not a readiness payload.
 * `ready: true` with a missing piece or an untraced row is not ready.
 * A missing `untraced` list or `schedule_rows` count stays unread, not zero.
 */
export function readHandoffReadiness(body) {
  if (!body || typeof body !== "object" || !Array.isArray(body.missing) || typeof body.ready !== "boolean") {
    return null;
  }
  const missing = body.missing.map(text).filter(Boolean);
  if (!Array.isArray(body.untraced)) {
    return { state: "unread", missing, untraced: null, ready: false, scheduleRows: null };
  }
  const untraced = body.untraced.map(text).filter(Boolean);
  const scheduleRows = Number.isInteger(body.schedule_rows) ? body.schedule_rows : null;
  const ready = body.ready === true && missing.length === 0 && untraced.length === 0;
  return {
    state: ready ? "ready" : "not_ready",
    missing,
    untraced,
    ready,
    scheduleRows,
  };
}

export function isHandoffList(body) {
  return Boolean(body && typeof body === "object" && Array.isArray(body.handoffs));
}

/** A signed record keeps its person and time. An unreadable record stays unread. */
export function readHandoffRecord(rec) {
  const src = rec && typeof rec === "object" ? rec : {};
  if (src.state === "unread" || src.unread === true) {
    return { id: text(src.id), state: "unread", approvedBy: "", approvedAt: "", scheduleRows: null, say: text(src.say) };
  }
  const scheduleRows = Number.isInteger(src.schedule_rows) ? src.schedule_rows : null;
  const state = src.state === "approved" ? "approved" : "unread";
  return {
    id: text(src.id),
    state,
    approvedBy: text(src.approved_by),
    approvedAt: text(src.approved_at),
    scheduleRows,
    say: text(src.say),
  };
}

export function readHandoffList(body) {
  if (!isHandoffList(body)) return null;
  return {
    prefix: text(body.prefix || body.key_prefix),
    handoffs: body.handoffs.map(readHandoffRecord),
  };
}
