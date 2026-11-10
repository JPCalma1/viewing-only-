import { readFffFace } from "./fff_face_read.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

const _DECIDED = new Set(["validated", "committed"]);

export function fffEntryCounts(entries) {
  const counts = { form: 0, formless: 0, fix: 0, unread: 0, validated: 0, total: 0 };
  for (const entry of Array.isArray(entries) ? entries : []) {
    counts.total += 1;
    const modality = readFffFace(entry).f;
    if (modality === "form") counts.form += 1;
    else if (modality === "formless") counts.formless += 1;
    else if (modality === "fix") counts.fix += 1;
    else counts.unread += 1;
    if (_DECIDED.has(String((entry && entry.state) || "").toLowerCase())) counts.validated += 1;
  }
  return counts;
}

export function openEntryIds(entries) {
  return (Array.isArray(entries) ? entries : [])
    .filter((entry) => ["open", "proposed"].includes(String(entry?.state || "").trim().toLowerCase()))
    .map((entry) => String(entry?.entry_id || "").trim())
    .filter(Boolean);
}

export function workflowStripModel(entries) {
  const { total, validated } = fffEntryCounts(entries);
  const open = openEntryIds(entries).length;
  return {
    total,
    validated,
    open,
    // Release Gate Go = every row decided AND at least one validated (the
    // same verdict deliverable_scope_gate.decision_release_verdict gives).
    go: open === 0 && validated >= 1,
    steps: [
      { step: 1, state: open === 0 ? "done" : "active" },
      { step: 2, state: open === 0 ? "active" : "waiting" },
      { step: 3, state: open === 0 ? "active" : "waiting" },
    ],
  };
}

export function paintWorkflowStrip(doc, entries) {
  const ownerDoc = doc || document;
  const model = workflowStripModel(entries);
  if (!model.total) return null;

  const el = ownerDoc.createElement("div");
  el.className = "ds-workflow-line";
  el.setAttribute("data-ds-workflow", "");

  const makeStep = (step, text) => {
    const item = ownerDoc.createElement("div");
    item.className = "ds-workflow-step";
    item.setAttribute("data-ds-step", String(step.step));
    item.setAttribute("data-ds-step-state", step.state);
    item.textContent = text;
    return item;
  };

  const explanation = tr(
    "Check each row's spec & qty against its cited drawing — validated rows join the issued BOQ & shop drawings.",
  );
  el.appendChild(makeStep(
    model.steps[0],
    `${tr("Step 1")} · ${tr("Validate")} FFF ${tr("rows")} ${model.validated}/${model.total} · ${explanation}`,
  ));
  const gateReading = model.open
    ? `${tr("No-go")} — ${model.open} ${tr("open rows left")}`
    : model.validated
      ? tr("Go — every row is decided (the Release Gate below lists any other blocker)")
      : `${tr("No-go")} — ${tr("no rows validated")}`;
  el.appendChild(makeStep(
    model.steps[1],
    `${tr("Step 2")} · ${tr("Release Gate")}: ${gateReading}`,
  ));

  const deliverable = makeStep(
    model.steps[2],
    `${tr("Step 3")} · ${tr("Issue Deliverable Pack")}`,
  );
  if (model.open) {
    deliverable.appendChild(ownerDoc.createTextNode(` ${tr("once the gate reads Go")}`));
  } else if (model.go) {
    // V5 — one click instead of hunting the scope form: the flag tells
    // Deliverables to pre-select the validated pack and offer the 1-click
    // create (withdraw_issue_pack.js reads it off navigation:panel_changed).
    deliverable.appendChild(
      pathwayButton(tr("Issue Deliverable Pack →"), { id: "withdraw", issueValidatedPack: true }, {
        document: ownerDoc,
        next: true,
      }),
    );
  } else {
    deliverable.appendChild(
      pathwayButton(tr("Open Deliverables →"), { id: "withdraw" }, { document: ownerDoc }),
    );
  }
  el.appendChild(deliverable);
  return el;
}

export default { fffEntryCounts, openEntryIds, workflowStripModel, paintWorkflowStrip };
