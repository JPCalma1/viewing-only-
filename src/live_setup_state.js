import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

const _hasC = (c) => {
  const p = (c && c.project) || c;
  return Boolean(p && typeof p === "object" && Object.keys(p).some((k) => k !== "version" && k !== "bids" && p[k] && typeof p[k] === "object"));
};

export const LIVE_SETUP_STEPS = [
  [1, "11-09", "doadmin", "Database columns and person directory", 0, 0, (r, d) => r.fields === "read" || d.ready || r.ddl_applied],
  [2, "11-11", "owner", "Name Live project, library, E and A", 0, "Name owner and approvers", (r, d) => r.owner && r.return_library && r.approvers && r.approvers.length && d.signin_enabled !== false],
  [3, "11-13", "E and A", "E and A sign in once", "versions", "Open My bids", (r, d) => (d.people && d.people.length >= 2) || d.ea_signed_in],
  [4, "11-18", "integrator", "Rank and class rows for E and A", 0, 0, (r, d) => d.ranks_written || r.ranks_written],
  [5, "11-20", "owner · IT", "90-day backfill and SharePoint write", 0, 0, (r, d) => r.backfill_reviewed || d.sharepoint_write_granted],
  [6, "11-25", "admin", "Circuits, code, client id and feed", 0, "Edit governance", (r) => _hasC(r.circuits) && r.code && r.client_id],
  [7, "11-27", "owner · integrator", "Live stage, enforce roles and Return", 0, "Change stage", (r, d) => r.stage === "live" && (r.fail_closed || d.fail_closed || _hasC(r.circuits))],
  [8, "12-01", "A", "Bulk-reject open proposals", "decision_space", "Open Decide", (r) => r.proposals_rejected],
  [9, "12-01", "E", "Walk Bind to Return weekly", "withdraw", "Open Deliverables", (r) => r.live_return_walked],
].map(([step, md, owner, label, doorId, doorLabel, fn]) => ({
  step,
  due: `2026-${md}`,
  owner,
  label,
  doorId: doorId || "manufacturing",
  doorLabel: doorLabel || "Open Platform Command",
  isDone: (r = {}, d = {}) => Boolean(fn(r || {}, d || {}) || (Number(r && r.steps_done) || 0) >= step),
}));

export const isLiveSetupFlipped = (r = {}, d = {}, o = {}) => Boolean(
  (o && o.flipped) || (r && r.fail_closed) || (d && d.fail_closed) ||
  (r && r.stage === "live" && _hasC(r.circuits)) ||
  (o && typeof o.now === "string" && o.now >= "2026-11-27"),
);

export const evaluateLiveSetupSteps = (r = {}, d = {}) => LIVE_SETUP_STEPS.map((s) => {
  const done = s.isDone(r, d);
  return {
    step: s.step, due: s.due, owner: s.owner, label: tr(s.label),
    doorId: s.doorId, doorLabel: tr(s.doorLabel), done,
    statusText: done ? tr("done") : `${tr("due")} ${s.due}`,
  };
});

export function paintLiveSetupBanner(host, { record = {}, directory = {}, now } = {}) {
  if (!host) return null;
  for (const old of host.querySelectorAll(":scope > [data-live-setup-banner]")) old.remove();
  if (isLiveSetupFlipped(record, directory, { now })) return null;
  const doc = host.ownerDocument || document;
  const bar = doc.createElement("div");
  bar.dataset.liveSetupBanner = "";
  bar.className = "vlink-why";
  const text = doc.createElement("span");
  text.textContent = tr("Setup: roles are not enforced until 27 Nov. Act only on bids you work on.");
  bar.append(text, " ", pathwayButton(tr("Who may do what"), { id: "help" }, { document: doc, quiet: true }));
  host.appendChild(bar);
  return bar;
}

export function attachLiveSetupAdminFold(host, { record = {}, directory = {}, now } = {}) {
  if (!host) return null;
  for (const old of host.querySelectorAll(":scope > [data-live-setup-fold]")) old.remove();
  if (record && record.stage === "live" && isLiveSetupFlipped(record, directory, { now })) return null;
  const doc = host.ownerDocument || document;
  const rows = evaluateLiveSetupSteps(record, directory);
  const doneCount = rows.filter((r) => r.done).length;
  const fold = doc.createElement("details");
  fold.dataset.liveSetupFold = "";
  const summary = doc.createElement("summary");
  summary.textContent = `${tr("Live project setup")} (${doneCount} ${tr("done")} · ${rows.length - doneCount} ${tr("due")})`;
  fold.appendChild(summary);
  for (const r of rows) {
    const line = doc.createElement("div");
    line.dataset.liveSetupStep = String(r.step);
    line.dataset.liveSetupStatus = r.done ? "done" : "due";
    line.className = "vlink-why";
    const copy = doc.createElement("span");
    copy.textContent = `${r.step}. ${r.label} — ${r.statusText} · ${r.owner}`;
    line.append(copy, " ", pathwayButton(r.doorLabel, { id: r.doorId }, { document: doc, quiet: true }));
    fold.appendChild(line);
  }
  host.appendChild(fold);
  return fold;
}
