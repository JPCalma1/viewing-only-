/**
 * Readers keep the gateway's canonical keys and accept the alias that
 * otherwise drops a door, a version, a decision file, or a vendor.
 */

function first(...values) {
  for (const value of values) {
    if (value == null) continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return "";
}

export function normalizeAwaitsItem(item) {
  const src = item && typeof item === "object" ? item : {};
  return { ...src, door: first(src.door, src.panelId, src.panel_id) };
}

export function normalizeAwaitsPayload(body) {
  if (!body || typeof body !== "object") return null;
  const items = (Array.isArray(body.items) ? body.items : []).map(normalizeAwaitsItem);
  const mine = (Array.isArray(body.mine) ? body.mine : items.filter((item) => item.mine)).map(
    normalizeAwaitsItem,
  );
  const others = (Array.isArray(body.others) ? body.others : items.filter((item) => !item.mine)).map(
    normalizeAwaitsItem,
  );
  return {
    ...body,
    key_prefix: first(body.key_prefix, body.keyPrefix, body.prefix),
    line: String(body.line || ""),
    items,
    mine,
    others,
  };
}

export function normalizeDecisionGroup(group) {
  const src = group && typeof group === "object" ? group : {};
  const name = first(src.group, src.source_file, src.file_path, src.path);
  const openRaw = src.open != null ? src.open : src.open_count;
  const open = Number(openRaw);
  return {
    ...src,
    group: name,
    path: first(src.path, name),
    file: first(src.file, name.split("/").pop()),
    open: Number.isFinite(open) ? open : 0,
  };
}

export function normalizeDecisionGroupsPayload(body) {
  if (!body || typeof body !== "object") return null;
  const groups = (Array.isArray(body.groups) ? body.groups : []).map(normalizeDecisionGroup);
  const openRaw = body.open != null ? body.open : body.open_count;
  const open = Number(openRaw);
  return {
    ...body,
    prefix: first(body.prefix, body.key_prefix, body.keyPrefix),
    groups,
    open: Number.isFinite(open) ? open : groups.reduce((sum, group) => sum + Number(group.open || 0), 0),
  };
}

export function normalizeProcurementLine(line) {
  const src = line && typeof line === "object" ? line : {};
  return {
    ...src,
    line_id: first(src.line_id, src.lineId),
    ref_kind: first(src.ref_kind, src.refKind),
    ref_id: first(src.ref_id, src.refId),
  };
}

export function normalizeProcurementOrder(order) {
  const src = order && typeof order === "object" ? order : {};
  return {
    ...src,
    order_id: first(src.order_id, src.orderId),
    vendor_id: first(src.vendor_id, src.vendorId),
    key_prefix: first(src.key_prefix, src.keyPrefix, src.prefix),
    lines: (Array.isArray(src.lines) ? src.lines : []).map(normalizeProcurementLine),
  };
}

export function normalizeProcurementOrdersPayload(body) {
  return {
    orders: (Array.isArray(body?.orders) ? body.orders : []).map(normalizeProcurementOrder),
  };
}
