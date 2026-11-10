/** Explicit candidate persistence and assessments. Server readings own all fit results. */
import { paintPartsBankProvenance } from "./parts_bank_provenance.js";
import { tr } from "./i18n.js";
import { pathwayButton, connectPathwayButton } from "./pathway_button.js";
import { libraryText as text, libraryButton as button, paintLibraryProduct } from "./engineering_library_detail.js";
import { supplyCandidateForCase } from "./engineering_library_model.js";

function readable(value) {
  if (value == null || value === "") return tr("Not recorded");
  if (Array.isArray(value)) return value.length ? value.map(readable).join("; ") : tr("Not recorded");
  if (typeof value === "object") return Object.entries(value).map(([key, item]) => `${key.replaceAll("_", " ")}: ${readable(item)}`).join("; ");
  return String(value);
}

export function paintSupplyAssessment(host, entry) {
  const saved = entry.payload.supply_candidate;
  const evaluation = saved.evaluation || {};
  if (evaluation.evaluation_id) text(host, "p", `${tr("Saved assessment")}: ${evaluation.evaluation_id}`);
  const banked = saved.validation_conditions || entry.validation_conditions;
  if (banked) {
    const stamp = text(host, "div", "");
    paintPartsBankProvenance(stamp, { validation_conditions: banked });
  }
  text(host, "h5", tr("Declared claims against pinned requirements"));
  text(host, "p", tr("Matches compare supplier declarations with recorded requirements. They do not verify the product or approve its use."));
  const rows = Array.isArray(evaluation.requirements) ? evaluation.requirements : [];
  const statuses = { match: tr("Match"), conflict: tr("Conflict"), unknown: tr("Unknown") };
  for (const row of rows) {
    const check = text(host, "section", ""); check.dataset.requirementStatus = row.status in statuses ? row.status : "unknown";
    text(check, "strong", `${readable(row.property)} · ${statuses[check.dataset.requirementStatus]}`);
    text(check, "p", `${tr("Required")}: ${readable(row.required)}`);
    text(check, "p", `${tr("Supplier declared")}: ${readable(row.declared)}`);
    if (row.reason) text(check, "p", readable(row.reason));
  }
  if (!rows.length) text(host, "p", tr("No typed requirement comparison is recorded. Review the project requirements in Decision Space."));
  text(host, "h5", tr("BOQ and commercial checks"));
  text(host, "p", readable(evaluation.boq?.status || "incomplete"));
  for (const line of evaluation.boq?.lines || []) text(host, "p", readable(line));
  text(host, "h5", tr("Applicability and missing checks"));
  text(host, "p", readable(saved.applicability));
  for (const gap of evaluation.gaps || []) text(host, "p", readable(gap));
  text(host, "p", tr("Resolve unknown supplier properties in Vendors; resolve conflicts and missing project checks in Decision Space. Review quantities and commercial basis in BOQ."));
  host.append(pathwayButton("Open Vendors", { id: "vendor_catalog" }),
    pathwayButton("Open Decision Space", { id: "decision_space", prefix: saved.context.key_prefix, entry_id: entry.entry_id }),
    pathwayButton("Open BOQ", { id: "data" }));
}

export function mountLibrarySupply(host, { client, item, supplier, context, getPrefix, isCurrent }) {
  const root = text(host, "section", ""); root.dataset.librarySupply = "";
  text(root, "h4", tr("Supplier candidates for this exact case"));
  text(root, "p", tr("Saving records an option for this snapshot. Assessment and method proposals remain unapproved; supplier selection requires an existing human decision."));
  const controls = text(root, "div", ""); controls.className = "elib-toolbar";
  const status = text(root, "p", ""); status.setAttribute("role", "status");
  const recovery = text(root, "div", "");
  const choices = text(root, "section", "");
  const reading = text(root, "section", "");
  let alive = true, pending = false, saved = null, saveComplete = false;
  let saveKey = crypto.randomUUID(), assessmentKey = crypto.randomUUID(), reconcileKey = crypto.randomUUID();
  let assessButton = null, developButton = null, reconcileButton = null, reconciliation = null;
  const current = () => alive && isCurrent();
  const saveable = Boolean(supplier?.vendor_id && supplier?.sku && Number.isInteger(supplier?.revision));
  const save = button(controls, "Save supplier candidate", () => act(saveCandidate));
  const list = button(controls, "Load saved candidates", () => act(loadCandidates));
  if (!saveable) {
    text(root, "p", tr("Choose a product with a recorded catalog revision above before saving a candidate."));
    root.append(pathwayButton("Open Vendors", { id: "vendor_catalog" }));
  }
  function sync() {
    save.disabled = pending || !saveable || saveComplete;
    list.disabled = pending;
    for (const choice of choices.querySelectorAll("[data-supply-candidate]")) choice.disabled = pending;
    if (assessButton) assessButton.disabled = pending;
    if (reconcileButton) reconcileButton.disabled = pending;
    if (developButton) developButton.disabled = pending || !saved?.payload?.supply_candidate?.evaluation?.evaluation_id;
  }
  function validate(entry, expectedSupplier = null, expectedId = "") {
    if (!supplyCandidateForCase(entry, item, context) || (expectedId && entry.entry_id !== expectedId)) {
      throw new Error(tr("The saved candidate does not belong to this exact project case. Reload the pinned cases in Versions."));
    }
    const identity = entry.payload.supply_candidate.supplier;
    if (expectedSupplier && (identity.vendor_id !== expectedSupplier.vendor_id || identity.sku !== expectedSupplier.sku ||
      identity.catalog_revision !== expectedSupplier.revision)) {
      throw new Error(tr("The saved supplier identity differs from the selected catalog product. Refresh the vendor record."));
    }
    return entry;
  }
  async function act(action) {
    if (pending || !current()) return;
    pending = true; recovery.replaceChildren(); sync();
    try {
      await action();
    } catch (error) {
      if (current()) {
        status.textContent = `${error.status === 404 ? tr("Supplier candidates are unavailable or this record is missing. Open Versions or Vendors to check the basis.") :
          error.status === 401 || error.status === 403 ? tr("Sign in with an authorized project role to save or assess supplier candidates.") :
          tr("The candidate action could not be confirmed. Retry the same action or load saved candidates before starting another.")} ${error.message || error}`;
        button(recovery, "Retry candidate action", () => act(action));
        recovery.append(pathwayButton("Open Versions", { id: "versions" }), pathwayButton("Open Vendors", { id: "vendor_catalog" }));
        if (error.status === 401 || error.status === 403 || /sign in|configured/i.test(String(error.message || error))) recovery.append(connectPathwayButton());
      }
    } finally { pending = false; if (current()) sync(); }
  }
  function paintSaved() {
    reading.replaceChildren();
    const value = saved.payload.supply_candidate, identity = value.supplier;
    text(reading, "h5", `${identity.vendor_id} · ${identity.sku} · ${identity.catalog_revision}`);
    text(reading, "p", `${saved.entry_id} · ${context.run}`);
    text(reading, "p", `${tr("Saved product fingerprint")}: ${identity.product_sha256}`);
    if (value.product) {
      const declaration = text(reading, "details", "");
      text(declaration, "summary", tr("Saved supplier product"));
      const product = text(declaration, "section", "");
      paintLibraryProduct(product, { vendor_id: identity.vendor_id, catalog_revision: identity.catalog_revision }, value.product);
    }
    paintSupplyAssessment(reading, saved);
    assessButton = button(reading, "Assess saved candidate", () => act(assessCandidate));
    reconcileButton = button(reading, "Check changed supplier basis", () => act(reconcileCandidate));
    reconciliation = text(reading, "section", ""); reconciliation.dataset.libraryReconciliation = "";
    const development = text(reading, "section", "");
    const entryId = saved.entry_id, evaluationId = value.evaluation?.evaluation_id || "";
    const sameAssessment = () => current() && saved?.entry_id === entryId &&
      saved?.payload?.supply_candidate?.evaluation?.evaluation_id === evaluationId;
    if (!evaluationId) text(reading, "p", tr("Assess this saved candidate before developing a method. The proposal uses the assessment shown here."));
    developButton = button(reading, "Develop method for saved candidate", () => act(async () => {
      if (!evaluationId || !sameAssessment()) return;
      const { mountMethodGeneration } = await import("./method_generation_face.js");
      if (!sameAssessment()) return;
      developButton.remove(); developButton = null;
      await mountMethodGeneration(development, item, undefined, {
        supplyCandidateId: entryId, supplyEvaluationId: evaluationId, isCurrent: sameAssessment,
      });
    }));
    sync();
  }
  async function saveCandidate() {
    status.textContent = tr("Saving the supplier option for this pinned case…");
    const result = await client.saveCandidate(context, item, supplier, getPrefix, saveKey);
    if (!current()) return;
    saved = validate(result, supplier); saveComplete = true; saveKey = crypto.randomUUID();
    paintSaved(); status.textContent = tr("Supplier candidate saved. Assess it explicitly; saving does not select or approve supply.");
  }
  async function assessCandidate() {
    const entryId = saved.entry_id;
    status.textContent = tr("Assessing declared claims against this pinned case…");
    const result = await client.assessCandidate(context, item, entryId, getPrefix, assessmentKey);
    if (!current() || saved.entry_id !== entryId) return;
    saved = validate(result, null, entryId); assessmentKey = crypto.randomUUID();
    paintSaved(); status.textContent = tr("Assessment saved. Review conflicts, unknowns and incomplete commercial checks before a human decision.");
  }
  async function reconcileCandidate() {
    const entryId = saved.entry_id;
    status.textContent = tr("Checking changed supplier basis and affected methods…");
    const result = await client.reconcileCandidate(context, item, entryId, getPrefix, reconcileKey);
    if (!current() || saved.entry_id !== entryId) return;
    const currency = result?.currentness, pin = currency?.current_context;
    if (currency?.candidate_id !== entryId || pin?.key_prefix !== context.prefix || pin?.run_id !== context.run ||
      pin?.case_id !== item.case_id || pin?.instance_id !== item.identity.instance_id ||
      !["updated", "skipped", "results", "gaps"].every(key => Array.isArray(result[key]))) {
      throw new Error(tr("The supplier basis check could not be matched to this exact case. Reload its saved records before retrying."));
    }
    reconciliation.replaceChildren();
    const statuses = { current: tr("Supplier basis current"), review_required: tr("Supplier basis needs review"), unknown: tr("Supplier basis unknown") };
    text(reconciliation, "h5", Object.hasOwn(statuses, currency.status) ? statuses[currency.status] : statuses.unknown);
    text(reconciliation, "p", tr("This check updates applicability only. It does not change accepted methods or approve supply."));
    for (const reason of currency.reasons || []) text(reconciliation, "p", readable(reason));
    text(reconciliation, "p", `${tr("Updated methods")}: ${readable(result.updated)}`);
    text(reconciliation, "p", `${tr("Skipped methods")}: ${readable(result.skipped)}`);
    for (const row of result.results) text(reconciliation, "p", readable(row));
    for (const gap of result.gaps) text(reconciliation, "p", readable(gap));
    for (const ident of new Set([...result.updated, ...result.skipped])) {
      reconciliation.append(pathwayButton(`${tr("Open affected method")}: ${ident}`, { id: "decision_space", prefix: context.prefix, entry_id: ident }));
    }
    if (result.has_more) text(reconciliation, "p", tr("The check was bounded; some affected methods were not inspected. Open Decision Space to review the remaining records."));
    if (!result.updated.length && !result.skipped.length) text(reconciliation, "p", tr("No affected saved methods were returned."));
    reconciliation.append(pathwayButton("Open Decision Space", { id: "decision_space", prefix: context.prefix, entry_id: entryId }),
      pathwayButton("Open Vendors", { id: "vendor_catalog" }), pathwayButton("Open Versions", { id: "versions" }));
    reconcileKey = crypto.randomUUID();
    status.textContent = tr("Supplier basis check saved. Review the affected records and any unread gaps.");
  }
  async function readCandidate(entryId) {
    status.textContent = tr("Reading the saved supplier candidate…");
    const result = await client.candidate(context, entryId, getPrefix);
    if (!current()) return;
    saved = validate(result, null, entryId); paintSaved();
    status.textContent = tr("Saved candidate loaded. Its recorded assessment is not engineering approval.");
  }
  async function loadCandidates() {
    status.textContent = tr("Reading saved candidates for this pinned case…");
    const result = await client.candidates(context, item.case_id, getPrefix);
    if (!current()) return;
    choices.replaceChildren();
    const entries = Array.isArray(result.candidates) ? result.candidates : [];
    const valid = entries.filter(entry => supplyCandidateForCase(entry, item, context));
    for (const entry of valid) {
      const identity = entry.payload.supply_candidate.supplier;
      const choice = button(choices, `${identity.vendor_id} · ${identity.sku} · ${entry.entry_id}`, () => act(() => readCandidate(entry.entry_id)));
      choice.dataset.supplyCandidate = entry.entry_id;
    }
    for (const gap of result.gaps || []) text(choices, "p", readable(gap));
    if (valid.length !== entries.length) {
      text(choices, "p", tr("Some saved records do not belong to this exact case and were not shown. Check the snapshot in Versions."));
      choices.append(pathwayButton("Open Versions", { id: "versions" }));
    }
    if (result.has_more) {
      text(choices, "p", tr("The server returned a bounded candidate list. Open Decision Space to inspect other saved records."));
      choices.append(pathwayButton("Open Decision Space", { id: "decision_space", prefix: context.prefix, entry_id: item.entry_id }));
    }
    if (!valid.length) text(choices, "p", tr("No saved supplier candidates were returned for this case. Choose a catalog product and save an option explicitly."));
    status.textContent = tr("Saved candidate list loaded. Choose a record to inspect its current assessment.");
  }
  sync();
  return { dispose() { alive = false; root.remove(); } };
}
