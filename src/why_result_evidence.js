/** Recorded evidence on existing surfaces. Reads never create engineering authority. */
import { tr } from "./i18n.js";
import "./review_readability.css";
import { pathwayButton } from "./pathway_button.js";
import { openRecordedEvidence, readMcpReceipt } from "./provenance_evidence_transport.js";
import { renderReviewBasis } from "./review_basis_summary.js";

const object = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const token = (value) => value == null ? "" : String(value).trim();
const rows = (value) => Array.isArray(value) ? value : [];

function text(host, tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  host.append(node);
  return node;
}

function readable(value) {
  if (value == null || value === "") return tr("Not recorded");
  if (Array.isArray(value)) return value.length ? value.map(readable).join("\n") : tr("Not recorded");
  if (typeof value === "object") return Object.entries(value).map(([key, item]) => `${key.replaceAll("_", " ")}: ${readable(item)}`).join("\n") || tr("Not recorded");
  return String(value);
}

function fact(host, label, value) {
  if (value == null || value === "") return;
  text(host, "dt", tr(label));
  const node = text(host, "dd", readable(value));
  node.style.whiteSpace = "pre-wrap";
  node.style.overflowWrap = "anywhere";
}

function section(host, label) {
  const node = text(host, "section", "");
  text(node, "h5", tr(label));
  return node;
}

function normalizedPin(value) {
  const v = object(value);
  return {
    prefix: token(v.key_prefix || v.prefix), run: token(v.run_id || v.run || v.compute_run_id),
    case_id: token(v.case_id), instance_id: token(v.instance_id), entry_id: token(v.entry_id), source_revision: token(v.source_revision),
  };
}

export function whyResultPin(record, options = {}) {
  const value = object(record), payload = object(value.payload);
  const item = object(value.basis_case || payload.basis_case || options.caseRecord || (value.identity ? value : null));
  const context = object(value.context || item.context);
  const pin = normalizedPin({
    ...context, key_prefix: context.key_prefix || value.key_prefix || payload.key_prefix,
    run_id: context.run_id || value.compute_run_id || value.run_id,
    case_id: value.case_id || item.case_id || payload.method_generation?.case_id,
    instance_id: item.identity?.instance_id || payload.instance_id || value.instance_id,
    entry_id: value.entry_id || item.entry_id,
  });
  return pin;
}

function mismatches(actual, expected) {
  return Object.keys(expected).some((key) => expected[key] && actual[key] && actual[key] !== expected[key]);
}

export function whyResultMatchesPin(record, context, options = {}) {
  return !mismatches(whyResultPin(record, options), normalizedPin(context));
}

/** A recorded object key is only a request target. The gateway must still authorize and verify it. */
export function scopedEvidenceKey(value, pin) {
  const key = token(value), prefix = token(pin?.prefix);
  if (!prefix || !key.startsWith(`${prefix}/`) || /[\\?#\u0000-\u001f]/.test(key) || key.split("/").some((part) => part === "." || part === ".." || !part)) return "";
  return key;
}

function evidenceAction(host, label, target, options) {
  if (!target.spaces_key || typeof options.onOpenEvidence !== "function") return false;
  const button = text(host, "button", tr(label));
  button.type = "button";
  button.dataset.evidenceAction = target.kind;
  const status = text(host, "p", ""), recovery = text(host, "div", "");
  status.hidden = true; status.setAttribute("role", "status");
  button.addEventListener("click", async () => {
    if (button.disabled || (options.isCurrent && !options.isCurrent())) return;
    button.disabled = true;
    status.hidden = false; status.textContent = tr("Reading recorded evidence…"); recovery.replaceChildren();
    try {
      await options.onOpenEvidence(target);
      if (!options.isCurrent || options.isCurrent()) status.hidden = true;
    } catch (error) {
      if (!options.isCurrent || options.isCurrent()) {
        const source = target.kind === "source";
        status.textContent = `${source ? tr("Could not read this evidence. Retry or open Files to inspect its recorded key.") : tr("Could not read this evidence. Retry or open Outputs to inspect its recorded key.")} ${token(error?.message || error)}`;
        recovery.append(pathwayButton(source ? "Open Files" : "Open Outputs", { id: source ? "files" : "outputs", prefix: target.pin.prefix, run: target.pin.run, key: target.spaces_key }));
      }
    } finally { button.disabled = Boolean(options.isCurrent && !options.isCurrent()); }
  });
  return true;
}

function sourceEvidence(host, refs, pin, options, active) {
  const source = section(host, "Source citations");
  if (!refs.length) {
    text(source, "p", tr("No source citations recorded."));
    if (active) source.append(pathwayButton("Open Files", { id: "files", prefix: pin.prefix, run: pin.run }));
  }
  for (const reference of refs) {
    const row = object(reference), article = text(source, "article", "");
    const facts = text(article, "dl", "");
    for (const [label, value] of [
      ["Recorded source", row.spaces_key || row.upload_key || row.key || row.rel_path || row.source || row.workbook || row.doc_id],
      ["Source revision", row.revision || row.source_revision], ["Page", row.page ?? row.page_number],
      ["Row", row.row ?? row.row_index ?? row.row_key], ["Sheet", row.sheet || row.worksheet],
      ["Evidence role", row.evidence_kind || row.role], ["Citation", row.citation || row.basis || row.reference],
      ["Recorded hash", row.sha256 || row.checksum], ["Extractor", row.extractor], ["Extractor version", row.extractor_version],
      ["Evidence ID", row.evidence_id], ["Participant", row.participant_id], ["Property", row.property], ["Unit", row.unit],
    ]) fact(facts, label, value);
    if (!facts.childNodes.length) text(article, "p", readable(reference));
    const fullRecord = text(article, "details", "");
    text(fullRecord, "summary", tr("Source record details"));
    const sourceRecord = text(fullRecord, "p", readable(reference)); sourceRecord.style.whiteSpace = "pre-wrap";
    if (!active) continue;
    const key = scopedEvidenceKey(row.spaces_key || row.upload_key || row.key, pin);
    const action = evidenceAction(article, "Read cited source bytes", {
      kind: "source", spaces_key: key, sha256: token(row.sha256 || row.checksum), pin: { ...pin }, reference: row,
    }, options);
    if (!action && row.doc_id) article.append(pathwayButton("Open drawing in Document Control →", {
      id: "docs", prefix: pin.prefix, run: pin.run, docId: token(row.doc_id), revision: token(row.revision),
      page: row.page ?? row.page_number,
    }));
    else if (!action && row.workbook) article.append(pathwayButton("Open workbook in Files →", {
      id: "files", prefix: pin.prefix, run: pin.run, filename: token(row.workbook).split(/[\\/]/).at(-1),
    }));
    else if (!action) {
      text(article, "p", tr("This citation has no supported file read in this view. Open Files to inspect the recorded source."));
      article.append(pathwayButton("Open Files", { id: "files", prefix: pin.prefix, run: pin.run }));
    }
  }
}

/** Resolve a citation inside the saved case; a pointer is never treated as a URL. */
export function renderCitedBasis(host, references, caseRecord, options = {}) {
  const unique = [...new Set(rows(references).map(token).filter(Boolean))];
  if (!unique.length) return null;
  const item = object(caseRecord), pin = whyResultPin(item);
  const detail = text(host, "details", "");
  detail.dataset.citedBasis = "";
  text(detail, "summary", tr("Inspect cited basis"));
  for (const pointer of unique) {
    let found = item;
    const parts = pointer.startsWith("/") ? pointer.slice(1).split("/").map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~")) : [];
    const allowed = ["source_refs", "authorized_basis", "source_basis", "section_basis", "supply_candidate", "supplier_evaluation"];
    if (!allowed.includes(parts[0])) found = undefined;
    for (const key of parts) {
      if (["__proto__", "prototype", "constructor"].includes(key) || !found || typeof found !== "object" || !Object.hasOwn(found, key)) { found = undefined; break; }
      found = found[key];
    }
    const facts = text(detail, "dl", "");
    fact(facts, "Recorded citation", pointer);
    fact(facts, "Pinned value", found == null ? tr("Citation is not on this saved case. Inspect the snapshot in Versions.") : found);
    if (found == null) detail.append(pathwayButton("Open Versions", { id: "versions", prefix: pin.prefix, run: pin.run }));
  }
  return detail;
}

/** Visible historical references, never a claim that bytes were returned or fabrication happened. */
export function renderIssuedEvidence(host, packs, options = {}) {
  options = { ...options, onOpenEvidence: options.onOpenEvidence || ((target) => openRecordedEvidence(target, { isCurrent: options.isCurrent })) };
  const pin = options.pin || normalizedPin(options.context);
  const list = rows(packs);
  if (!list.length) return null;
  const issued = section(host, "Issued evidence");
  issued.dataset.issuedEvidence = "";
  text(issued, "p", tr("Recorded issued references do not prove returned bytes or shop execution."));
  for (const pack of list) {
    const row = object(pack), article = text(issued, "article", "");
    const facts = text(article, "dl", "");
    fact(facts, "Manifest key", row.manifest_key);
    fact(facts, "Issued revision", row.revision);
    fact(facts, "Manifest hash", row.manifest_sha256);
    fact(facts, "Recorded pack hash", row.sha256);
    fact(facts, "Review reason", row.reason || row.review_reason);
    const manifestKey = scopedEvidenceKey(row.manifest_key, pin);
    if (options.active !== false) {
      evidenceAction(article, "Read issued manifest", { kind: "issued", spaces_key: manifestKey,
        sha256: token(row.manifest_sha256), pin: { ...pin }, reference: row }, options);
    }
    for (const item of rows(row.items || row.artifacts)) {
      const itemFacts = text(article, "dl", "");
      fact(itemFacts, "Issued object key", item.spaces_key || item.key);
      fact(itemFacts, "Historical hash", item.sha256);
      fact(itemFacts, "Evidence role", item.role);
      if (options.active !== false) evidenceAction(article, "Read issued bytes", {
        kind: "issued", spaces_key: scopedEvidenceKey(item.spaces_key || item.key, pin), sha256: token(item.sha256),
        pin: { ...pin }, reference: item,
      }, options);
    }
  }
  if (options.active !== false) issued.append(pathwayButton("Open Deliverables →", { id: "withdraw", prefix: pin.prefix, run: pin.run }));
  return issued;
}

function receiptPin(receipt) {
  return normalizedPin({ ...receipt, ...object(receipt.arguments), ...object(receipt.context), ...object(receipt.pin),
    key_prefix: receipt.key_prefix || receipt.prefix || receipt.context?.key_prefix || receipt.pin?.prefix || receipt.arguments?.prefix });
}

function renderReceipt(host, receipt) {
  const facts = text(host, "dl", "");
  for (const [label, key] of [
    ["MCP server", "server"], ["Server version", "server_version"], ["MCP tool", "tool"], ["Tool version", "tool_version"],
    ["Receipt ID", "receipt_id"], ["Invocation ID", "invocation_id"], ["Schema version", "schema_version"],
    ["Retrieved at", "retrieved_at"], ["Observed at", "observed_at"], ["Invoked at", "invoked_at"],
    ["Input hash", "input_sha256"], ["Result hash", "result_sha256"], ["Invocation actor", "actor"],
    ["RPC method", "method"], ["RPC ID", "rpc_id"],
  ]) fact(facts, label, receipt[key]);
  fact(facts, "Receipt status", receipt.status || receipt.outcome);
  fact(facts, "Invocation scope", receiptPin(receipt));
  if (receiptPin(receipt).instance_id && !receiptPin(receipt).case_id) {
    text(host, "p", tr("This invocation selected the exact instance; no case-specific selection is recorded."));
  }
}

/**
 * `onOpenEvidence({kind, spaces_key, sha256, pin, reference})` and
 * `onReadReceipt({receipt_id, pin})` are authenticated read callbacks.
 * Hosts own the gateway transport; this view never follows record-supplied URLs.
 */
export function renderWhyResult(host, record, options = {}) {
  options = { ...options,
    onOpenEvidence: options.onOpenEvidence || ((target) => openRecordedEvidence(target, { isCurrent: options.isCurrent })),
    onReadReceipt: options.onReadReceipt || ((target) => readMcpReceipt(target, { isCurrent: options.isCurrent })),
  };
  const value = object(record), payload = object(value.payload);
  const item = object(value.basis_case || payload.basis_case || options.caseRecord || (value.identity ? value : null));
  const pin = whyResultPin(value, options), expected = normalizedPin(options.pin || options.context);
  const sourceRefs = rows(item.source_refs).length ? rows(item.source_refs) : rows(payload.source_refs).length ? rows(payload.source_refs) :
    rows(value.source_refs).length ? rows(value.source_refs) : rows(item.authorized_basis?.evidence || item.source_basis?.evidence);
  const mismatch = mismatches(pin, expected);
  const active = Boolean(pin.prefix && pin.run && !mismatch &&
    !/[\\?#\u0000-\u001f]/.test(pin.prefix) && !pin.prefix.split("/").some((part) => !part || part === "." || part === "..") && !/[/\\?#]/.test(pin.run));
  const root = text(host, "details", "");
  const externalCurrent = options.isCurrent;
  options = { ...options, isCurrent: () => host.contains(root) && (!externalCurrent || externalCurrent()) };
  const reviewBasis = renderReviewBasis(host, root, { item, payload, pin, value, sourceRefs, readable, isCurrent: options.isCurrent, mismatch });
  root.dataset.whyResult = "";
  root.style.overflowWrap = "anywhere";
  text(root, "summary", tr("Why this result?"));
  const context = section(root, "Pinned evidence context"), facts = text(context, "dl", "");
  for (const [label, key] of [["Project and bid", "prefix"], ["Snapshot run", "run"], ["Source revision", "source_revision"],
    ["Exact instance", "instance_id"], ["Case ID", "case_id"]]) fact(facts, label, pin[key] || tr("Not recorded"));
  fact(facts, "Basis revision", item.context?.basis_revision || value.context?.basis_revision);
  fact(facts, "Snapshot manifest", item.context?.manifest_key || value.context?.manifest_key);
  fact(facts, "Older basis", item.context?.older_basis ?? value.context?.older_basis);
  if (mismatch) {
    text(context, "p", tr("Evidence belongs to another snapshot. Open Versions and inspect the recorded run before using it."));
    context.append(pathwayButton("Open Versions", { id: "versions", prefix: pin.prefix, run: pin.run }));
  }
  sourceEvidence(root, sourceRefs, pin, options, active);
  const basis = section(root, "Recorded basis"), basisFacts = text(basis, "dl", "");
  fact(basisFacts, "Component identity", item.identity);
  fact(basisFacts, "Record reference", item.record_reference);
  fact(basisFacts, "Basis role", item.basis_role);
  fact(basisFacts, "Extracted source basis", item.source_basis || payload.extracted_basis);
  fact(basisFacts, "Authorized basis", item.authorized_basis || payload.authorized_basis);
  fact(basisFacts, "Evidence and method roles", item.separations);
  fact(basisFacts, "Missing basis", item.missing_basis);
  fact(basisFacts, "Interface questions for section development", item.section_basis);
  text(basis, "p", tr("Source claims, extracted readings and proposals do not grant engineering approval."));
  const transport = section(root, "Read and generation provenance"), receiptHost = text(transport, "div", "");
  let receipt = object(options.mcpReceipt || value.mcp_receipt || value.provenance || payload.mcp_receipt);
  const foreignReceipt = receiptPin(receipt).prefix && mismatches(receiptPin(receipt), pin);
  const paintReceipt = () => {
    receiptHost.replaceChildren();
    if (foreignReceipt) {
      text(receiptHost, "p", tr("Receipt does not match the pinned evidence context."));
      receiptHost.append(pathwayButton("Open Versions", { id: "versions", prefix: pin.prefix, run: pin.run }));
    }
    else if (!receipt.invocation_id && !receipt.receipt_id) {
      text(receiptHost, "p", tr("No MCP invocation is recorded for this result."));
      const metadata = Object.fromEntries(["server", "tool", "schema_version", "retrieved_at", "result_sha256"].filter((key) => receipt[key] != null).map((key) => [key, receipt[key]]));
      if (Object.keys(metadata).length) fact(text(receiptHost, "dl", ""), "Recorded read metadata", metadata);
    }
    else renderReceipt(receiptHost, receipt);
  };
  paintReceipt();
  const receiptId = token(receipt.invocation_id || receipt.receipt_id || options.receipt_id || value.mcp_receipt_id);
  if (!receipt.invocation_id && !receipt.receipt_id && receiptId) {
    receiptHost.replaceChildren();
    text(receiptHost, "p", tr("MCP receipt reference recorded. Read it to inspect the invocation."));
    fact(text(receiptHost, "dl", ""), "Receipt ID", receiptId);
  }
  if (active && !foreignReceipt && receiptId && typeof options.onReadReceipt === "function") {
    const button = text(transport, "button", tr("Read MCP receipt")); button.type = "button";
    button.dataset.evidenceAction = "receipt";
    const status = text(transport, "p", ""), recovery = text(transport, "div", "");
    status.hidden = true; status.setAttribute("role", "status");
    button.addEventListener("click", async () => {
      if (button.disabled || (options.isCurrent && !options.isCurrent())) return;
      button.disabled = true;
      status.hidden = false; status.textContent = tr("Reading recorded evidence…"); recovery.replaceChildren();
      try {
        const read = await options.onReadReceipt({ receipt_id: receiptId, pin: { ...pin } });
        if (options.isCurrent && !options.isCurrent()) return;
        const returned = object(read?.receipt || read), returnedPin = receiptPin(returned);
        if (token(returned.invocation_id || returned.receipt_id) !== receiptId || !returnedPin.prefix ||
          returnedPin.prefix !== pin.prefix || mismatches(returnedPin, pin)) throw new Error(tr("Receipt does not match the pinned evidence context."));
        receipt = returned; paintReceipt(); status.hidden = true;
      } catch (error) {
        if (!options.isCurrent || options.isCurrent()) {
          status.textContent = `${tr("Could not read this MCP receipt. Retry the read or open Versions to check the snapshot.")} ${token(error?.message || error)}`;
          recovery.append(pathwayButton("Open Versions", { id: "versions", prefix: pin.prefix, run: pin.run }));
        }
      } finally { button.disabled = Boolean(options.isCurrent && !options.isCurrent()); }
    });
  }
  const generation = object(payload.method_generation || value), generatedFacts = text(transport, "dl", "");
  fact(generatedFacts, "Generation fingerprint", generation.fingerprint);
  fact(generatedFacts, "Generation started", generation.started_at);
  fact(generatedFacts, "Generation finished", generation.finished_at);
  const invocation = object(generation.invocation);
  fact(generatedFacts, "Recorded model", invocation.model || generation.model);
  fact(generatedFacts, "Invocation ID", invocation.invocation_id);
  fact(generatedFacts, "Prompt version", invocation.prompt_version);
  fact(generatedFacts, "Tool versions", invocation.tool_versions);
  fact(generatedFacts, "Generation schema version", invocation.schema_version || generation.version);
  for (const call of rows(generation.provider?.calls)) {
    fact(generatedFacts, "Recorded model", call.model); fact(generatedFacts, "Prompt version", call.prompt_version);
    fact(generatedFacts, "Recorded usage", call.usage);
  }
  fact(generatedFacts, "Extractor", value.extractor || item.source_basis?.extractor);
  fact(generatedFacts, "Extractor version", value.extractor_version || item.source_basis?.extractor_version);
  const decision = section(root, "Human decision and applicability"), decisionFacts = text(decision, "dl", "");
  fact(decisionFacts, "Decision ID", value.entry_id || item.entry_id);
  const decisionId = value.entry_id || item.entry_id;
  if (active && decisionId) {
    const action = pathwayButton("Open Decision Space", { id: "decision_space", prefix: pin.prefix, run: pin.run, entry_id: decisionId });
    action.addEventListener("click", (event) => {
      if (options.isCurrent && !options.isCurrent()) event.stopImmediatePropagation();
    }, { capture: true });
    decision.append(action);
  }
  fact(decisionFacts, "Recorded decision state", value.decision_state || value.state);
  fact(decisionFacts, "Recorded human decision", payload.authorized_basis?.actor || value.approved_by);
  fact(decisionFacts, "Authorization pinned at", payload.authorized_basis?.pinned_at || item.authorized_basis?.pinned_at);
  fact(decisionFacts, "Acceptance applicability", item.acceptance);
  const assessment = text(decision, "div", ""), issuedHost = text(root, "div", "");
  const update = ({ methodology = options.methodology, context: readingContext } = {}) => {
    const reading = object(methodology);
    if (!options.isCurrent() || mismatch || mismatches(normalizedPin(reading), pin) ||
      mismatches(normalizedPin(readingContext), pin)) return false;
    assessment.replaceChildren(); issuedHost.replaceChildren();
    reviewBasis.update(reading);
    const readingFacts = text(assessment, "dl", "");
    fact(readingFacts, "Current applicability", reading.applicability);
    fact(readingFacts, "Authorized applicability", reading.authorized_applicability);
    fact(readingFacts, "Review required", reading.review_required);
    fact(readingFacts, "Review reason", reading.review_reason);
    renderIssuedEvidence(issuedHost, [...rows(reading.issued_packs), ...rows(reading.issued_unaffected), ...rows(value.issued_packs)], { ...options, pin, active });
    return true;
  };
  update();
  text(decision, "p", tr("This view records evidence and decisions. It does not approve, return, or qualify reusable precedent."));
  return { root, pin, update, reviewBasis: reviewBasis.root };
}
