/**
 * Platform Command + Chat face for RUNTIME_FIRST R2 tickets.
 */

import { catchApproveWarn, catchYieldBits } from "./event_catch_face.js";
import { holdTicket, releaseHold } from "./reprocess_tickets_client.js";
import { rowsWithValues } from "./dry_yield_face.js";
import { tr } from "./i18n.js";
import { commandFacePrefix } from "./command_face_prefix.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { bidContext } from "./state/stores.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { approveTicket, denyTicket, forceLiveProcess, listTickets } from "./reprocess_tickets_client.js";
import { publishOpenTrace } from "./traceability_face.js";
import { lastRuntimeState } from "./runtime_state_face.js";
import { stateTicketsPresent, ticketsStateLine } from "./state_tickets_face.js";

export const TICKETS_ATTR = "data-reprocess-tickets";
export const TICKETS_NOT_READ_YET = "No ticket reading yet.";
/** Empty list / no open ticket — never invent "0 open". EVENT_CATCH T9. */
export const TICKETS_UNREAD_LINE = "Reprocess tickets — unread";

let _last = null;

export function lastTickets() {
  return _last ? { ..._last } : null;
}
export function clearTickets() {
  _last = null;
}

export function ticketsRecital(tr_ = (s) => s) {
  const state = lastRuntimeState();
  if (stateTicketsPresent(state)) return `${tr_("Reprocess tickets:")} ${ticketsStateLine(state.tickets)}`;
  return _last && _last.line ? `${tr_("Reprocess tickets:")} ${_last.line}` : "";
}

export function matchWhereAmI(text) {
  const t = String(text || "").trim().toLowerCase().replace(/['’]/g, "").replace(/\s+/g, " ");
  return Boolean(t && (/\bwhere am i\b/.test(t) || /\b(?:saan|nasaan)\s+ako\b/.test(t)));
}

const _bidShort = (bid) => String(bid || "").split("/").filter(Boolean).pop() || bid || "bid";
const _triggerWords = (trigger) => String(trigger || "requested").replace(/_/g, " ");
const _int = (v) => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function _yieldParts(ticket) {
  const yld = ticket?.yield_summary && typeof ticket.yield_summary === "object" ? ticket.yield_summary : {};
  return {
    yld,
    y: yld.yield && typeof yld.yield === "object" ? yld.yield : {},
    gate: yld.feed_gate && typeof yld.feed_gate === "object" ? yld.feed_gate : {},
  };
}

export function ticketRowGravity(ticket) {
  const { yld, y } = _yieldParts(ticket);
  const rowsWith = rowsWithValues(y);
  return rowsWith != null ? rowsWith : _int(yld.rcd_interiors_rows);
}

export function ticketDiffSummaryLine(ticket) {
  if (!ticket || typeof ticket !== "object") return "";
  const parts = [];
  const diff = ticket.diff_summary && typeof ticket.diff_summary === "object" ? ticket.diff_summary : {};
  const diffBits = [];
  for (const [name, b] of Object.entries(diff)) {
    if (!b || typeof b !== "object") continue;
    const sub = [];
    if (_int(b.added)) sub.push(`+${_int(b.added)} ${tr("added")}`);
    if (_int(b.changed)) sub.push(`${_int(b.changed)} ${tr("changed")}`);
    if (_int(b.removed)) sub.push(`-${_int(b.removed)} ${tr("removed")}`);
    if (sub.length) diffBits.push(`${name}: ${sub.join(" · ")}`);
  }
  if (diffBits.length) parts.push(`${tr("Diff vs live:")} ${diffBits.join(" · ")}`);
  const { yld } = _yieldParts(ticket);
  const partials = Array.isArray(yld.partial_files) ? yld.partial_files.map((f) => String(f || "").trim()).filter(Boolean) : [];
  if (partials.length) {
    const note = yld.retryable_partial
      ? tr("partial checkpoint saved — reprocess resumes remaining pages")
      : tr("partial — unsupported file format in package");
    parts.push(`${partials.join(", ")} (${note})`);
  }
  return parts.join(" · ");
}

export function openTicketsByRowGravity(tickets) {
  return (Array.isArray(tickets) ? tickets : [])
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => String(t?.status || "") === "open")
    .sort((a, b) => {
      const ga = ticketRowGravity(a.t);
      const gb = ticketRowGravity(b.t);
      if ((ga != null) !== (gb != null)) return ga != null ? -1 : 1;
      if (ga != null && ga !== gb) return gb - ga;
      return a.i - b.i;
    })
    .map(({ t }) => t);
}

export function ticketRunReceipt(ticket) {
  const t = ticket && typeof ticket === "object" ? ticket : {};
  const ticketId = String(t.ticket_id || "").trim();
  const runId = String(t.live_run_id || t.dry_run_id || t.run_id || ticketId).trim();
  const { yld, y, gate } = _yieldParts(t);
  const yieldBits = [];
  if (t.report_pending) yieldBits.push("report pending");
  const rowsWith = rowsWithValues(y);
  const interiors = _int(yld.rcd_interiors_rows);
  if (rowsWith != null) yieldBits.push(`+${rowsWith} rows with values`);
  else if (interiors != null) yieldBits.push(`+${interiors} interiors rows`);
  yieldBits.push(...catchYieldBits(y));
  const images = _int(y.ocr_pages_read ?? y.images_read);
  if (images != null) yieldBits.push(`${images} images read`);
  if (gate.quarantined != null) yieldBits.push(`${_int(gate.quarantined) ?? 0} quarantined`);
  const yieldLine = yieldBits.length ? yieldBits.join(" · ") : "yield not read";
  const status = String(t.status || "open").trim();
  return {
    runId,
    ticketId,
    yieldBits,
    yieldLine,
    status,
    line: [runId, yieldLine, status].filter(Boolean).join(" · "),
  };
}

export function ticketsFaceLine(tickets) {
  const open = openTicketsByRowGravity(tickets);
  if (!open.length) return { line: TICKETS_UNREAD_LINE, first: null, open: [] };
  const t = open[0];
  const { yld, y, gate } = _yieldParts(t);
  const bits = [_triggerWords(t.trigger)];
  if (t.report_pending) bits.push("report pending");
  const rowsWith = rowsWithValues(y);
  const interiors = _int(yld.rcd_interiors_rows);
  if (rowsWith != null) bits.push(`+${rowsWith} rows with values`);
  else if (interiors != null) bits.push(`+${interiors} interiors rows`);
  bits.push(...catchYieldBits(y));
  const images = _int(y.ocr_pages_read ?? y.images_read);
  if (images != null) bits.push(`${images} images read`);
  bits.push(`${_int(gate.quarantined) ?? 0} quarantined`);
  return {
    line: `Reprocess tickets — ${open.length} open · first: ${_bidShort(t.bid)} (${bits.join(" · ")}) → Review`,
    first: t,
    open,
  };
}

/** ``read_failed`` rows from the list ({part, code}) as one line, or "". */
export function ticketsReadFailedLine(body) {
  const rows = Array.isArray(body?.read_failed) ? body.read_failed : [];
  const parts = rows
    .filter((row) => row && typeof row.part === "string" && row.part)
    .map((row) => `${tr(row.part)} (${String(row.code || "unread")})`);
  return parts.length ? tr("Read failed: {parts}.").replace("{parts}", parts.join(", ")) : "";
}

async function _readTickets(pfx, opts) {
  const list = typeof opts.listTickets === "function" ? opts.listTickets : listTickets;
  try {
    const body = await list(pfx);
    const tickets = Array.isArray(body?.tickets) ? body.tickets : [];
    const face = ticketsFaceLine(tickets);
    const failed = ticketsReadFailedLine(body);
    return {
      ...face,
      line: failed ? `${face.line} · ${failed}` : face.line,
      prefix: pfx,
      tickets,
      held: body?.held && typeof body.held === "object" ? body.held : null,
    };
  } catch {
    return null;
  }
}

export async function fetchTickets(prefix, opts = {}) {
  const pfx = String(prefix || "").trim();
  if (!pfx) return null;
  if (typeof opts.listTickets === "function") return _readTickets(pfx, opts);
  const { shareRightPaneRead } = await import("./right_pane_read_share.js");
  return shareRightPaneRead(`tickets:${pfx}`, () => _readTickets(pfx, opts));
}

function _btn(doc, label, kind) {
  const b = doc.createElement("button");
  b.type = "button";
  b.className = "luxon-pathway-btn";
  b.dataset.reprocessAct = kind;
  b.textContent = label;
  return b;
}

function _noteP(doc, key, color, textContent = "") {
  const p = doc.createElement("p");
  p.dataset[key] = "1";
  p.style.cssText = `margin:0;flex-basis:100%;font-size:var(--lux-fs-xs, 0.8rem);color:${color}`;
  if (textContent) p.textContent = textContent;
  return p;
}

export function paintTickets(host, face, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let el = host.querySelector(`[${TICKETS_ATTR}]`);
  if (!face) {
    el?.remove();
    _last = null;
    return null;
  }
  _last = face;
  if (!el) {
    el = doc.createElement("div");
    el.setAttribute(TICKETS_ATTR, "1");
    el.style.cssText =
      "margin-top:6px;font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-2, #b9c1cc);display:flex;flex-wrap:wrap;gap:6px;align-items:center";
    host.appendChild(el);
  }
  el.replaceChildren();
  const text = doc.createElement("span");
  text.dataset.reprocessLine = "1";
  const state = lastRuntimeState();
  const first = face.first;
  const tid = String(first?.ticket_id || state?.tickets?.open_items?.[0]?.ticket_id || "").trim();
  let named = stateTicketsPresent(state) ? `Reprocess tickets — ${ticketsStateLine(state.tickets)}` : face.line;
  if (tid && named !== TICKETS_UNREAD_LINE && !named.includes(tid)) named = `${named} · ${tid}`;
  text.textContent = named === TICKETS_UNREAD_LINE ? `${tr("Reprocess tickets:")} ${tr("as-of unread")}` : named;
  text.dataset.reprocessUnread = first ? "0" : "1";
  if (tid) text.dataset.ticketId = tid;
  if (first) {
    const receipt = ticketRunReceipt(first);
    if (receipt.runId) text.dataset.runId = receipt.runId;
    if (receipt.line) el.dataset.runReceipt = receipt.line;
  }
  text.title = first ? tr("Preview only. Approve to save.") : tr(TICKETS_NOT_READ_YET);
  el.appendChild(text);
  const status = _noteP(doc, "reprocessStatus", "#9aa1ad");
  status.setAttribute("role", "status");
  if (first) {
    const pfx = face.prefix || first.bid;
    const approve = _btn(doc, tr("Approve ticket →"), "approve");
    if (first.report_pending) {
      approve.disabled = true;
      approve.title = tr("Approve waits for the report.");
    }
    const deny = _btn(doc, tr("Deny ticket →"), "deny");
    const reason = doc.createElement("input");
    reason.type = "text";
    reason.dataset.reprocessReason = "1";
    reason.placeholder = tr("Deny or force reason");
    reason.setAttribute("aria-label", tr("Deny or force reason"));
    reason.style.cssText = "min-width:12rem;font:inherit";
    const force = _btn(doc, tr("Force live (admin) →"), "force");
    const held = face.held;
    const hold = _btn(
      doc,
      held ? tr("Release — let it publish itself") : tr("Hold — pause auto-publish"),
      held ? "release" : "hold",
    );
    hold.addEventListener("click", async () => {
      hold.disabled = true;
      try {
        if (held) {
          await (opts.releaseHold || releaseHold)(pfx);
          status.textContent = tr("Hold released — the runtime publishes itself when the check is clean.");
        } else {
          await (opts.holdTicket || holdTicket)(pfx, String(reason.value || "").trim());
          status.textContent = tr("Held — the runtime will not publish until you Release or Approve.");
        }
      } catch (err) {
        status.textContent = String(err?.message || tr("Hold did not save."));
        hold.disabled = false;
      }
    });
    if (held) {
      el.appendChild(
        _noteP(
          doc,
          "reprocessHeld",
          "#f5c97c",
          tr("Held by {who} — nothing publishes until Release or Approve.").replace(
            "{who}",
            String(held.by || "?"),
          ),
        ),
      );
    }
    approve.addEventListener("click", async () => {
      approve.disabled = true;
      status.textContent = tr("Approving — live Process starts with this sha.");
      try {
        const body = await (opts.approveTicket || approveTicket)(first.ticket_id, pfx);
        status.textContent = `${tr("Ticket approved — live Process accepted.")} ${body.live_run_id || ""}`.trimEnd();
        if (!el.querySelector('[data-reprocess-act="open-outputs"]')) {
          const outBtn = _btn(doc, tr("Open Outputs →"), "open-outputs");
          outBtn.addEventListener("click", () => {
            try {
              globalThis.window?.eventBus?.publish?.("request:open_panel", { id: "outputs" });
            } catch {
              /* best-effort */
            }
          });
          el.insertBefore(outBtn, status);
        }
      } catch (err) {
        status.textContent = String(err?.message || tr("Approve did not start."));
        approve.disabled = false;
      }
    });
    deny.addEventListener("click", async () => {
      const why = String(reason.value || "").trim();
      if (!why) {
        status.textContent = tr("Deny needs a reason.");
        return;
      }
      deny.disabled = true;
      try {
        await (opts.denyTicket || denyTicket)(first.ticket_id, pfx, why);
        status.textContent = tr("Ticket denied — nothing live.");
      } catch (err) {
        status.textContent = String(err?.message || tr("Deny did not save."));
        deny.disabled = false;
      }
    });
    force.addEventListener("click", async () => {
      const why = String(reason.value || "").trim();
      if (!why) {
        status.textContent = tr("Force needs a reason.");
        return;
      }
      force.disabled = true;
      status.textContent = tr("Forcing live Process — admin only.");
      try {
        await (opts.forceLiveProcess || forceLiveProcess)(pfx, why);
        status.textContent = tr("Forced live Process accepted.");
      } catch (err) {
        status.textContent = String(err?.message || tr("Force did not start."));
        force.disabled = false;
      }
    });
    const report = _btn(doc, tr("Read report →"), "trace");
    report.dataset.traceOpen = "1";
    report.addEventListener("click", () =>
      publishOpenTrace({ prefix: pfx, run_id: first.dry_run_id, ticket_id: first.ticket_id }, opts),
    );
    el.append(approve, deny, reason, force, hold, report);
    const diffLine = ticketDiffSummaryLine(first);
    if (diffLine) el.appendChild(_noteP(doc, "ticketDiffSummary", "#9bd3ff", diffLine));
    const warn = catchApproveWarn(first);
    if (warn) el.appendChild(_noteP(doc, "catchApproveWarn", "#f5c97c", tr(warn)));
  }
  el.appendChild(status);
  return el;
}

export function attachReprocessTickets(host, opts = {}) {
  if (!host) return { note: () => {}, clear: () => {}, dispose: () => {} };
  let active = false;
  const prefix = () => {
    try {
      return commandFacePrefix(
        selectBidPrefix(),
        typeof opts.getPrefix === "function" ? opts.getPrefix() : "",
      );
    } catch {
      return typeof opts.getPrefix === "function" ? String(opts.getPrefix() || "").trim() : "";
    }
  };
  const refresh = async () => {
    if (!active) return;
    const face = await fetchTickets(prefix(), opts);
    if (!active || host.isConnected === false) return;
    paintTickets(host, face, opts);
  };
  const off = subscribeBidContext({
    isVisible: typeof opts.isVisible === "function" ? opts.isVisible : () => active,
    refresh: () => void refresh(),
    also: ["decision:row_added", "ingest:row_added"],
  });
  return {
    note() {
      active = true;
      void refresh();
    },
    clear() {
      active = false;
      paintTickets(host, null);
    },
    dispose() {
      active = false;
      try {
        off?.();
      } catch {
        /* best-effort */
      }
    },
  };
}
