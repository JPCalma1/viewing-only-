/** Tuesday Approve hop — named human. Model never SoR. */

import { DECISION_FROM_UNREAD } from "./decision_row_face.js";
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { fetchTuesdayRail } from "./tuesday_rail_face.js";

export const APPROVE_NOTE = "Tuesday rail — named human Approve";
export const APPROVE_FROM_UNREAD = DECISION_FROM_UNREAD;
export const APPROVE_FROM_UNREAD_PATH = "Check the rows →";

let _onApprove = null;

function paintFromUnread(doc, opts = {}) {
  const el = doc?.querySelector?.("[data-role='tuesday-approve-receipt']");
  if (el) {
    el.hidden = false;
    el.setAttribute("data-from-unread", "1");
    el.removeAttribute("data-method");
    el.removeAttribute("data-actor-hash");
    el.textContent = tr(APPROVE_FROM_UNREAD);
  }
  const decide = doc?.querySelector?.("[data-tuesday-step='decide']");
  if (decide) {
    decide.removeAttribute("data-ready");
    decide.setAttribute("data-from-unread", "1");
    decide.setAttribute("data-reason", APPROVE_FROM_UNREAD);
    decide.setAttribute("title", tr(APPROVE_FROM_UNREAD));
  }
  const host = el?.parentElement || opts.host || doc?.body;
  if (host && doc && !host.querySelector("[data-from-unread-path]")) {
    const btn = pathwayButton(tr(APPROVE_FROM_UNREAD_PATH), { id: "versions" }, { document: doc });
    if (btn) {
      btn.setAttribute("data-from-unread-path", "1");
      host.appendChild(btn);
    }
  }
}

async function readApproveBits(prefix, opts) {
  const customFrom = typeof opts.readFrom === "function";
  const customTicket = typeof opts.readTicket === "function";
  if (customFrom || customTicket) {
    return {
      from: customFrom ? String((await opts.readFrom(prefix)) || "").trim() : "",
      ticket: customTicket ? String((await opts.readTicket(prefix)) || "").trim() : "",
    };
  }
  const fetchRail = typeof opts.fetchRail === "function" ? opts.fetchRail : fetchTuesdayRail;
  const body = await fetchRail(prefix, opts);
  const steps = Array.isArray(body?.steps) ? body.steps : [];
  const decide = steps.find((s) => s && s.id === "decide") || {};
  const proc = steps.find((s) => s && s.id === "process") || {};
  return {
    from: String((decide.glance && decide.glance.from) || "").trim(),
    ticket: String(proc.ticket_id || decide.ticket_id || "").trim(),
  };
}

export function mountTuesdayApprove(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  const host = opts.host || doc.body;
  let btn = doc.querySelector("[data-role='tuesday-approve']");
  if (!btn) {
    btn = doc.createElement("button");
    btn.type = "button";
    btn.setAttribute("data-role", "tuesday-approve");
    btn.textContent = tr("Approve");
    btn.addEventListener("click", () => {
      const prefix = String(btn.getAttribute("data-prefix") || opts.prefix || "").trim();
      void _onApprove?.(prefix);
    });
    host.appendChild(btn);
    const rec = doc.createElement("p");
    rec.setAttribute("data-role", "tuesday-approve-receipt");
    rec.hidden = true;
    host.appendChild(rec);
  }
  const held = String(opts.prefix || "").trim();
  if (held) btn.setAttribute("data-prefix", held);
  return btn;
}

export function bindTuesdayApprove(opts = {}) {
  if (_onApprove && !opts.force) return;
  const listEntries = opts.listEntries;
  const transition = opts.transition;
  const prefixFn = typeof opts.getPrefix === "function" ? opts.getPrefix : () => "";
  _onApprove = async (hint) => {
    const prefix = String(hint || prefixFn() || "").trim();
    if (!prefix || typeof listEntries !== "function" || typeof transition !== "function") {
      return { ok: false, reason: "no_prefix" };
    }
    const doc = opts.document || (typeof document !== "undefined" ? document : null);
    const bits = await readApproveBits(prefix, opts);
    if (!bits.from || bits.from === "0") {
      paintFromUnread(doc, opts);
      return { ok: false, reason: "from_unread" };
    }
    const listed = await listEntries(prefix);
    const row = (listed?.entries || []).find((e) => e.state === "open" || e.state === "proposed");
    const id = String(row?.entry_id || "").trim();
    if (!id) return { ok: false, reason: "no_row" };
    const res = await transition(id, prefix, "validated", String(opts.note || APPROVE_NOTE));
    if (!res?.ok) return { ok: false, reason: res?.detail || "transition" };
    const entry = res.entry;
    const method = String(entry?.payload?.method || "").trim();
    const last =
      [...(entry.state_history || [])].reverse().find((ev) => ev?.to_state === "validated") || {};
    const hash = String(last.actor_subject_hash || "").trim();
    const el = doc?.querySelector?.("[data-role='tuesday-approve-receipt']");
    if (el) {
      el.hidden = false;
      el.removeAttribute("data-from-unread");
      el.setAttribute("data-method", method);
      el.setAttribute("data-actor-hash", hash);
      const hopKey = String(res.idempotency_key || "").trim();
      if (hopKey) el.setAttribute("data-idempotency-key", hopKey);
      const tid = bits.ticket.startsWith("rpt-") ? bits.ticket : "";
      if (tid) {
        el.setAttribute("data-ticket-id", tid);
        const dry = tid.slice(4);
        if (dry.startsWith("dry-")) el.setAttribute("data-catch-run-id", dry);
      }
      el.textContent = [method, hash, tid].filter(Boolean).join(" · ");
    }
    return { ok: true, entry, method, actor_subject_hash: hash, ticket_id: bits.ticket };
  };
}
