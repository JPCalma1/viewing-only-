/**
 * Phase 32 G8 — who's who on a project (PROJECT_GOVERNANCE.md §5 Platform Command): one line under the
 * scoreboard — stage · owner · approvers · Return library — read from GET /v1/projects/{p}/governance.
 * An admin changes the stage here, with a reason; the server refuses anyone else. Unread says unread.
 */
import { tr } from "./i18n.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { keyForRetryableWrite, settleRetryableWrite } from "./idempotency_header.js";
import { pathwayButton } from "./pathway_button.js";
import { attachGovernanceForm } from "./project_governance_form.js";
import { attachLiveSetupAdminFold, paintLiveSetupBanner } from "./live_setup_state.js";

export { paintLiveSetupBanner };

const STAGES = ["sandbox", "pilot", "live"];

export function stageWord(stage) {
  if (stage === "live") return tr("Live");
  if (stage === "pilot") return tr("Pilot");
  return tr("Sandbox (testing)");
}

/** The who's-who sentence for one governance record; "" when there is no project. */
export function whosWhoLine(rec) {
  if (!rec || typeof rec !== "object" || !rec.project) return "";
  if (rec.read === false) return tr("Project {p}: who approves is unread just now.").replace("{p}", rec.project);
  const named = (Array.isArray(rec.approvers) ? rec.approvers : []).filter(Boolean);
  const approvers = named.length
    ? named.join(", ")
    : rec.stage === "sandbox" ? tr("any project member") : tr("anyone with the approver role");
  return [
    tr("Project {p}").replace("{p}", rec.project),
    stageWord(rec.stage),
    tr("Owner: {o}").replace("{o}", rec.owner || tr("not named")),
    tr("Approves: {a}").replace("{a}", approvers),
    tr("Return to: {r}").replace("{r}", rec.return_library || tr("not named")),
  ].join(" · ");
}

async function gateway(path, init = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth?.configured) return null;
  const headers = { ...(init.headers || {}), ...(auth.authorization ? { Authorization: auth.authorization } : {}) };
  return fetchWithDeadline(`${String(auth.gatewayUrl).replace(/\/+$/, "")}${path}`, { ...init, headers, mode: "cors" });
}

export async function readGovernance(project) {
  const res = await gateway(`/v1/projects/${encodeURIComponent(project)}/governance`, { cache: "no-store" });
  if (!res || !res.ok) return { project, read: false, status: res?.status ?? 0 };
  try { return await res.json(); } catch { return { project, read: false, status: 0 }; }
}

/** W14: why the record is unread, in words that name the fix (unread is said, never zero). */
export function unreadWhy(status) {
  if (status === 401 || status === 403) return tr("Sign in with an account on this project, then press Retry.");
  if (status === 404) return tr("Project governance is not on this gateway yet. Ask an admin to update it.");
  if (status) return tr("The gateway refused the read ({status}). Press Retry.").replace("{status}", status);
  return tr("The gateway did not answer. Check the gateway connection in Chat settings, then press Retry.");
}

export async function resetSandbox(project, confirm, reason) {
  const fingerprint = JSON.stringify(["sandbox-reset", project, confirm, reason]);
  const res = await gateway(`/v1/projects/${encodeURIComponent(project)}/sandbox-reset`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": keyForRetryableWrite(fingerprint, "sandbox-reset") },
    body: JSON.stringify({ confirm, reason }),
  });
  if (!res) return { ok: false, detail: tr("Connect the gateway in Chat settings, then retry the reset.") };
  if (!res.ok) {
    settleRetryableWrite(fingerprint, res.status);
    let detail = "";
    try { detail = (await res.json())?.detail || ""; } catch { detail = ""; }
    const fix = res.status === 404 ? tr("Sandbox reset is not available on this gateway. Ask an admin to update it, then retry.")
      : res.status === 401 || res.status === 403 ? tr("An admin on a Sandbox project must sign in to reset it.")
        : tr("Check the project stage, typed slug and reason, then retry the reset.");
    return { ok: false, detail: [detail, fix].filter(Boolean).join(" ") };
  }
  const record = await res.json();
  settleRetryableWrite(fingerprint, res.status);
  return { ok: true, record };
}

/** A refusal's words: a string as given; FastAPI's 422 list joins each entry's ``msg``; else "" (the caller says the status). */
export function refusalDetail(detail) {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail.map((d) => (typeof d === "string" ? d : typeof d?.msg === "string" ? d.msg : "")).filter(Boolean).join("; ");
  }
  return "";
}

/** W15: change any of stage / owner / approvers / return_library with a reason — one PUT, changed fields only. */
export async function putGovernance(project, fields, note) {
  // One key per change: a retry of the same change replays; the next change mints a new key.
  const fingerprint = JSON.stringify(["governance", project, fields, note]);
  const res = await gateway(`/v1/projects/${encodeURIComponent(project)}/governance`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "Idempotency-Key": keyForRetryableWrite(fingerprint, "governance") },
    body: JSON.stringify({ ...fields, note }),
  });
  if (res) settleRetryableWrite(fingerprint, res.status);
  if (!res) return { ok: false, status: 0, detail: tr("The gateway is not configured on this site.") };
  if (!res.ok) {
    let detail = "";
    try { detail = refusalDetail((await res.json())?.detail); } catch { detail = ""; }
    return { ok: false, status: res.status, detail };
  }
  return { ok: true, record: await res.json() };
}

export async function changeStage(project, stage, note) {
  const got = await putGovernance(project, { stage }, note);
  if (got.ok || got.detail) return got;
  return { ...got, detail: tr("The stage change was refused ({status}).").replace("{status}", got.status) };
}

/**
 * Paint the line into ``host`` for ``project``. ``isAdmin`` shows **Change stage**; the server is the
 * authority and refuses anyone else.
 */
export function attachWhosWho(host, { project, isAdmin = false, read = readGovernance, change = changeStage, reset = resetSandbox, name = putGovernance } = {}) {
  const doc = host.ownerDocument;
  const box = doc.createElement("div");
  box.dataset.projectWhosWho = "";
  box.style.cssText = "flex:1 0 100%;min-width:0;margin:2px 0 4px";
  const line = doc.createElement("p");
  line.className = "vlink-why";
  line.style.cssText = "margin:0;overflow-wrap:anywhere";
  box.appendChild(line);
  host.appendChild(box);
  if (!project) {
    box.hidden = true;
    return { refresh() {} };
  }
  let form = null;
  let painted = "";
  let typed = [];
  const fieldValues = () => (form ? [...form.querySelectorAll("input, select")].map((el) => el.value) : []);
  const remember = (rec) => { painted = JSON.stringify(rec ?? null); typed = fieldValues(); };
  // A live re-read never rebuilds the form under an admin's hands: focus inside, a fold open or a
  // field changed since the paint keeps every typed value; the line still says the latest record.
  const editing = () => Boolean(form) && !form.querySelector("[data-whos-who-retry]")
    && (box.contains(doc.activeElement) || Boolean(box.querySelector("details[open]"))
      || fieldValues().some((v, i) => v !== typed[i]));
  const paint = (rec) => {
    line.textContent = whosWhoLine(rec);
    if (form) { form.remove(); form = null; }
    try { paintForm(rec); } finally { remember(rec); }
  };
  const paintForm = (rec) => {
    if (rec?.read === false) {
      form = doc.createElement("span");
      form.className = "vlink-why";
      form.textContent = `${unreadWhy(rec.status)} `;
      const retry = doc.createElement("button");
      retry.type = "button";
      retry.className = "luxon-link-btn";
      retry.dataset.whosWhoRetry = "";
      retry.textContent = tr("Retry");
      retry.addEventListener("click", () => { void refresh(); });
      form.append(retry, pathwayButton("Open Chat settings →", { id: "chat" }, { document: doc, quiet: true }));
      box.appendChild(form);
      return;
    }
    if (!isAdmin) return;
    form = doc.createElement("span");
    form.style.cssText = "display:inline-flex;gap:6px;flex-wrap:wrap;margin-left:6px";
    const pick = doc.createElement("select");
    pick.setAttribute("aria-label", tr("Project stage"));
    for (const s of STAGES) {
      const opt = doc.createElement("option");
      opt.value = s;
      opt.textContent = stageWord(s);
      opt.selected = s === rec?.stage;
      pick.appendChild(opt);
    }
    const reason = doc.createElement("input");
    reason.type = "text";
    reason.placeholder = tr("Reason for the change");
    reason.setAttribute("aria-label", tr("Reason for the change"));
    const save = doc.createElement("button");
    save.type = "button";
    save.className = "luxon-link-btn";
    save.textContent = tr("Change stage");
    const said = doc.createElement("span");
    said.className = "vlink-why";
    save.addEventListener("click", async () => {
      if (!reason.value.trim()) { said.textContent = tr("A stage change names its reason."); return; }
      save.disabled = true;
      let got;
      try {
        got = await change(project, pick.value, reason.value.trim());
      } catch {
        said.textContent = tr("The stage change was not sent. Check your connection and press Change stage again.");
        return;
      } finally {
        save.disabled = false;
      }
      if (got.ok) paint(got.record);
      else said.textContent = got.detail;
    });
    form.append(pick, reason, save, said);
    box.appendChild(form);
    attachGovernanceForm(form, { project, record: rec, change: name, onSaved: (saved) => { line.textContent = whosWhoLine(saved); typed = fieldValues(); } });
    attachLiveSetupAdminFold(form, { record: rec, directory: rec?.directory });
    if (rec?.stage !== "sandbox") return;
    const fold = doc.createElement("details");
    const summary = doc.createElement("summary");
    summary.textContent = tr("Reset Sandbox");
    const help = doc.createElement("p");
    help.textContent = tr("Archives this Sandbox's files before removing them from the live path. Type {p} and give a reason.").replace("{p}", project);
    const confirm = doc.createElement("input");
    confirm.dataset.resetConfirm = "";
    confirm.setAttribute("aria-label", tr("Type the Sandbox slug"));
    const why = doc.createElement("input");
    why.dataset.resetReason = "";
    why.setAttribute("aria-label", tr("Reason for the reset"));
    why.placeholder = tr("Reason for the reset");
    const status = doc.createElement("p");
    status.setAttribute("role", "status");
    const run = pathwayButton("Archive and reset Sandbox", { id: "manufacturing" }, { document: doc, quiet: true,
      onClick: async () => {
        if (confirm.value !== project || !why.value.trim()) {
          status.textContent = tr("Type {p} exactly and give a reason, then press Archive and reset Sandbox.").replace("{p}", project);
          (confirm.value !== project ? confirm : why).focus();
          return;
        }
        run.disabled = true;
        save.disabled = true;
        try {
          const got = await reset(project, confirm.value, why.value.trim());
          if (!got.ok) {
            status.textContent = got.detail;
            return;
          }
          status.textContent = tr("Archived to: {location}").replace("{location}", got.record.archived_to);
          if (got.record.remaining > 0) status.textContent += " " + tr("{n} files remain. Confirm again to continue.").replace("{n}", got.record.remaining);
          confirm.value = "";
          why.value = "";
        } catch {
          status.textContent = tr("The reset response was not received. Press Archive and reset Sandbox again to retry.");
        } finally {
          run.disabled = false;
          save.disabled = false;
        }
      },
    });
    run.dataset.sandboxReset = "";
    fold.append(summary, help, confirm, why, run, status,
      pathwayButton("Open Chat settings →", { id: "chat" }, { document: doc, quiet: true }));
    form.appendChild(fold);
  };
  let epoch = 0;
  const refresh = async () => {
    const mine = ++epoch;
    let rec;
    try { rec = await read(project); } catch { rec = { project, read: false, status: 0 }; }
    if (mine !== epoch) return;
    if (form && (JSON.stringify(rec ?? null) === painted || editing())) { line.textContent = whosWhoLine(rec); return; }
    paint(rec);
  };
  refresh();
  return { refresh };
}
