import { getUserRole } from "./role_detection.js";
import { tr } from "./i18n.js";

const ROLE_FIRST_PAINT = Object.freeze({
  owner: {
    workFirst: "Platform Command",
    panelId: "manufacturing",
    stage: "formations",
    suggestedNext: "Live setup step due",
    verbs: ["governance acts", "payment/contract recorded", "override with a reason", "re-consent with the DPO"],
    neverSees: ["C verb on a bid without committer role"],
    rule: "arrival",
  },
  design_director: {
    workFirst: "Decide",
    panelId: "decision_space",
    stage: "decide",
    suggestedNext: "Soonest B window / C gate",
    verbs: ["Lift", "Keep", "Confirm", "Sign", "Release", "Commit", "Approve pack", "Release hold"],
    neverSees: ["Submit", "PO Confirm", "approving a pack they drafted"],
    rule: "next",
  },
  commercial: {
    workFirst: "Feed · Versions",
    panelId: "versions",
    stage: "feed",
    suggestedNext: "Pull · Process · validate rows",
    verbs: ["Lift", "Flag", "Adopt", "Reject", "Submit", "Validate", "Create pack", "Return"],
    neverSees: ["Commit", "pack approve", "PO Confirm", "Release"],
    rule: "next",
  },
  procurement: {
    workFirst: "Ship · Purchase Orders",
    panelId: "procurement",
    stage: "ship",
    suggestedNext: "RFQ ready to Send, else PO to Confirm",
    verbs: ["Quote accept", "Send (RFQ)", "Confirm (PO)", "record receipt"],
    neverSees: ["Return", "Release", "price fields from agents"],
    rule: "arrival",
  },
  production: {
    workFirst: "Ship · Deliverables",
    panelId: "withdraw",
    stage: "ship",
    suggestedNext: "Pack or transmittal ready to compose",
    verbs: ["Lift", "Flag", "Create pack", "STL request"],
    neverSees: ["Release", "pack approve"],
    rule: "arrival",
  },
  engineering_lead: {
    workFirst: "Formations · Loop Monitor",
    panelId: "loop_monitor",
    stage: "formations",
    suggestedNext: "Oldest fit_unresolved near expiry",
    verbs: ["selector version", "OD-18 threshold", "holdout sign-off", "Author the modality", "fill a library_gap"],
    neverSees: ["commit verbs", "veto on promotion"],
    rule: "arrival",
  },
  commercial_lead: {
    workFirst: "Detail · BOQ & scope",
    panelId: "data",
    stage: "detail",
    suggestedNext: "Promotion window closing soonest",
    verbs: ["Lift", "Keep", "Flag", "fill a library_gap"],
    neverSees: ["bid-level C verbs"],
    rule: "arrival",
  },
});

function normRole(raw) {
  const k = String(raw || "").trim().toLowerCase();
  if (k === "e" || k === "commercial" || k === "estimator") return "commercial";
  if (k === "a" || k === "design_director" || k === "approver") return "design_director";
  if (k === "owner" || k === "admin" || k === "founder") return "owner";
  if (k === "detailer") return "production";
  return ROLE_FIRST_PAINT[k] ? k : "viewer";
}

export function resolveRoleFirstPaint(opts = {}) {
  const rawUrl = opts.url !== undefined ? opts.url : (typeof location !== "undefined" ? location.search : "");
  const q = rawUrl ? new URLSearchParams(String(rawUrl).replace(/^[^?]*\?/, "")) : null;
  if (q && (q.get("prefix") || q.get("panel") || q.get("stage") || q.get("view") || q.get("entity"))) {
    const p = q.get("panel") || q.get("view") || "versions";
    return {
      rule: "url",
      panelId: p,
      stage: q.get("stage") || "arrival",
      prefix: q.get("prefix") || q.get("bid") || null,
      entity: q.get("entity") || null,
      workFirst: p,
      suggestedNext: null,
      verbs: [],
      neverSees: [],
    };
  }
  const me = opts.me || {};
  const next = opts.next || me.next || null;
  const roleKey = normRole(opts.roleId || me.role || (getUserRole() || {}).roleId);
  if (roleKey === "viewer") {
    const owner = opts.projectOwner || me.project_owner || "the project owner";
    return {
      rule: "arrival",
      roleId: "viewer",
      workFirst: tr("Arrival · My bids"),
      panelId: "versions",
      stage: "arrival",
      suggestedNext: null,
      bandText: tr("View only · {owner} assigns roles").replace("{owner}", owner),
      askForRole: true,
      verbs: [],
      neverSees: ["every verb", "other projects' names"],
    };
  }
  const base = ROLE_FIRST_PAINT[roleKey];
  const rw = Boolean(opts.returnWaiting || (next && next.returnWaiting));
  const cRw = roleKey === "commercial" && rw;
  return {
    rule: next ? "next" : base.rule,
    roleId: roleKey,
    workFirst: tr(cRw ? "Ship · Deliverables" : base.workFirst),
    panelId: (next && next.panel) || (cRw ? "withdraw" : base.panelId),
    stage: (next && next.stage) || (cRw ? "ship" : base.stage),
    prefix: (next && (next.prefix || next.bid)) || null,
    suggestedNext: tr((next && next.label) || (cRw ? "Return gate (pack approved)" : base.suggestedNext)),
    verbs: base.verbs.slice(),
    neverSees: base.neverSees.slice(),
  };
}

export function paintRoleFirstPaint(host, opts = {}) {
  if (!host) return null;
  const fp = resolveRoleFirstPaint(opts);
  host.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.dataset.roleFirstPaint = fp.roleId || "viewer";
  wrap.textContent = `${fp.workFirst} · ${fp.suggestedNext || fp.bandText || ""}`;
  if (fp.askForRole) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.askForRole = "true";
    btn.textContent = tr("Ask for a role");
    if (typeof opts.onAskForRole === "function") btn.addEventListener("click", opts.onAskForRole);
    wrap.appendChild(btn);
  }
  host.appendChild(wrap);
  return fp;
}
