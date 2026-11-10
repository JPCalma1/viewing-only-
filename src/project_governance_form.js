/**
 * Phase 38 W15 — G3 on screen (PROJECT_GOVERNANCE.md §4–§5): an admin names a project's owner,
 * approvers and Return library from Platform Command, with a reason, through the same
 * PUT /v1/projects/{p}/governance the stage uses. Only changed fields are sent; the server grants
 * approver rank to a named approver who lacks it and says who in ``granted``. The server is the
 * authority — it refuses anyone who is not an admin on the project; this form only shapes the ask.
 */
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

/** Comma, semicolon or space separated emails → a list (the server lowercases and checks each). */
export function parseApprovers(text) {
  return String(text || "").split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
}

const same = (a, b) => {
  const norm = (list) => (Array.isArray(list) ? list : []).map((s) => String(s).trim().toLowerCase()).filter(Boolean).sort();
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
};

/** Only the fields that differ from ``record``; an emptied owner or library clears it. */
export function changedFields(record, { owner, approvers, returnLibrary }) {
  const rec = record || {};
  const fields = {};
  if (owner.trim() !== String(rec.owner || "")) fields.owner = owner.trim();
  const people = parseApprovers(approvers);
  if (!same(people, rec.approvers)) fields.approvers = people;
  if (returnLibrary.trim() !== String(rec.return_library || "")) fields.return_library = returnLibrary.trim();
  return fields;
}

function refusalWords(got) {
  if (got.status === 401 || got.status === 403) {
    return tr("Only an admin on this project can name these. Sign in as one, then press Save names again.");
  }
  if (got.status === 404) return tr("Naming is not on this gateway yet. Ask an admin to update it.");
  const fix = tr("Fix what it names, then press Save names again.");
  return [got.detail || tr("The change was refused ({status}).").replace("{status}", got.status), fix].filter(Boolean).join(" ");
}

/**
 * Mount the naming form into ``box``. ``change(project, fields, note)`` resolves
 * ``{ ok, record }`` or ``{ ok: false, status, detail }``; ``onSaved(record)`` repaints the line.
 */
export function attachGovernanceForm(box, { project, record, change, onSaved } = {}) {
  const doc = box.ownerDocument;
  let base = record || {};
  const fold = doc.createElement("details");
  fold.dataset.governanceForm = "";
  const summary = doc.createElement("summary");
  summary.textContent = tr("Name owner, approvers and Return library");
  const input = (name, label, value) => {
    const el = doc.createElement("input");
    el.type = "text";
    el.dataset.governanceField = name;
    el.placeholder = label;
    el.setAttribute("aria-label", label);
    el.value = value;
    return el;
  };
  const owner = input("owner", tr("Owner email"), String(base.owner || ""));
  const approvers = input("approvers", tr("Approver emails, comma separated"),
    (Array.isArray(base.approvers) ? base.approvers : []).join(", "));
  const library = input("return_library", tr("Return library"), String(base.return_library || ""));
  const reason = input("reason", tr("Reason for the change"), "");
  const save = doc.createElement("button");
  save.type = "button";
  save.className = "luxon-link-btn";
  save.dataset.governanceSave = "";
  save.textContent = tr("Save names");
  const status = doc.createElement("p");
  status.setAttribute("role", "status");
  status.className = "vlink-why";
  const say = (text, door = false) => {
    status.textContent = text;
    if (door) status.append(" ", pathwayButton("Open Chat settings →", { id: "chat" }, { document: doc, quiet: true }));
  };
  save.addEventListener("click", async () => {
    const fields = changedFields(base, { owner: owner.value, approvers: approvers.value, returnLibrary: library.value });
    if (!Object.keys(fields).length) { say(tr("Change the owner, approvers or Return library first.")); return; }
    if (!reason.value.trim()) { say(tr("A naming change names its reason.")); reason.focus(); return; }
    save.disabled = true;
    let got;
    try {
      got = await change(project, fields, reason.value.trim());
    } catch {
      say(tr("The change was not sent. Check your connection and press Save names again."), true);
      return;
    } finally {
      save.disabled = false;
    }
    if (!got?.ok) {
      say(refusalWords(got || {}), !got?.status || got.status === 401 || got.status === 403);
      return;
    }
    base = got.record || base;
    reason.value = "";
    const granted = Array.isArray(got.record?.granted) ? got.record.granted.filter(Boolean) : [];
    say(granted.length
      ? `${tr("Saved.")} ${tr("Approver rank granted to: {who}").replace("{who}", granted.join(", "))}`
      : tr("Saved."));
    if (onSaved) onSaved(got.record);
  });
  fold.append(summary, owner, approvers, library, reason, save, status);
  box.appendChild(fold);
  return fold;
}
