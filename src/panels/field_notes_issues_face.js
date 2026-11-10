/**
 * NS-96-b. Field Notes issue list on Help.
 * The gateway adds `issue_face` only when LUXON_FIELD_NOTES_ISSUE_FACE is on.
 * Absent means today's list body, and this face paints nothing.
 * Approve and Send go through gateway/client.js (one Idempotency-Key per click).
 */

import { tr } from "../i18n.js";
import { gatewayJson, newIdempotencyKey } from "../gateway/client.js";

export const ISSUES_PATH = "/v1/field-notes/issues";

const REFUSALS = [
  ["409", "send not wired", "unwired"],
  ["409", "send_unknown:", "pending"],
  ["409", "no confirmed subscribers", "subscribers"],
  ["409", "issue must be approved before send", "unapproved"],
  ["409", "issue requires a recorded human approval", "unapproved"],
  ["409", "issue_approved audit event seq is absent", "unapproved"],
  ["409", "quiet hours", "quiet"],
  ["429", "meter_unread", "meter"],
  ["403", "person actor required", "person"],
];

export function issueFaceOn(body) {
  return Boolean(body && body.issue_face === true);
}

/** Words for one refusal kind. Each `tr()` literal is the dictionary key. */
export function refusalCopy(kind) {
  if (kind === "unwired") {
    return { text: tr("Mail is not wired. Founder approval holds this issue."), fix: tr("Ask IT to set the mail env, then refresh this list."), button: tr("Refresh the issue list"), action: "refresh" };
  }
  if (kind === "pending") {
    return { text: tr("This send is still pending."), fix: tr("Check Sent Items before sending again."), button: tr("Refresh the issue list"), action: "refresh" };
  }
  if (kind === "subscribers") {
    return { text: tr("No confirmed subscribers."), fix: tr("Confirm a subscriber, then send again."), button: tr("Open Field Notes"), action: "notes" };
  }
  if (kind === "unapproved") {
    return { text: tr("This issue is not approved."), fix: tr("Approve the issue, then send."), button: tr("Approve this issue"), action: "approve" };
  }
  if (kind === "quiet") {
    return { text: tr("Quiet hours. Send waits for weekdays 08:00-19:00 Asia/Manila."), fix: tr("Send on a weekday inside that window."), button: tr("Refresh the issue list"), action: "refresh" };
  }
  if (kind === "meter") {
    return { text: tr("The mail meter could not be read."), fix: tr("Wait, then send again."), button: tr("Send again"), action: "send" };
  }
  if (kind === "person") {
    return { text: tr("A person has to do this. A shared sign-in cannot."), fix: tr("Sign in with your own Microsoft account, then try again."), button: tr("Sign in with Microsoft"), action: "signin" };
  }
  return { text: tr("This issue action did not go through."), fix: tr("Refresh the list, then try again."), button: tr("Refresh the issue list"), action: "refresh" };
}

/** Status plus a fixed prefix. Anything else is the generic line — never the raw detail. */
export function mapIssueRefusal(status, detail) {
  const code = String(status ?? "");
  const text = typeof detail === "string" ? detail : "";
  for (const [want, prefix, kind] of REFUSALS) {
    if (code === want && text.startsWith(prefix)) return refusalCopy(kind);
  }
  return refusalCopy("generic");
}

/** One successful send response is one receipt and one send. They move together. */
export function applySendReceipt(log, body) {
  const base = { receipts: Number(log?.receipts) || 0, sends: Number(log?.sends) || 0 };
  const status = String(body?.status || "");
  if (status !== "sent" && status !== "partial") return base;
  const sends = base.sends + 1;
  return { receipts: sends, sends };
}

function skipLiveFetch() {
  try {
    return Boolean(import.meta.env && import.meta.env.VITEST);
  } catch {
    return false;
  }
}

function defaultJson(path, req) {
  return gatewayJson(path, req, { panel: "help_sos" });
}

function detailOf(err) {
  const detail = err?.body?.detail;
  return typeof detail === "string" ? detail : "";
}

function statusWord(status) {
  if (status === "needs_approval") return tr("Needs approval");
  if (status === "approved") return tr("Approved");
  if (status === "sent") return tr("Sent");
  if (status === "partial") return tr("Partly sent");
  return tr("Status not listed");
}

/**
 * @param {HTMLElement} host
 * @param {{ issue_face?: boolean, issues?: object[], log?: { receipts: number, sends: number }, refusal?: object }} state
 * @param {{ document?: Document, isAdmin?: () => boolean, gatewayJson?: Function, openHref?: (href: string) => void }} [opts]
 */
export function paintFieldNotesIssues(host, state, opts = {}) {
  const doc = opts.document || host?.ownerDocument || document;
  host?.querySelector("[data-field-notes-issues]")?.remove();
  if (!host || !issueFaceOn(state)) return null;
  const admin = typeof opts.isAdmin === "function" ? Boolean(opts.isAdmin()) : false;
  const issues = Array.isArray(state.issues) ? state.issues : [];
  const log = state.log || { receipts: 0, sends: 0 };
  const section = doc.createElement("section");
  section.dataset.sosDyn = "1";
  section.dataset.fieldNotesIssues = "1";
  section.style.cssText = "margin:12px 0 0;padding:8px 10px;border:1px solid #3a404a;border-radius:6px;";
  const title = doc.createElement("div");
  title.style.cssText = "font-weight:600;font-size:var(--lux-fs-xs, 0.8rem);color:#e8eef8";
  title.textContent = tr("Field Notes issues");
  section.appendChild(title);
  const receipt = doc.createElement("p");
  receipt.dataset.sendReceipts = String(log.receipts);
  receipt.dataset.sendCount = String(log.sends);
  receipt.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:4px 0";
  receipt.textContent = `${tr("Receipts")} ${log.receipts}. ${tr("Sends")} ${log.sends}.`;
  section.appendChild(receipt);
  if (!issues.length) {
    const empty = doc.createElement("p");
    empty.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:0";
    empty.textContent = tr("No issues are drafted yet.");
    section.appendChild(empty);
  }
  for (const issue of issues) {
    section.appendChild(paintIssue(doc, issue, admin, state, opts));
  }
  host.appendChild(section);
  opts._state = { issue_face: true, issues, log, refusal: state.refusal || null };
  return section;
}

function paintIssue(doc, issue, admin, state, opts) {
  const row = doc.createElement("div");
  row.dataset.issueId = String(issue?.issue_id || "");
  row.style.cssText = "margin:8px 0 0;font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da";
  const id = doc.createElement("div");
  id.textContent = String(issue?.issue_id || "");
  const title = doc.createElement("div");
  title.textContent = String(issue?.lead_title || "");
  const status = doc.createElement("div");
  status.textContent = statusWord(issue?.status);
  row.append(id, title, status);
  const st = String(issue?.status || "");
  if (admin && st !== "approved" && st !== "sent" && st !== "partial") {
    row.appendChild(actButton(doc, "Approve", "approve", issue, state, opts));
  }
  if (admin && (st === "approved" || st === "partial")) {
    row.appendChild(actButton(doc, "Send", "send", issue, state, opts));
  }
  const refusal = state.refusal;
  if (refusal && refusal.issueId === String(issue?.issue_id || "")) {
    row.appendChild(paintRefusal(doc, refusal.mapped, issue, state, opts));
  }
  return row;
}

function actButton(doc, label, action, issue, state, opts) {
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "panel-quick-btn";
  btn.dataset.issueAct = action;
  btn.textContent = tr(label);
  btn.addEventListener("click", () => runAct(action, issue, state, opts));
  return btn;
}

function paintRefusal(doc, mapped, issue, state, opts) {
  const box = doc.createElement("div");
  box.dataset.issueRefusal = "1";
  const words = doc.createElement("p");
  words.style.cssText = "margin:4px 0";
  words.textContent = `${mapped.text} ${mapped.fix}`;
  box.appendChild(words);
  if (mapped.action === "notes") {
    const link = doc.createElement("a");
    link.href = "/notes";
    link.className = "panel-quick-btn";
    link.textContent = mapped.button;
    link.addEventListener("click", (ev) => {
      if (typeof opts.openHref === "function") {
        ev.preventDefault();
        opts.openHref("/notes");
      }
    });
    box.appendChild(link);
  } else {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "panel-quick-btn";
    btn.dataset.issueFix = mapped.action;
    btn.textContent = mapped.button;
    btn.addEventListener("click", () => runAct(mapped.action, issue, state, opts));
    box.appendChild(btn);
  }
  return box;
}

function queueAct(opts, job) {
  const prev = opts._chain || Promise.resolve();
  const next = prev.then(job, job);
  opts._chain = next;
  return next;
}

async function runAct(action, issue, _state, opts) {
  const host = opts.host;
  if (!host) return;
  if (action === "signin") {
    try {
      window.eventBus?.publish?.("request:open_panel", { id: "chat", source: "pathway" });
    } catch {
      /* the sign-in door is best-effort */
    }
    return;
  }
  return queueAct(opts, async () => {
    const state = opts._state || _state;
    if (action === "refresh") {
      await reload(host, state, opts);
      return;
    }
    if (action !== "approve" && action !== "send") return;
    const json = opts.gatewayJson || defaultJson;
    const id = encodeURIComponent(String(issue?.issue_id || ""));
    try {
      const rec = await json(`${ISSUES_PATH}/${id}/${action}`, {
      method: "POST",
      headers: { "Idempotency-Key": newIdempotencyKey() },
    });
      const issues = (state.issues || []).map((row) =>
        String(row?.issue_id || "") === String(issue?.issue_id || "") && rec && typeof rec === "object"
          ? { ...row, ...rec }
          : row,
      );
      const log = action === "send" ? applySendReceipt(state.log, rec) : state.log;
      paintFieldNotesIssues(host, { ...state, issues, log, refusal: null, issue_face: true }, opts);
    } catch (err) {
      const mapped = mapIssueRefusal(err?.status, detailOf(err));
      paintFieldNotesIssues(host, {
        ...state,
        issue_face: true,
        refusal: { issueId: String(issue?.issue_id || ""), mapped },
      }, opts);
    }
  });
}

async function reload(host, state, opts) {
  const json = opts.gatewayJson || defaultJson;
  try {
    const body = await json(ISSUES_PATH, { method: "GET" });
    if (!issueFaceOn(body)) {
      host.querySelector("[data-field-notes-issues]")?.remove();
      return;
    }
    paintFieldNotesIssues(host, {
      issue_face: true,
      issues: body.issues,
      log: state.log,
      refusal: null,
    }, opts);
  } catch (err) {
    const mapped = mapIssueRefusal(err?.status, detailOf(err));
    paintFieldNotesIssues(host, { ...state, issue_face: true, refusal: { issueId: "", mapped } }, opts);
  }
}

export async function mountFieldNotesIssueFace(host, opts = {}) {
  if (!host) return () => {};
  if (!opts.gatewayJson && skipLiveFetch()) return () => {};
  const json = opts.gatewayJson || defaultJson;
  let body = null;
  try {
    body = await json(ISSUES_PATH, { method: "GET" });
  } catch {
    body = null;
  }
  if (opts.cancelled?.()) return () => {};
  if (!host.isConnected) return () => {};
  let admin = false;
  if (typeof opts.isAdmin === "function") admin = Boolean(opts.isAdmin());
  else if (issueFaceOn(body)) {
    try {
      const { hasRole } = await import("../viewer_main_read.js");
      admin = Boolean(hasRole("admin"));
    } catch {
      admin = false;
    }
  }
  const paintOpts = { ...opts, host, isAdmin: () => admin, gatewayJson: json };
  const section = paintFieldNotesIssues(host, {
    issue_face: issueFaceOn(body),
    issues: body?.issues,
    log: { receipts: 0, sends: 0 },
  }, paintOpts);
  return () => section?.remove();
}
