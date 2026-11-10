/** GET /v1/decision-space/priced-boq — a missing rate is not zero, and unread stays unread. */

function text(value) {
  return String(value == null ? "" : value).trim();
}

export function isPricedBoqList(body) {
  return Boolean(body && typeof body === "object" && Array.isArray(body.priced_boq));
}

function readLine(line) {
  const src = line && typeof line === "object" ? line : {};
  const amount = src.amount == null || src.amount === "" ? null : String(src.amount);
  return {
    entry_id: text(src.entry_id),
    boq_line_id: text(src.boq_line_id),
    description: text(src.description),
    quantity: src.quantity == null || src.quantity === "" ? null : String(src.quantity),
    uom: text(src.uom),
    status: text(src.status),
    amount,
    currency: text(src.currency),
  };
}

function readMoved(src) {
  if (!Object.prototype.hasOwnProperty.call(src, "moved") || src.moved == null) {
    return { unread: text(src.moved_why) || "the newest quantities could not be read" };
  }
  if (!Array.isArray(src.moved)) {
    return { unread: "the newest quantities could not be read" };
  }
  return {
    lines: src.moved
      .filter((row) => row && typeof row === "object")
      .map((row) => ({
        boq_line_id: text(row.boq_line_id),
        priced_quantity: row.priced_quantity == null ? null : String(row.priced_quantity),
        now: row.now == null ? null : String(row.now),
      })),
  };
}

export function readPricedBoqRecord(rec) {
  const src = rec && typeof rec === "object" ? rec : {};
  const lines = (Array.isArray(src.lines) ? src.lines : []).map(readLine);
  const unpricedIds = Array.isArray(src.unpriced)
    ? src.unpriced.map((id) => text(id)).filter(Boolean)
    : lines.filter((line) => line.amount == null || line.status !== "calculated").map((line) => line.entry_id).filter(Boolean);
  const total =
    src.total && typeof src.total === "object" && src.total.amount != null && text(src.total.amount)
      ? { amount: text(src.total.amount), currency: text(src.total.currency) }
      : null;
  const state = src.state === "approved" || src.state === "draft" ? src.state : "unread";
  const newer = src.newer_snapshot && typeof src.newer_snapshot === "object" ? src.newer_snapshot : null;
  return {
    id: text(src.id),
    state,
    lines,
    unpricedIds,
    total,
    totalWhy: text(src.total_why),
    moved: readMoved(src),
    newerRun: newer ? text(newer.run || newer.compute_run_id) : "",
    ratesUnread: Array.isArray(src.rates_unread)
      ? src.rates_unread
          .filter((row) => row && typeof row.part === "string" && row.part)
          .map((row) => ({ part: text(row.part), code: text(row.code) }))
      : [],
  };
}

/** Null when this body is not a priced-BOQ list. An empty list is a real empty, not unread. */
export function readPricedBoqList(body) {
  if (!isPricedBoqList(body)) return null;
  return {
    prefix: text(body.prefix || body.key_prefix || body.keyPrefix),
    records: body.priced_boq.map(readPricedBoqRecord),
  };
}
