/** Explicit generation; every read and write stays pinned to the supplied case. */
import { resolveGatewayAuth } from "./gateway_settings.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { renderCitedBasis, renderWhyResult, whyResultMatchesPin } from "./why_result_evidence.js";
import { contextStillCurrent, sectionCarry, sectionCarryText } from "./scene_case_binding.js";
import { renderDevelopmentReading } from "./method_development_reading.js";
import { mountPlanningCompare } from "./methodology_scenario_face.js";
import { mountOutcomeNote } from "./recorded_outcome_face.js";

async function request(path, body, key) {
  const { gatewayUrl, authorization } = await resolveGatewayAuth();
  if (!gatewayUrl || !authorization) throw new Error(tr("Sign in to generate a method proposal."));
  const response = await fetchWithDeadline(`${gatewayUrl.replace(/\/$/, "")}${path}`, {
    method: body ? "POST" : "GET", headers: {
      Authorization: authorization, ...(body ? { "Content-Type": "application/json", "Idempotency-Key": key } : {}),
    }, ...(body ? { body: JSON.stringify(body) } : {}),
  }, body ? 150000 : 15000);
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : tr("Could not read the saved proposal. Refresh its status."));
  return data;
}

function text(parent, tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  parent.append(node);
  return node;
}

function download(parent, label, value, mime, filename) {
  const button = text(parent, "button", label);
  button.type = "button";
  button.addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([value], { type: mime }));
    const link = document.createElement("a");
    link.href = url; link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

export async function mountMethodGeneration(host, item, transport = request, options = {}) {
  const { project, bid } = (() => {
    const parts = item.context.key_prefix.split("/");
    return { project: parts.at(-2), bid: parts.at(-1) };
  })();
  const base = `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/method-generation`;
  const body = { run: item.context.run_id, case_id: item.case_id };
  if (options.supplyCandidateId) body.supply_candidate_id = options.supplyCandidateId;
  if (options.supplyEvaluationId) body.supply_evaluation_id = options.supplyEvaluationId;
  const query = `?${new URLSearchParams(body)}`;
  const controls = document.createElement("div"), output = document.createElement("div");
  controls.dataset.methodGeneration = "1";
  const livePin = () => ({
    prefix: item.context.key_prefix, run: item.context.run_id, account: options.account || "",
    revision: item.context.basis_revision || item.context.source_revision || "",
    case_id: item.case_id, instance_id: item.identity?.instance_id || "",
  });
  if (options.sceneBinding && !contextStillCurrent(options.sceneBinding, livePin())) {
    text(host, "p", tr("This scene context is stale. Refresh the pinned review before generating."));
    host.append(pathwayButton("Open Versions", { id: "versions", prefix: item.context.key_prefix, run: item.context.run_id }));
    return;
  }
  if (options.sceneBinding) {
    const carry = text(host, "p", sectionCarryText(sectionCarry(options.sceneBinding, item.section_basis)));
    carry.dataset.sectionCarry = "1";
  }
  host.append(controls, output);
  const generate = text(controls, "button", tr("Generate method and section"));
  const refresh = text(controls, "button", tr("Refresh saved proposal"));
  generate.type = refresh.type = "button";
  const decisionTarget = document.createElement("span");
  controls.append(decisionTarget);
  let pending = false, key = crypto.randomUUID(), status = "not_generated", unresolved = false;
  const current = () => !options.isCurrent || options.isCurrent();
  async function load(write) {
    if (options.sceneBinding && !contextStillCurrent(options.sceneBinding, livePin())) {
      output.replaceChildren();
      text(output, "p", tr("This scene context is stale. Refresh the pinned review before generating."));
      generate.disabled = true;
      return;
    }
    if (pending || !current()) return;
    pending = true; generate.disabled = refresh.disabled = true;
    unresolved = false;
    output.replaceChildren();
    text(output, "p", write ? tr("Generating a proposal against this snapshot…") : tr("Reading saved proposal…"));
    try {
      const data = await transport(base + (write ? "" : query), write ? body : null, key);
      if (!current()) return;
      if (!whyResultMatchesPin(data, { ...item.context, case_id: item.case_id, instance_id: item.identity?.instance_id }, { caseRecord: item })) {
        throw new Error(tr("The saved proposal belongs to another snapshot or case. Refresh the pinned review in Versions."));
      }
      // Detached case nodes may finish, but never repaint a replacement case.
      status = data.status;
      output.replaceChildren();
      text(output, "p", tr("Unapproved proposal — not for construction."));
      text(output, "p", `${data.status}${data.error ? `: ${data.error}` : ""}`);
      unresolved = data.status === "ready" && (data.development?.incomplete === true
        || (data.development?.successor?.revision_applied === true && data.development?.successor?.contradiction_resolved === false));
      if (["failed", "completion_unknown"].includes(data.status) || unresolved) key = crypto.randomUUID(); // explicit next click only
      decisionTarget.replaceChildren();
      if (data.entry_id) decisionTarget.append(pathwayButton("Open saved proposal in Decision Space", {
        id: "decision_space", prefix: item.context.key_prefix, run: item.context.run_id,
        entry_id: data.entry_id, case_id: item.case_id, instance_id: item.identity?.instance_id,
      }));
      const resultOptions = { ...options, caseRecord: data.basis_case || item, context: item.context,
        pin: {
          ...(options.pin || { ...item.context, case_id: item.case_id }),
          instance_id: item.identity?.instance_id || options.pin?.instance_id || "",
          entry_id: data.entry_id || "",
        },
      };
      // A case retrieval receipt belongs to the case view; generation has its own recorded provenance.
      delete resultOptions.receipt_id;
      delete resultOptions.mcpReceipt;
      renderMethodPackage(output, data, resultOptions);
      generate.textContent = unresolved ? tr("Correct the unresolved proposal") : tr("Generate method and section");
      generate.disabled = ["running", "accepted"].includes(data.status) || (data.status === "ready" && !unresolved);
      if (["running", "accepted"].includes(data.status)) text(output, "p", tr("The server retains this request. Refresh status; do not start another."));
    } catch (error) {
      if (!current()) return;
      output.replaceChildren();
      text(output, "p", String(error.message || error));
      text(output, "p", tr("Refresh the saved proposal before retrying; a lost response may have completed."));
      output.append(pathwayButton("Open Versions", { id: "versions", prefix: item.context.key_prefix, run: item.context.run_id }));
      generate.disabled = false;
    } finally {
      pending = false;
      refresh.disabled = !current();
      generate.disabled = !current() || ["running", "accepted"].includes(status) || (status === "ready" && !unresolved);
    }
  }
  generate.addEventListener("click", () => load(true));
  refresh.addEventListener("click", () => load(false));
  await load(false);
}

function renderAcceptanceCriterion(output, check) {
  const criterion = check?.criterion;
  if (!criterion || typeof criterion !== "object" || Array.isArray(criterion)) {
    text(output, "p", tr("Acceptance criterion not recorded."));
    return;
  }
  const section = text(output, "section", ""); section.dataset.acceptanceCriterion = "";
  text(section, "p", criterion.basis === "source" ? tr("Recorded acceptance criterion — review required.") :
    criterion.basis === "proposal" ? tr("Proposed acceptance criterion — human review required.") :
      tr("Acceptance criterion basis unknown — review required."));
  const facts = text(section, "dl", "");
  const fact = (label, value) => {
    text(facts, "dt", tr(label));
    text(facts, "dd", value == null || value === "" ? tr("Unknown") : String(value));
  };
  const operators = { eq: "=", lt: "<", le: "≤", ge: "≥", gt: ">", range: tr("Range") };
  fact("Parameter", criterion.parameter);
  fact("Operator", Object.hasOwn(operators, criterion.operator) ? operators[criterion.operator] : tr("Unknown"));
  if (criterion.operator === "range") {
    fact("Minimum", criterion.minimum); fact("Maximum", criterion.maximum);
  } else fact("Value", criterion.value);
  fact("Unit", criterion.unit); fact("Basis", criterion.basis);
  if (criterion.source_reference) fact("Source reference", criterion.source_reference);
  text(section, "p", tr("Criterion evidence is unverified; a threshold is not a compliance result."));
}

export function renderMethodPackage(output, data, options = {}) {
  text(output, "p", tr("Unapproved proposal — not for construction."));
  renderDevelopmentReading(output, data, options);
  const prefix = options.pin?.prefix || options.prefix || options.context?.key_prefix || "";
  const parts = String(prefix).split("/");
  const project = options.project || parts.at(-2) || "";
  const bid = options.bid || parts.at(-1) || "";
  const pin = {
    ...(options.pin || {}),
    prefix,
    entry_id: options.pin?.entry_id || data?.entry_id || "",
  };
  mountPlanningCompare(output, data, { ...options, project, bid });
  mountOutcomeNote(output, { ...options, project, bid, pin });
  renderWhyResult(output, data, {
    ...options,
    methodology: options.methodology || data.development_applicability,
  });
      if (data.method) {
        text(output, "h5", data.method.title);
        const fields = ["rationale", "prerequisites", "steps", "acceptance_checks", "unresolved"];
        for (const field of fields) {
          text(output, "strong", field.replaceAll("_", " "));
          const rows = Array.isArray(data.method[field]) ? data.method[field] : [data.method[field]];
          for (const row of rows.filter(Boolean)) {
            text(output, "p", typeof row === "string" ? row : `${row.text} [${row.basis}] ${(row.references || []).join(", ")}`);
            if (typeof row !== "string") renderCitedBasis(output,
              [...(row.references || []), ...(row.criterion?.source_reference ? [row.criterion.source_reference] : [])],
              options.caseRecord || data.basis_case, options);
            if (field === "acceptance_checks") renderAcceptanceCriterion(output, row);
          }
        }
        if (data.section_svg) {
          const image = document.createElement("img");
          image.alt = tr("Proposed construction section");
          image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(data.section_svg)}`;
          image.style.width = "100%"; image.style.maxWidth = "960px";
          output.append(image);
          download(output, tr("Download proposed section SVG"), data.section_svg, "image/svg+xml", `${data.entry_id}.svg`);
        } else text(output, "p", tr("No supported section was generated; review the missing interface data."));
        download(output, tr("Download method package JSON"), JSON.stringify(data, null, 2), "application/json", `${data.entry_id}.json`);
      }
}
