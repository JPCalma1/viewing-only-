import { tr } from "./i18n.js";
import { readJourney } from "./journey_record_read.js";
import { readGovernance } from "./project_whos_who.js";
import { keyForRetryableWrite, settleRetryableWrite } from "./idempotency_header.js";
import { pathwayButton } from "./pathway_button.js";
import { openSnapshot } from "./state/open_snapshot.js";

const trimmed = (value) => String(value ?? "").trim();

function proposalKey(row) {
  return JSON.stringify([
    trimmed(row?.rule_id),
    trimmed(row?.target_csv),
    trimmed(row?.target_row_key),
  ]);
}

export function heldByLine(counts) {
  if (!Number.isInteger(counts?.proposals) || !Number.isInteger(counts?.decisions)) {
    return tr("What holds this bid could not be read.");
  }
  return tr("Machine proposals pending {p} · decisions open {d}")
    .replace("{p}", String(counts.proposals))
    .replace("{d}", String(counts.decisions));
}

export function pendingProposalRows(csvRows, auditDecisions) {
  const decided = new Set(
    (Array.isArray(auditDecisions) ? auditDecisions : [])
      .filter((row) => String(row?.kind || "proposal_decision") === "proposal_decision")
      .map(proposalKey),
  );
  return (Array.isArray(csvRows) ? csvRows : []).filter((row) => {
    if (!trimmed(row?.rule_id)) return false;
    return !decided.has(proposalKey(row));
  });
}

function errorDetail(response) {
  return Promise.resolve()
    .then(() => response?.json?.())
    .then((body) => {
      const detail = body?.detail;
      if (typeof detail === "string") return detail;
      if (Array.isArray(detail)) {
        return detail.map((item) => typeof item === "string" ? item : item?.msg || "").filter(Boolean).join("; ");
      }
      return "";
    })
    .catch(() => "");
}

function projectFromPrefix(prefix) {
  return trimmed(prefix).split("/")[1] || "";
}

/** The server's pending set (whole audit, Train A #2): rows, null when the proposals file is absent. */
async function loadServerPending(prefix, gatewayFetch) {
  if (typeof gatewayFetch !== "function") throw new Error("unread");
  const response = await gatewayFetch(`/v1/proposals/pending?prefix=${encodeURIComponent(prefix)}`);
  if (!response?.ok) throw new Error(`HTTP ${response?.status || 0}`);
  const body = await response.json();
  if (body?.csvFound === false) return null;
  if (!Array.isArray(body?.pending)) throw new Error("unread");
  return body.pending;
}

function askLine(governance) {
  if (governance?.read !== false) {
    if (governance?.stage === "sandbox") {
      return tr("Ask an operator on this project to accept or reject them.");
    }
    const names = (Array.isArray(governance?.approvers) ? governance.approvers : [])
      .map(trimmed)
      .filter(Boolean);
    if (names.length) return tr("Ask {names} to accept or reject them.").replace("{names}", names.join(", "));
  }
  return tr("Ask an approver on this project to accept or reject them.");
}

export async function paintHeldBy(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  const prefix = trimmed(opts.prefix);
  // A batch result belongs to its bid: carry it across this bid's refresh, never onto another bid.
  const previousStatus = host.dataset?.dsBulkPrefix === prefix
    ? host.querySelector?.('[data-role="ds-bulk-status"]')?.textContent || host.dataset?.dsBulkStatus || ""
    : "";
  if (host.dataset) {
    host.dataset.dsBulkPrefix = prefix;
    if (!previousStatus) delete host.dataset.dsBulkStatus;
  }
  const section = doc.createElement("section");
  section.dataset.role = "ds-held-by";
  const line = doc.createElement("p");
  line.dataset.role = "ds-held-by-line";
  line.textContent = tr("What holds this bid could not be read.");
  section.appendChild(line);
  host.replaceChildren(section);

  const status = doc.createElement("p");
  status.dataset.role = "ds-bulk-status";
  status.textContent = previousStatus;
  if (previousStatus) section.appendChild(status);
  const current = () => typeof opts.isCurrent !== "function" || opts.isCurrent();
  const appendRetry = () => {
    if (typeof opts.onDone !== "function") return;
    const retry = doc.createElement("button");
    retry.type = "button";
    retry.dataset.role = "ds-held-by-retry";
    retry.textContent = tr("Retry");
    retry.addEventListener("click", () => {
      status.textContent = "";
      delete host.dataset.dsBulkStatus;
      Promise.resolve().then(() => opts.onDone()).catch(() => {});
    });
    section.appendChild(retry);
  };
  let journey = null;
  try {
    journey = await (opts.readJourney || readJourney)(prefix);
  } catch {
    journey = null;
  }
  if (!current()) return section;
  const counts = journey?.counts;
  line.textContent = heldByLine(counts);
  if (!Number.isInteger(counts?.proposals) || !Number.isInteger(counts?.decisions)) {
    appendRetry();
  }
  if (!Number.isInteger(counts?.proposals) || counts.proposals <= 0) return section;

  if (!opts.canApprove) {
    let governance = null;
    try {
      governance = await (opts.readGovernance || readGovernance)(opts.project || projectFromPrefix(prefix));
    } catch {
      governance = null;
    }
    if (!current()) return section;
    const ask = doc.createElement("p");
    ask.dataset.role = "ds-held-by-ask";
    ask.textContent = askLine(governance);
    section.appendChild(ask);
    return section;
  }

  const versionsDoor = (text) => {
    status.textContent = tr(text);
    host.dataset.dsBulkStatus = status.textContent;
    if (!status.isConnected) section.appendChild(status);
    status.appendChild(pathwayButton("Open Versions →", { id: "versions" }, { document: doc }));
    return section;
  };
  // Train A #1: accept/reject is published-only (open_snapshot §4 rule 5) — a dry-run Open offers no batch.
  const snap = opts.snapshot || openSnapshot.get();
  if (snap?.kind === "review") {
    return versionsDoor("This Open is a dry run — accept or reject proposals on the published bid. Open it in Versions.");
  }

  let pending;
  try {
    pending = await (opts.loadPending || (() => loadServerPending(prefix, opts.gatewayFetch)))(prefix);
    if (pending !== null && !Array.isArray(pending)) throw new Error("unread");
  } catch {
    if (!current()) return section;
    status.textContent = tr("What holds this bid could not be read.");
    host.dataset.dsBulkStatus = status.textContent;
    if (!status.isConnected) section.appendChild(status);
    appendRetry();
    return section;
  }
  if (!current()) return section;
  if (pending === null) {
    return versionsDoor("The proposals file is not on this open snapshot — open the bid in Versions.");
  }

  const controls = doc.createElement("div");
  const reason = doc.createElement("input");
  reason.type = "text";
  reason.maxLength = 2000;
  reason.dataset.role = "ds-bulk-reason";
  reason.placeholder = tr("One reason for the whole batch");
  const accept = doc.createElement("button");
  accept.type = "button";
  accept.dataset.dsBulk = "accept";
  accept.textContent = tr("Accept all pending ({n})").replace("{n}", String(pending.length));
  const reject = doc.createElement("button");
  reject.type = "button";
  reject.dataset.dsBulk = "reject";
  reject.textContent = tr("Reject all pending ({n})").replace("{n}", String(pending.length));
  const buttons = [accept, reject];
  let busy = false;
  const updateDisabled = () => {
    for (const button of buttons) button.disabled = busy || !reason.value.trim() || pending.length === 0;
    reason.disabled = busy;
  };
  reason.addEventListener("input", updateDisabled);
  updateDisabled();
  controls.append(reason, accept, reject);
  section.appendChild(controls);
  if (!status.isConnected) section.appendChild(status);

  const run = async (decision) => {
    if (busy || !reason.value.trim() || pending.length === 0) return;
    busy = true;
    updateDisabled();
    let completed = 0;
    let message = "";
    for (const row of pending) {
      const body = {
        key_prefix: prefix,
        rule_id: trimmed(row.rule_id),
        target_csv: trimmed(row.target_csv),
        target_column: trimmed(row.target_column),
        target_row_key: trimmed(row.target_row_key),
        decision,
        notes: reason.value,
      };
      const fingerprint = JSON.stringify([
        prefix,
        body.rule_id,
        body.target_csv,
        body.target_row_key,
        decision,
        body.notes,
      ]);
      try {
        const key = keyForRetryableWrite(fingerprint, "proposal-decision");
        const response = await (opts.post || opts.gatewayFetch)?.("/v1/proposals/decision", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": key },
          body: JSON.stringify(body),
        });
        if (!response) throw new Error(tr("What holds this bid could not be read."));
        settleRetryableWrite(fingerprint, response.status);
        if (!response.ok) {
          const detail = await errorDetail(response);
          throw new Error(detail || `HTTP ${response.status}`);
        }
        completed += 1;
      } catch (error) {
        message = tr("Stopped at {k} of {n}: {detail}")
          .replace("{k}", String(completed))
          .replace("{n}", String(pending.length))
          .replace("{detail}", error?.message || tr("What holds this bid could not be read."));
        break;
      }
    }
    if (!message) {
      message = tr(decision === "accept" ? "Accepted {k} of {n}." : "Rejected {k} of {n}.")
        .replace("{k}", String(completed))
        .replace("{n}", String(pending.length));
    }
    status.textContent = message;
    host.dataset.dsBulkStatus = message;
    busy = false;
    updateDisabled();
    try {
      await opts.onDone?.();
    } catch {
      // Keep the completed/partial batch result visible.
    }
  };
  accept.addEventListener("click", () => { void run("accept"); });
  reject.addEventListener("click", () => { void run("reject"); });
  return section;
}
