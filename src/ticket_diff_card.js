/**
 * Engineering ticket diff card (WAY_FORWARD §25 K5) — PR-style Live → New
 * column changes on an open ticket, read from diff_summary (K1). Never
 * invents a change: old tickets without column detail say so and show their
 * counts. Buttons only shape the page; the gateway decides who may act.
 */
import { tr } from "./i18n.js";
import { approveTicket, denyTicket, holdTicket } from "./reprocess_tickets_client.js";
import { hooks } from "./viewer_main_hooks.js";

export const CARD_ATTR = "data-ticket-diff-card";
export const CARDS_ATTR = "data-ticket-diff-cards";
export const NO_COLUMN_CHANGES = "No column-level changes recorded";
const KEY_ROWS_CAP = 20;
const STYLE_ID = "luxon-ticket-diff-card";

const _int = (v) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v) : 0);
const _list = (v) => (Array.isArray(v) ? v : []);

/** Flatten diff_summary into rows + honest counts. */
export function ticketDiffRows(ticket) {
  const diff = ticket?.diff_summary && typeof ticket.diff_summary === "object" ? ticket.diff_summary : {};
  const rows = [];
  const counts = [];
  let recorded = false;
  let more = 0;
  for (const [table, b] of Object.entries(diff)) {
    if (!b || typeof b !== "object") continue;
    counts.push({ table, added: _int(b.added), changed: _int(b.changed), removed: _int(b.removed) });
    if (!Array.isArray(b.column_changes)) continue;
    recorded = true;
    const changes = b.column_changes.filter((c) => c && typeof c === "object");
    for (const c of changes) {
      rows.push({
        kind: "change",
        table: String(c.table || table),
        key: String(c.key ?? ""),
        column: String(c.column ?? ""),
        old: String(c.old ?? ""),
        new: String(c.new ?? ""),
        citation: String(c.citation || ""),
      });
    }
    if (b.truncated) more += Math.max(0, _int(b.column_changes_total) - changes.length);
    for (const [kind, keys] of [["dropped", _list(b.truly_dropped_keys)], ["added", _list(b.added_keys)]]) {
      for (const key of keys.slice(0, KEY_ROWS_CAP)) rows.push({ kind, table, key: String(key), column: "", old: "", new: "", citation: "" });
      more += Math.max(0, keys.length - KEY_ROWS_CAP);
    }
  }
  return { rows, counts, recorded, more };
}

function _countsLine(counts) {
  return counts
    .map((c) => `${c.table}: +${c.added} ${tr("added")} · ${c.changed} ${tr("changed")} · -${c.removed} ${tr("removed")}`)
    .join(" · ");
}

function ensureStyles(doc) {
  if (!doc?.head || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .ticket-diff-card { border:1px solid rgba(255,255,255,0.1); border-radius:8px; padding:8px; margin:6px 0; font-size:var(--lux-fs-xs, 0.8rem); }
    .ticket-diff-card table { width:100%; border-collapse:collapse; }
    .ticket-diff-card th, .ticket-diff-card td { text-align:left; padding:2px 6px; vertical-align:top; overflow-wrap:anywhere; }
    .ticket-diff-card th { color:#9aa3b2; font-weight:600; }
    .ticket-diff-card td.ticket-diff-old { color:#f2a4a4; }
    .ticket-diff-card td.ticket-diff-new { color:#9be5b0; }
    .ticket-diff-card tr[data-diff-kind="dropped"] td { color:#f2a4a4; text-decoration:line-through; }
    .ticket-diff-card tr[data-diff-kind="added"] td { color:#9be5b0; }
    .ticket-diff-card .ticket-diff-acts { display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; align-items:center; }
  `;
  doc.head.appendChild(style);
}

function _el(doc, tag, text, cls) {
  const n = doc.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function _table(doc, rows) {
  const table = doc.createElement("table");
  const head = doc.createElement("tr");
  const heads = [tr("Table"), tr("Mark/Key"), tr("Column"), tr("Live value"), tr("New value"), tr("Citation")];
  for (const h of heads) head.appendChild(_el(doc, "th", h));
  table.appendChild(head);
  for (const r of rows) {
    const tr_ = doc.createElement("tr");
    tr_.dataset.diffKind = r.kind;
    const live = r.kind === "added" ? "—" : r.kind === "dropped" ? tr("row in live") : r.old;
    const next = r.kind === "added" ? tr("new row") : r.kind === "dropped" ? tr("removed") : r.new;
    tr_.append(
      _el(doc, "td", r.table),
      _el(doc, "td", r.key),
      _el(doc, "td", r.column || "—"),
      _el(doc, "td", live, "ticket-diff-old"),
      _el(doc, "td", next, "ticket-diff-new"),
      _el(doc, "td", r.citation || "—"),
    );
    table.appendChild(tr_);
  }
  return table;
}

function _act(doc, label, kind, status, run) {
  const b = _el(doc, "button", label, "luxon-pathway-btn");
  b.type = "button";
  b.dataset.ticketDiffAct = kind;
  b.addEventListener("click", async () => {
    b.disabled = true;
    delete status.dataset.ticketDiffCode;
    try {
      const msg = await run();
      if (msg) status.textContent = msg;
      else b.disabled = false;
    } catch (err) {
      // K3: a 409 promotion_in_flight carries its own words — say them, keep the code.
      status.textContent = String(err?.message || tr("Did not save."));
      if (err?.code) status.dataset.ticketDiffCode = String(err.code);
      b.disabled = false;
    }
  });
  return b;
}

/**
 * @param {object} ticket an open ticket (tickets GET or state.tickets.open_items)
 * @param {{ onApprove?: Function, onHold?: Function, onDeny?: Function, canApprove?: boolean, document?: Document }} [opts]
 */
export function renderTicketDiffCard(ticket, opts = {}) {
  const doc = opts.document || globalThis.document;
  ensureStyles(doc);
  const card = _el(doc, "section", null, "ticket-diff-card");
  card.setAttribute(CARD_ATTR, "1");
  const tid = String(ticket?.ticket_id || "").trim();
  if (tid) card.dataset.ticketId = tid;
  card.appendChild(_el(doc, "div", `${tr("Ticket diff vs live")}${tid ? ` · ${tid}` : ""}`, "catch-desk-card-kicker"));
  const { rows, counts, recorded, more } = ticketDiffRows(ticket);
  if (!rows.length) {
    const empty = _el(doc, "p", tr(NO_COLUMN_CHANGES), "catch-desk-empty");
    empty.dataset.ticketDiffEmpty = recorded ? "none" : "old-shape";
    card.appendChild(empty);
    const line = _countsLine(counts);
    if (line) card.appendChild(_el(doc, "p", `${tr("Diff vs live:")} ${line}`, "catch-desk-empty"));
  } else {
    card.appendChild(_table(doc, rows));
    if (more > 0) {
      const m = _el(doc, "p", tr("+{n} more changes").replace("{n}", String(more)), "catch-desk-empty");
      m.dataset.ticketDiffMore = String(more);
      card.appendChild(m);
    }
  }
  if (!opts.canApprove) return card;
  const acts = _el(doc, "div", null, "ticket-diff-acts");
  const status = _el(doc, "p", "", "catch-desk-empty");
  status.setAttribute("role", "status");
  const reason = doc.createElement("input");
  reason.type = "text";
  reason.dataset.ticketDiffReason = "1";
  reason.placeholder = tr("Reason (Deny needs one)");
  reason.setAttribute("aria-label", tr("Reason (Deny needs one)"));
  const why = () => String(reason.value || "").trim();
  const approve = _act(doc, tr("Approve & Promote Snapshot →"), "approve", status, async () => {
    status.textContent = tr("Approving…");
    const body = await opts.onApprove?.(ticket);
    const mode = body?.promotion?.mode;
    let message = tr("Ticket approved — live Process accepted.");
    if (mode === "snapshot") {
      message = tr("Snapshot promoted — the dry run you inspected is live (no re-run).");
    } else if (mode === "runner_live") {
      const reasonText = String(body?.promotion?.reason || "").trim() || tr("reason not given");
      message = tr("Live Process accepted — the snapshot could not be promoted ({reason}).").replace(
        "{reason}",
        reasonText,
      );
    }
    return `${message} ${body?.live_run_id || ""}`.trimEnd();
  });
  if (ticket?.report_pending) {
    approve.disabled = true;
    approve.title = tr("Approve waits for the report.");
  }
  const hold = _act(doc, tr("Hold"), "hold", status, async () => {
    await opts.onHold?.(ticket, why());
    return tr("Held — the runtime will not publish until you Release or Approve.");
  });
  const deny = _act(doc, tr("Deny"), "deny", status, async () => {
    if (!why()) {
      status.textContent = tr("Deny needs a reason.");
      return "";
    }
    await opts.onDeny?.(ticket, why());
    return tr("Ticket denied — nothing live.");
  });
  acts.append(approve, hold, deny, reason);
  card.append(acts, status);
  return card;
}

function _canApprove() {
  try {
    return typeof hooks.hasRole === "function" && Boolean(hooks.hasRole("approver"));
  } catch {
    return false;
  }
}

/**
 * Paint one card per open ticket in state.tickets.open_items (runtime state —
 * already read by the caller, no second fetch, no timer). Gateway calls are the
 * shared reprocess_tickets_client ones (Idempotency-Key as today).
 */
export function paintTicketDiffCards(host, state, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || globalThis.document;
  host.querySelector(`[${CARDS_ATTR}]`)?.remove();
  const items = _list(state?.tickets?.open_items).filter((t) => t && typeof t === "object" && t.ticket_id);
  if (!items.length) return null;
  const prefix = String(opts.prefix || "").trim();
  const canApprove = Boolean(prefix) && (typeof opts.canApprove === "boolean" ? opts.canApprove : _canApprove());
  const approve = opts.approveTicket || approveTicket;
  const hold = opts.holdTicket || holdTicket;
  const deny = opts.denyTicket || denyTicket;
  const wrap = doc.createElement("div");
  wrap.setAttribute(CARDS_ATTR, "1");
  for (const ticket of items.slice(0, 3)) {
    wrap.appendChild(
      renderTicketDiffCard(ticket, {
        document: doc,
        canApprove,
        onApprove: (t) => approve(t.ticket_id, prefix),
        onHold: (_t, why) => hold(prefix, why),
        onDeny: (t, why) => deny(t.ticket_id, prefix, why),
      }),
    );
  }
  host.appendChild(wrap);
  return wrap;
}
