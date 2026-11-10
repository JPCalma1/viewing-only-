/**
 * Service health on Platform Command. GET only. Does not start Pull,
 * Process, or Return. A ready gateway is not this reading.
 */
import { tr } from "./i18n.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { bidContext } from "./state/stores.js";

function journeyName(id) {
  if (id === "access_open") return tr("Access and Open");
  if (id === "pull_process") return tr("Pull and Process");
  if (id === "engineering_continuity") return tr("Engineering continuity");
  if (id === "issue_return") return tr("Issue and Return");
  return String(id || "");
}

function nextStep(reading) {
  if (!reading) return tr("Open the bid, then read service health again.");
  if (reading.evidence === "no_data" || reading.evidence === "observed_empty") {
    return tr("Open the bid, then read service health again.");
  }
  const detected = Number(reading.correctness && reading.correctness.detected) || 0;
  if (detected > 0) {
    return tr(
      "A correctness incident is open. Admin recovers a sev-1. Approver recovers a sev-2. This does not certify the engineering.",
    );
  }
  const key = String((reading.headline && reading.headline.summary_key) || "");
  if (key === "overdue") {
    return tr(
      "The operation is still open past this window. Recover it from the operation record before starting another.",
    );
  }
  if (key === "failed") {
    return tr("The operation finished without a usable outcome. Retry only after the named reason is fixed.");
  }
  if (key === "unknown") {
    return tr("This journey is not measured completely. Do not treat the gap as success.");
  }
  if (key === "running") {
    return tr("Leave this operation running. Read service health again after it finishes.");
  }
  if (key === "attempt_rejected") {
    return tr("The request was not accepted. It stays visible here. Nothing was started.");
  }
  if (reading.open_attempt && reading.open_attempt.recorded) {
    return tr("An Open was requested for this bid. The usable snapshot is a separate record.");
  }
  if (key === "snapshot_named_open_unmeasured") {
    return tr("A usable snapshot is named. An employee Open is not recorded.");
  }
  if (key === "success") {
    return tr("The recorded outcome names usable output. This does not certify the engineering.");
  }
  return tr("No accepted work is in this window.");
}

function happened(reading) {
  if (!reading || reading.evidence === "no_data" || reading.evidence === "observed_empty") {
    return tr("No journey evidence for this bid.");
  }
  const headline = reading.headline || {};
  const row = (reading.journeys || []).find((item) => item.id === headline.journey) || {};
  return tr("{successful} successful, {failed} failed, {overdue} overdue, {unknown} unknown")
    .replace("{successful}", String(row.successful || 0))
    .replace("{failed}", String(row.failed || 0))
    .replace("{overdue}", String(row.overdue || 0))
    .replace("{unknown}", String(row.unknown || 0));
}

function affected(reading) {
  if (!reading) return tr("No bid is open. Service health waits until a bid is open.");
  if (reading.evidence === "no_data" || reading.evidence === "observed_empty") {
    return tr("No journey evidence for this bid.");
  }
  return journeyName(reading.headline && reading.headline.summary_key ? reading.headline.journey : "");
}

function paintTrace(section, reading) {
  const trace = reading.trace || {};
  const doc = section.ownerDocument;
  const head = doc.createElement("h3");
  head.textContent = tr("This journey");
  section.appendChild(head);
  line(section, "service-health-bid", tr("Bid:") + " " + String(trace.bid || reading.prefix || ""));
  const finishedHead = doc.createElement("h3");
  finishedHead.textContent = tr("What finished");
  section.appendChild(finishedHead);
  line(section, "service-health-finished", String(trace.finished || ""));
  const snap = String(trace.last_usable_snapshot || "");
  line(
    section,
    "service-health-snapshot",
    snap ? tr("Last usable snapshot:") + " " + snap : tr("No usable snapshot is named on this bid."),
  );
  const showCounts = reading.evidence !== "no_data" && reading.evidence !== "observed_empty";
  if (showCounts) {
    line(
      section,
      "service-health-open-counts",
      tr("Open outcomes: {successful} successful, {failed} failed, {unknown} unknown. Unknown is not a success.")
        .replace("{successful}", String(trace.open_successful || 0))
        .replace("{failed}", String(trace.open_failed || 0))
        .replace("{unknown}", String(trace.open_unknown || 0)),
    );
  }
  line(
    section,
    "service-health-eligibility",
    tr(
      "Thirty accepted operations and an unknown share of 0.20 decide budget display only, not a confidence claim. Unknown stays visible.",
    ),
  );
}

function attentionSentence(row) {
  const sentence = tr("{state} {operation} on {bid}. Source revision {revision}. Output {output}.")
    .replace("{state}", String(row.state || ""))
    .replace("{operation}", String(row.operation_id || ""))
    .replace("{bid}", String(row.bid || ""))
    .replace("{revision}", String(row.source_revision || "not_read"))
    .replace("{output}", String(row.output || "not_read"));
  const reason = String(row.reason_code || "").trim();
  if (!reason) return sentence;
  return sentence + " " + tr("Reason {reason}.").replace("{reason}", reason);
}

function attentionRecovery(row) {
  const reason = String(row.reason_code || "");
  if (String(row.state || "") === "overdue") {
    return tr(
      "This operation is still open. Recover it from the operation record before starting another. This does not Approve.",
    );
  }
  if (reason === "id_not_read") {
    return tr(
      "The file was not transferred: no Graph id. Do this: pull it alone, or bind a folder that names it. This does not Approve.",
    );
  }
  if (reason === "file_cap") {
    return tr(
      "This folder passed the file cap. Split the pull. The named files were not transferred. This does not Approve.",
    );
  }
  if (reason === "depth_capped") {
    return tr("This folder is past the depth cap. Bind a shallower folder. This does not Approve.");
  }
  if (reason === "partial_extraction") {
    return tr("Some files in this pull did not transfer. Retry Pull for the named files. This does not Approve.");
  }
  if (reason === "throttled") {
    return tr("Graph throttled this pull. Retry after the backoff. This does not Approve.");
  }
  if (String(row.journey || "") === "issue_return") {
    return tr("Retry Return for this operation after the named reason is fixed. This does not Approve.");
  }
  if (String(row.journey || "") === "access_open") {
    return tr("Open this bid's snapshot again. This does not start Process.");
  }
  return tr("Retry Pull or Process for this operation after the named reason is fixed. This does not Approve.");
}

function paintAttention(section, reading) {
  const rows = Array.isArray(reading.attention) ? reading.attention : [];
  if (!rows.length) return;
  const doc = section.ownerDocument;
  const head = doc.createElement("h3");
  head.textContent = tr("Failed or overdue");
  section.appendChild(head);
  const list = doc.createElement("ul");
  list.dataset.role = "service-health-attention";
  for (const row of rows) {
    const item = doc.createElement("li");
    item.dataset.operation = String(row.operation_id || "");
    item.textContent = attentionSentence(row) + " " + attentionRecovery(row);
    list.appendChild(item);
  }
  section.appendChild(list);
}

function generationSentence(reading) {
  const generation = reading && reading.facts && reading.facts.generation;
  const outcome = String((generation && generation.outcome) || "");
  if (!outcome || outcome === "not_read") return "";
  if (outcome === "unknown") {
    return tr("Generation completion is unknown. It is not a saved proposal and not a failure.");
  }
  if (outcome === "failed") {
    return tr("Generation failed. Reason {reason}. This does not Approve.").replace(
      "{reason}",
      String(generation.reason || "not_read"),
    );
  }
  if (outcome === "proposed" && generation.means_validated === true && generation.covers_current_work === false) {
    return tr("A generation proposal was validated. It does not cover the current work. It is not issued.");
  }
  if (outcome === "proposed" && generation.means_validated === true) {
    return tr("A generation proposal was validated. It is not issued.");
  }
  if (outcome === "proposed") {
    return tr("A generation proposal is saved. It is not validated and not issued.");
  }
  if (outcome === "accepted" || outcome === "running") {
    return tr("Generation is accepted and not finished. This does not Approve.");
  }
  return "";
}

function recoveryText(reading) {
  const asked = reading && reading.open_attempt && reading.open_attempt.recorded
    ? tr("An Open was requested for this bid. The usable snapshot is a separate record.")
    : "";
  const traced = reading && reading.trace && reading.trace.next ? String(reading.trace.next) : "";
  if (asked && traced) return asked + " " + traced;
  if (asked) return asked;
  if (traced) return traced;
  return nextStep(reading);
}

function line(parent, role, text) {
  const el = parent.ownerDocument.createElement("p");
  el.dataset.role = role;
  el.textContent = text;
  parent.appendChild(el);
  return el;
}

/**
 * Paint one reading. `model` is null when no bid is open, or
 * `{ denied: true }` / `{ unread: true }` / a reading payload.
 * @param {HTMLElement} host
 * @param {object|null} model
 */
export function paintServiceHealth(host, model) {
  const doc = host.ownerDocument;
  host.replaceChildren();
  const section = doc.createElement("section");
  section.dataset.role = "service-health-reading";
  section.dataset.healthy = model && model.healthy === true ? "1" : "0";
  section.dataset.evidence = model && model.evidence ? String(model.evidence) : "none";
  const title = doc.createElement("h2");
  title.textContent = tr("Service health");
  section.appendChild(title);
  line(section, "service-health-gateway", tr("A ready gateway is not this reading."));
  const affectedHeading = doc.createElement("h3");
  affectedHeading.textContent = tr("What is affected");
  section.appendChild(affectedHeading);
  const denied = model && model.denied === true;
  const unread = model && model.unread === true;
  const reading = model && model.prefix ? model : null;
  const happenedHeading = doc.createElement("h3");
  happenedHeading.textContent = tr("What happened");
  const nextHeading = doc.createElement("h3");
  nextHeading.textContent = tr("What to do next");
  if (denied) {
    line(section, "service-health-affected", tr("You cannot read this bid's service health."));
    section.appendChild(happenedHeading);
    line(section, "service-health-happened", tr("You cannot read this bid's service health."));
    section.appendChild(nextHeading);
    line(section, "service-health-next", tr("Open a bid you can view, then read service health again."));
  } else if (unread) {
    line(section, "service-health-affected", tr("Service health could not be read."));
    section.appendChild(happenedHeading);
    line(section, "service-health-happened", tr("Service health could not be read."));
    section.appendChild(nextHeading);
    line(section, "service-health-next", tr("Open the bid, then read service health again."));
  } else {
    line(section, "service-health-affected", affected(reading));
    section.appendChild(happenedHeading);
    line(section, "service-health-happened", happened(reading));
    const generation = generationSentence(reading);
    if (generation) line(section, "service-health-generation", generation);
    if (reading && reading.trace) paintTrace(section, reading);
    if (reading) paintAttention(section, reading);
    if (reading && reading.evidence !== "no_data" && reading.evidence !== "observed_empty") {
      const journeys = doc.createElement("ul");
      journeys.dataset.role = "service-health-journeys";
      for (const row of reading.journeys || []) {
        const item = doc.createElement("li");
        item.dataset.journey = row.id;
        item.textContent =
          journeyName(row.id) +
          " — " +
          tr("{successful} successful, {failed} failed, {overdue} overdue, {unknown} unknown")
            .replace("{successful}", String(row.successful || 0))
            .replace("{failed}", String(row.failed || 0))
            .replace("{overdue}", String(row.overdue || 0))
            .replace("{unknown}", String(row.unknown || 0));
        journeys.appendChild(item);
      }
      section.appendChild(journeys);
      const target = reading.target || {};
      line(
        section,
        "service-health-target",
        target.status === "adopted" ? String(target.label || target.version || "") : tr("target not established"),
      );
      const budget = reading.error_budget || {};
      line(
        section,
        "service-health-budget",
        budget.calculable ? String(budget.status || "") : tr("Error budget not calculable"),
      );
      const detected = Number(reading.correctness && reading.correctness.detected) || 0;
      line(
        section,
        "service-health-coverage",
        detected ? String(reading.correctness.statement || "") : tr("none detected within this coverage"),
      );
      line(section, "service-health-certify", tr("This does not certify the engineering."));
      if (!detected) line(section, "service-health-incident", tr("No incident is open on this reading."));
      if (reading.release_priority === "reliability_repair") {
        line(section, "service-health-repair", tr("Reliability repair comes before new capability work."));
      }
      const role = ((reading.journeys || []).find((row) => row.id === (reading.headline || {}).journey) || {}).role;
      if (role) line(section, "service-health-role", tr("Responsible role:") + " " + role);
      const ops = Array.isArray(reading.operations) ? reading.operations : [];
      if (ops.length) {
        const records = doc.createElement("button");
        records.type = "button";
        records.textContent = tr("Show operation records");
        records.setAttribute("aria-label", tr("Show operation records"));
        const list = doc.createElement("ul");
        list.hidden = true;
        list.dataset.role = "service-health-operations";
        for (const op of ops) {
          const item = doc.createElement("li");
          item.textContent = String(op.operation_id || "") + " " + String(op.state || "");
          list.appendChild(item);
        }
        records.addEventListener("click", () => {
          list.hidden = !list.hidden;
          const label = list.hidden ? tr("Show operation records") : tr("Hide operation records");
          records.textContent = label;
          records.setAttribute("aria-label", label);
        });
        section.appendChild(records);
        section.appendChild(list);
      }
    }
    section.appendChild(nextHeading);
    line(section, "service-health-next", recoveryText(reading));
  }
  host.appendChild(section);
}

function livePrefix() {
  try {
    return selectBidPrefix();
  } catch {
    return "";
  }
}

/**
 * @param {{ host: HTMLElement, getPrefix?: () => string, fetchImpl?: typeof fetch, getAuth?: () => Promise<object> }} opts
 */
export function attachServiceHealth({ host, getPrefix, fetchImpl, getAuth } = {}) {
  const root = host.ownerDocument.createElement("div");
  root.dataset.role = "service-health";
  host.appendChild(root);
  paintServiceHealth(root, null);
  const doFetch = fetchImpl || (typeof fetch !== "undefined" ? fetch : null);
  let seq = 0;

  async function note() {
    const mySeq = ++seq;
    const prefix = String(getPrefix ? getPrefix() : livePrefix()).trim();
    if (!prefix) {
      paintServiceHealth(root, null);
      return;
    }
    if (!doFetch) {
      paintServiceHealth(root, { unread: true });
      return;
    }
    try {
      const auth = getAuth ? await getAuth() : await resolveGatewayAuth();
      if (mySeq !== seq) return;
      if (!auth || !auth.configured) {
        paintServiceHealth(root, { unread: true });
        return;
      }
      const url =
        String(auth.gatewayUrl || "").replace(/\/+$/, "") +
        "/v1/reliability/reading?prefix=" +
        encodeURIComponent(prefix);
      const response = await doFetch(url, {
        method: "GET",
        mode: "cors",
        cache: "no-store",
        headers: { Authorization: auth.authorization },
      });
      if (mySeq !== seq) return;
      if (response && response.status === 403) {
        paintServiceHealth(root, { denied: true });
        return;
      }
      if (!response || !response.ok) {
        paintServiceHealth(root, { unread: true });
        return;
      }
      const body = await response.json();
      if (mySeq !== seq) return;
      if (String(getPrefix ? getPrefix() : livePrefix()).trim() !== prefix) return;
      paintServiceHealth(root, body);
    } catch {
      if (mySeq !== seq) return;
      paintServiceHealth(root, { unread: true });
    }
  }

  function clear() {
    seq += 1;
    paintServiceHealth(root, null);
  }

  return { note, clear, el: root };
}

export default { paintServiceHealth, attachServiceHealth };
