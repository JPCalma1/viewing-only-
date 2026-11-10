/** Planning comparison for two saved methods. Opening this control does not evaluate. */
import { tr } from "./i18n.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { pathwayButton } from "./pathway_button.js";

function text(parent, tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  parent.append(node);
  return node;
}

const comparedByEntry = new Map();

async function planningFetch(path, init) {
  const { gatewayUrl, authorization } = await resolveGatewayAuth();
  if (!gatewayUrl || !authorization) throw new Error(tr("Sign in to compare planning and cost."));
  const response = await fetchWithDeadline(`${gatewayUrl.replace(/\/$/, "")}${path}`, {
    ...init,
    headers: { Authorization: authorization, ...(init.headers || {}) },
  }, 20000);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof data.detail === "string" ? data.detail : tr("Could not compare planning. Refresh the saved proposal.");
    throw new Error(detail);
  }
  return data;
}

async function planningRequest(path, body, key) {
  return planningFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(body),
  });
}

export function renderReuseReading(parent, reading) {
  const section = document.createElement("section");
  section.dataset.reuseReading = "1";
  text(section, "h5", tr("Later project"));
  if (reading?.target_bid) {
    text(section, "p", `${tr("Target bid")} ${reading.target_bid}`);
    text(section, "p", tr("Selecting a bid does not establish chronology or engineering compatibility."));
  }
  text(section, "p", tr("Engineering compatibility is not established."));
  const precedent = (reading?.precedent_conditions || []).find((row) => row.id === "pinned-total");
  text(section, "p", precedent
    ? `${tr("Issued method total")} ${precedent.value} ${precedent.unit || ""}`.trim()
    : tr("The issued total is unread. A missing total is not zero."));
  const later = reading?.target_total || {};
  text(section, "p", later.amount
    ? `${tr("Later evaluation total")} ${later.amount} ${later.currency || ""}`.trim()
    : tr("The later total is unread. A missing total is not zero."));
  const named = (label, rows) => {
    const values = Array.isArray(rows) && rows.length ? rows.join(", ") : tr("None recorded");
    text(section, "p", `${tr(label)} ${values}`);
  };
  named("Compatible conditions", reading?.compatible);
  named("Differing conditions", reading?.differing);
  named("Missing conditions", reading?.missing);
  named("Conflicting conditions", reading?.conflicting);
  if (reading?.reevaluated) text(section, "p", tr("The later total was calculated. A typed total was not used."));
  const recorded = reading?.recorded_outcomes;
  if (recorded && recorded.listing === "unread") {
    text(section, "p", tr("Recorded outcomes are unread."));
  } else if (recorded && Array.isArray(recorded.outcomes)) {
    if (!recorded.outcomes.length) text(section, "p", tr("No outcome is recorded for this instance."));
    for (const row of recorded.outcomes) {
      text(section, "p", `${tr("Recorded outcome verdict")} ${row.verdict || "unknown"}`);
      text(section, "p", row.field_observation
        ? tr("This outcome is stored as a field observation.")
        : tr("This outcome is not a field measurement."));
      text(section, "p", tr("This outcome does not qualify the method."));
    }
  }
  text(section, "p", tr("This reading does not qualify the method."));
  text(section, "p", tr("The new project still requires its own authorization."));
  parent.append(section);
  return section;
}

export function renderPlanningComparison(parent, comparison) {
  const section = document.createElement("section");
  section.dataset.planningComparison = "1";
  text(section, "h5", tr("Planning comparison"));
  const lines = Array.isArray(comparison?.reading) ? comparison.reading : [];
  if (!lines.length) text(section, "p", tr("No combined cost difference. Incompatible or missing money was not coerced."));
  for (const line of lines) text(section, "p", line);
  text(section, "p", tr("This comparison does not approve either method."));
  text(section, "p", tr("Qualification policy is not defined. Reuse stays unqualified."));
  parent.append(section);
  return section;
}

export function mountPlanningCompare(parent, data, options = {}) {
  const pin = options.pin || {};
  const section = document.createElement("section");
  section.dataset.planningBasis = "1";
  text(section, "h5", tr("Current planning basis"));
  text(section, "p", `${tr("Project")} ${pin.prefix || ""}`);
  text(section, "p", `${tr("Run")} ${pin.run || options.context?.run_id || ""}`);
  text(section, "p", `${tr("Component")} ${pin.instance_id || ""}`);
  text(section, "p", tr("Planning and cost stay unread until you compare them."));
  const button = text(section, "button", tr("Compare planning and cost"));
  button.type = "button";
  button.dataset.planningCompare = "1";
  const pinButton = text(section, "button", tr("Pin the selected method's planning"));
  pinButton.type = "button";
  pinButton.dataset.planningPin = "1";
  const laterBid = document.createElement("input");
  laterBid.type = "text";
  laterBid.dataset.laterBid = "1";
  laterBid.maxLength = 63;
  laterBid.setAttribute("aria-label", tr("Later bid"));
  laterBid.placeholder = tr("Later bid");
  const reuseButton = text(section, "button", tr("Compare the issued method with a later evaluation"));
  reuseButton.type = "button";
  reuseButton.dataset.planningReuse = "1";
  section.append(laterBid);
  const output = document.createElement("div");
  section.append(output);
  parent.append(section);
  const entryId = data?.entry_id || pin.entry_id || "";
  const prefix = pin.prefix || options.context?.key_prefix || "";
  const transport = options.planningTransport || planningRequest;
  const read = options.planningRead || planningFetch;
  let pending = false;
  button.addEventListener("click", async () => {
    if (pending) return;
    pending = true;
    button.disabled = true;
    output.replaceChildren();
    try {
      const project = options.project;
      const bid = options.bid;
      if (!project || !bid) throw new Error(tr("Could not compare planning. Refresh the saved proposal."));
      const candidates = Array.isArray(data?.development?.candidates) ? data.development.candidates : [];
      const key = crypto.randomUUID();
      const ids = [];
      const recorded = [];
      for (const [index, row] of candidates.entries()) {
        if (!row?.candidate_id) continue;
        if (row.planning_scenario?.evaluation_id) {
          ids.push(row.planning_scenario.evaluation_id);
          if (row.planning_scenario.scenario_id) {
            recorded.push({
              candidate_id: row.candidate_id,
              scenario_id: row.planning_scenario.scenario_id,
              evaluation_id: row.planning_scenario.evaluation_id,
            });
          }
        } else if (row.planning_inputs) {
          const created = await transport("/v1/planning/scenarios", {
            ...row.planning_inputs, project, bid,
          }, `${key}-create-${index}`);
          const evaluated = await transport(
            `/v1/planning/scenarios/${created.scenario_id}/evaluations?project=${encodeURIComponent(project)}&bid=${encodeURIComponent(bid)}`,
            {}, `${key}-eval-${index}`,
          );
          ids.push(evaluated.evaluation_id);
          recorded.push({
            candidate_id: row.candidate_id,
            scenario_id: created.scenario_id,
            evaluation_id: evaluated.evaluation_id,
          });
        }
        if (ids.length === 2) break;
      }
      if (entryId && recorded.length) comparedByEntry.set(entryId, recorded);
      if (ids.length < 2) {
        text(output, "p", tr("No planning evaluation is recorded for two candidates. A missing rate is not zero. Record the quantity and rate, then compare."));
        output.append(pathwayButton("Open saved proposal in Decision Space", {
          id: "decision_space", prefix: pin.prefix || "", run: pin.run || "",
        }));
        return;
      }
      const comparison = await transport("/v1/planning/comparisons", {
        project, bid, evaluation_ids: ids,
      }, `${key}-compare`);
      renderPlanningComparison(output, comparison);
    } catch (error) {
      text(output, "p", String(error.message || error));
    } finally {
      pending = false;
      button.disabled = false;
    }
  });
  pinButton.addEventListener("click", async () => {
    if (pending) return;
    pending = true;
    pinButton.disabled = true;
    output.replaceChildren();
    try {
      const project = options.project;
      const bid = options.bid;
      if (!project || !bid || !entryId || !prefix) throw new Error(tr("Could not compare planning. Refresh the saved proposal."));
      const recorded = comparedByEntry.get(entryId) || [];
      if (recorded.length < 2) {
        text(output, "p", tr("Compare the two methods, select one, and validate it before pinning its planning."));
        return;
      }
      const decision = await planningFetch(
        `/v1/decision-space/entries/${encodeURIComponent(entryId)}?prefix=${encodeURIComponent(prefix)}`,
        { method: "GET" },
      );
      const state = String(decision.state || "");
      const selected = decision.payload?.prototyping_selection?.candidate_id || "";
      if (!["validated", "committed"].includes(state) || !selected) {
        text(output, "p", tr("Validate the selected connection in Decision Space, then pin its planning. This screen does not authorize it."));
        return;
      }
      const match = recorded.find((row) => row.candidate_id === selected);
      if (!match) {
        text(output, "p", tr("The selected connection has no compared evaluation. Compare planning, then pin that candidate."));
        return;
      }
      await planningRequest(`/v1/planning/scenarios/${encodeURIComponent(match.scenario_id)}/pins`, {
        project, bid, decision_id: entryId, evaluation_id: match.evaluation_id, candidate_id: selected,
      }, crypto.randomUUID());
      text(output, "p", tr("Planning pin saved. This pin does not approve the method."));
      text(output, "p", selected);
    } catch (error) {
      const message = String(error.message || error);
      if (message.startsWith("planning_identity_")) {
        text(output, "p", tr("This evaluation does not match the authorized method, run, and source revision. The previous pin was not replaced."));
        text(output, "p", tr("Compare planning for this bid, then pin that evaluation."));
      } else {
        text(output, "p", message);
      }
    } finally {
      pending = false;
      pinButton.disabled = false;
      button.disabled = false;
    }
  });
  reuseButton.addEventListener("click", async () => {
    if (pending) return;
    pending = true;
    reuseButton.disabled = true;
    output.replaceChildren();
    try {
      const project = options.project;
      const bid = options.bid;
      const instanceId = pin.instance_id || "";
      if (!project || !bid || !entryId || !instanceId || !prefix) {
        throw new Error(tr("No issued method is recorded for this component."));
      }
      const packs = await read(`/v1/deliverables?prefix=${encodeURIComponent(prefix)}`, { method: "GET" });
      const contents = (packs.deliverables || []).flatMap((row) => row.contents || []);
      const issued = contents.find((row) => String(row.spaces_key || "").endsWith(`${entryId}.method.json`) && row.sha256);
      if (!issued) throw new Error(tr("No issued method is recorded for this component."));
      const namedBid = laterBid.value.trim();
      const reading = await transport("/v1/planning/reuse-readings", {
        project,
        bid,
        precedent: { issued_key: issued.spaces_key, issued_sha256: issued.sha256 },
        target: namedBid ? { bid: namedBid } : {},
      }, crypto.randomUUID());
      renderReuseReading(output, reading);
    } catch (error) {
      const message = String(error.message || error);
      if (message === "later_evaluation_not_recorded") {
        text(output, "p", tr("No later evaluation is recorded for this component. A typed total is not an evaluation."));
      } else if (message === "later_evaluation_ambiguous") {
        text(output, "p", tr("More than one later evaluation is recorded for this component."));
      } else if (message === "target_bid_not_chronology") {
        text(output, "p", tr("The selected bid does not prove a later evaluation or engineering compatibility. Record a successor of this issued method, or compare on this bid."));
      } else if (message === "later_evaluation_unread") {
        text(output, "p", tr("The later-evaluation search stopped before every scenario was read. Narrow the bid and search again."));
      } else if (message.startsWith("planning_identity_")) {
        text(output, "p", tr("This evaluation does not match the authorized method, run, and source revision. The previous pin was not replaced."));
        text(output, "p", tr("Compare planning for this bid, then pin that evaluation."));
      } else {
        text(output, "p", message);
      }
    } finally {
      pending = false;
      reuseButton.disabled = false;
    }
  });
  return { button, pinButton, reuseButton };
}
