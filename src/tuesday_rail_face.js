/** Tuesday rail (P6 hop 7). Deferred import. GET only. */

import { journeyModeOn } from "./journey_mode.js";
import { placeFinishScreenRows } from "./finish_screen_rows.js";
import { pointFromRail } from "./tuesday_rail_click_point.js";
import { pointAtNextControl } from "./tuesday_rail_point.js";
import { tr } from "./i18n.js";
import { resolveActiveBidPrefix } from "./active_bid_prefix.js";
import { isBidBoundPrefix } from "./bid_prefix.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { bidContext } from "./state/stores.js";
import { BIND_RESULT, handleTuesdayBindClick, paintBindArrive } from "./tuesday_rail_bind.js";
import { pullArrivalButton } from "./tuesday_rail_arrive.js";
import { handleTuesdayDecideClick } from "./tuesday_rail_decide.js";
import { arriveHeading, openBidName, refreshArriveHeadings } from "./tuesday_arrive_bid.js";
import { clearTuesdayRailReceipt, paintTuesdayRailReceipt } from "./tuesday_rail_receipt.js";
import { consumeReaderLine } from "./consume_reader.js";
import { returnOrphanLine } from "./return_orphan_reader.js";
import {
  consumeBankRow,
  FILENAME_READY_LINE,
  isFilenameReady,
  NO_SNAPSHOT_LINE,
  isNoSnapshot,
  UNREADABLE_VERSION_LINE,
  isUnreadableVersion,
} from "./open_snapshot_face.js";
import { pathwayButton } from "./pathway_button.js";
import { returnPackLine } from "./return_pack_face.js";
import { paintReturnPackManifest } from "./return_pack_completeness.js";
import { processRunnerHead, processRunnerWhy } from "./process_runner_lab.js";
import { showHelpForStep } from "./help_step_focus.js";
import { applyJourneyNextToRail, watchJourneyNextForRail } from "./journey_next_step.js";

export const TUESDAY_RAIL_ID = "luxon-tuesday-rail";
export const TUESDAY_STEPS = Object.freeze([
  "bind",
  "pull",
  "process",
  "open",
  "decide",
  "return",
]);

const _PANEL = {
  bind: "bid_upload",
  pull: "versions",
  process: "versions",
  open: "versions",
  decide: "decision_space",
  return: "withdraw",
};
const _LIVE_TOPICS = Object.freeze([
  "workspace:files_pulled",
  "ingest:row_added",
  "decision:row_added",
  "workspace:files_pushed",
]);

const _LABEL = {
  bind: "Paste folder (Bind) — no bid",
  pull: "Get drawings (Pull)",
  process: "Check rows (Process)",
  open: "Look at assembly (Open)",
  decide: "Accept or reject (Decide)",
  return: "Send pack back (Return)",
};

/** U6 census literals — paint uses these. */
const U6_RAIL = Object.freeze([
  ["rail", "bind"],
  ["rail", "pull"],
  ["rail", "process"],
  ["rail", "open"],
  ["rail", "decide"],
  ["rail", "return"],
]);
const U6_PANEL = Object.freeze([
  "ingest_panel",
  "bid_panel",
  "files_panel",
  "versions_panel",
  "decision_space_panel",
  "withdraw_panel",
]);

const PULL_ARRIVE =
  "Get the drawings from the project folder (Pull). This screen lets you pull. No bid named yet.";
const PULL_NEXT = "Next — pull the drawings";
const PULL_RESULT = "You are being sent to Pull — get the drawings from the project folder.";
const PROCESS_ARRIVE =
  "Turn the pulled drawings into rows so you can check them (Process). No bid named yet.";
const PROCESS_NEXT = "Next — check the rows";
const PROCESS_RESULT = "You are being sent to turn the pulled drawings into rows so you can check them (Process).";
const OPEN_ARRIVE =
  "Open — look at the assembly for this bid. This screen lets you open. No bid named yet.";
const OPEN_NEXT = "Next — open the assembly";
const OPEN_RESULT = "You are being sent to Open — look at the assembly for this bid.";
const DECIDE_ARRIVE =
  "Decide — accept or reject a row. A person gates this. This screen lets you decide. No bid named yet.";
const DECIDE_NEXT = "Next — decide a row";
const DECIDE_RESULT = "You are being sent to Decide — accept or reject a row.";
const RETURN_ARRIVE =
  "Return — send the approved pack back to the same SharePoint folder. This screen lets you return. No bid named yet.";
const RETURN_NEXT = "Next — return the pack";
const RETURN_RESULT = "You are being sent to Return — send the approved pack back to the same folder.";
const DELTA_ARRIVE =
  "What changed since my pull — new, changed, or gone files. This screen lets you pull. No bid named yet.";
const DELTA_NEXT = "Next — pull what changed";
const DELTA_RESULT = "You are being sent to Pull — what changed since my pull.";
const FFF_LABELS = { form: "Form", formless: "Formless", fix: "Fix" };

let _versionsStep = "";
/** Latest rail reading by step id, so a Next box can show the server's own reason. */
let _railSteps = new Map();

/** One highlighted Next on a panel — Bind and Delta share #bid_panel. */
function focusArriveHighlight(panel, role) {
  if (!panel) return;
  for (const n of panel.querySelectorAll("[data-luxon-highlight]")) {
    n.removeAttribute("data-luxon-highlight");
  }
  const next = panel.querySelector(`[data-role='${role}']`);
  if (next) next.setAttribute("data-luxon-highlight", "1");
}

/**
 * First unreached Tuesday step. Bind wins until it is bound; after that the
 * first of pull → return whose state is not ready. All six ready still names Return.
 */
export function nextSequentialTuesdayStep(steps) {
  const byId = new Map((steps || []).map((s) => [s.id, s]));
  if (byId.get("bind")?.state !== "bound") return "bind";
  for (const id of ["pull", "process", "open", "decide", "return"]) {
    if (byId.get(id)?.state !== "ready") return id;
  }
  return "return";
}

/** Exactly one rail step is the leftover next click. Official panel scopes stay 1. */
function focusRailHighlight(rail, stepId) {
  if (!rail) return;
  for (const n of rail.querySelectorAll("[data-luxon-highlight]")) {
    n.removeAttribute("data-luxon-highlight");
  }
  const b = rail.querySelector(`[data-tuesday-step="${stepId}"]`);
  if (b) b.setAttribute("data-luxon-highlight", "1");
}

function paintArriveBox(doc, panel, kind, arrive, nextLine, resultLine, panelId, opts = {}) {
  const role = `tuesday-arrive-${kind}`;
  if (!doc || !panel) return;
  if (panel.querySelector(`[data-role='${role}']`)) {
    refreshArriveHeadings(doc);
    return;
  }
  const box = doc.createElement("div");
  box.dataset.role = role;
  const h2 = doc.createElement("h2");
  h2.setAttribute("data-arrive-base", arrive);
  h2.textContent = arriveHeading(arrive, openBidName());
  const next = doc.createElement("button");
  next.type = "button";
  next.dataset.role = `${role}-next`;
  if (opts.highlight !== false) next.dataset.luxonHighlight = "1";
  next.textContent = tr(nextLine);
  const result = doc.createElement("p");
  result.dataset.role = `${role}-result`;
  result.hidden = !opts.showResult;
  if (opts.showResult) result.textContent = tr(resultLine);
  next.addEventListener("click", () => {
    if (opts.focusOnClick) focusArriveHighlight(panel, `${role}-next`);
    result.hidden = false;
    if (typeof opts.onNext === "function") opts.onNext({ panel, result });
    else result.textContent = tr(resultLine);
    try {
      window.eventBus?.publish?.("request:open_panel", { id: panelId });
    } catch {
      /* already on panel */
    }
  });
  box.append(h2, next, result);
  if (opts.append) panel.append(box);
  else panel.prepend(box);
}

function paintPullArrive(doc, panel) {
  paintArriveBox(doc, panel, "pull", PULL_ARRIVE, PULL_NEXT, PULL_RESULT, "bid_upload", {
    onNext: (ctx) => pointAtNextControl("pull", { ...ctx, step: _railSteps.get("pull") }),
  });
  const box = panel?.querySelector("[data-role='tuesday-arrive-pull']");
  const bound =
    _railSteps.get("bind")?.state === "bound" || _railSteps.get("pull")?.state === "ready";
  const existing = box?.querySelector("[data-pull-choose='1']");
  if (bound && box && !existing) {
    const btn = pullArrivalButton(doc, { next: false });
    if (btn) box.appendChild(btn);
  } else if (!bound && existing) {
    existing.remove();
  }
}

function paintProcessArrive(doc, panel) {
  paintArriveBox(doc, panel, "process", PROCESS_ARRIVE, PROCESS_NEXT, PROCESS_RESULT, "versions", {
    onNext: (ctx) => pointAtNextControl("process", { ...ctx, step: _railSteps.get("process") }),
  });
}

function paintOpenArrive(doc, panel) {
  paintArriveBox(doc, panel, "open", OPEN_ARRIVE, OPEN_NEXT, OPEN_RESULT, "versions", {
    onNext: (ctx) => pointAtNextControl("open", { ...ctx, step: _railSteps.get("open") }),
  });
}

function paintDecideArrive(doc, panel) {
  paintArriveBox(doc, panel, "decide", DECIDE_ARRIVE, DECIDE_NEXT, DECIDE_RESULT, "decision_space", {
    onNext: () => {
      handleTuesdayDecideClick({ document: doc, panel });
    },
  });
}

function paintReturnArrive(doc, panel) {
  paintArriveBox(doc, panel, "return", RETURN_ARRIVE, RETURN_NEXT, RETURN_RESULT, "withdraw", {
    onNext: (ctx) => pointAtNextControl("return", { ...ctx, step: _railSteps.get("return") }),
  });
}

function paintDeltaArrive(doc, panel) {
  paintArriveBox(doc, panel, "delta", DELTA_ARRIVE, DELTA_NEXT, DELTA_RESULT, "bid_upload", {
    highlight: false,
    showResult: true,
    append: true,
    focusOnClick: true,
  });
}

function syncVersionsArrive(doc, stepId) {
  _versionsStep = String(stepId || "");
  const versions = doc?.getElementById("versions_panel");
  versions?.querySelector("[data-role='tuesday-arrive-pull']")?.remove();
  versions?.querySelector("[data-role='tuesday-arrive-process']")?.remove();
  versions?.querySelector("[data-role='tuesday-arrive-open']")?.remove();
  if (_versionsStep === "pull") paintPullArrive(doc, versions);
  if (_versionsStep === "process") paintProcessArrive(doc, versions);
  if (_versionsStep === "open") paintOpenArrive(doc, versions);
}

function openHelpMap(stepId) {
  try {
    window.eventBus?.publish?.("request:open_panel", { id: "help" });
  } catch {
    /* Help is the map — never a new answer */
  }
  const doc = typeof document !== "undefined" ? document : null;
  const apply = () => showHelpForStep(doc, stepId);
  if (!apply()) {
    setTimeout(apply, 50);
    setTimeout(apply, 400);
  }
}

function helpMark(doc, kind, id) {
  const q = doc.createElement("button");
  q.type = "button";
  q.textContent = "?";
  q.setAttribute("data-luxon-help", "1");
  q.setAttribute(kind === "rail" ? "data-help-step" : "data-help-panel", id);
  q.addEventListener("click", (ev) => {
    ev.stopPropagation();
    openHelpMap(id);
  });
  return q;
}

function hookPanelHelp(doc) {
  if (!doc) return;
  for (const id of U6_PANEL) {
    const p = doc.getElementById(id);
    if (!p || p.dataset.luxonHelpHook) continue;
    p.dataset.luxonHelpHook = "1";
    const put = () => {
      if (id === "bid_panel") {
        paintBindArrive(doc, p);
        paintDeltaArrive(doc, p);
      }
      if (id === "versions_panel" && _versionsStep === "pull") paintPullArrive(doc, p);
      if (id === "versions_panel" && _versionsStep === "process") paintProcessArrive(doc, p);
      if (id === "versions_panel" && _versionsStep === "open") paintOpenArrive(doc, p);
      if (id === "decision_space_panel") paintDecideArrive(doc, p);
      if (id === "withdraw_panel") paintReturnArrive(doc, p);
      if (!p.querySelector("[data-luxon-help]")) p.prepend(helpMark(doc, "panel", id));
    };
    put();
    new MutationObserver(put).observe(p, { childList: true });
  }
}

/** The rail is the bid. A dry-run folder is not a second bid. */
export function tuesdayRailBidPrefix(prefix) {
  const kp = String(prefix || "").trim().replace(/^\/+|\/+$/g, "");
  const cut = kp.indexOf("/_dryrun/");
  return cut > 0 ? kp.slice(0, cut) : kp;
}

export async function fetchTuesdayRail(prefix, opts = {}) {
  const kp = tuesdayRailBidPrefix(prefix);
  // Bare roots / _legacy umbrellas are not bids — the route 422's on them.
  if (!kp || !isBidBoundPrefix(kp)) return { reason: "unbound", steps: [], readyCount: 0, unread: true };
  const auth = await resolveGatewayAuth();
  if (!auth?.configured) {
    return { reason: "unread", steps: [], readyCount: 0, unread: true, status: 0 };
  }
  const doFetch = typeof opts.fetch === "function" ? opts.fetch : fetchWithDeadline;
  const url = `${String(auth.gatewayUrl || "").replace(/\/+$/, "")}/v1/bids/${kp}/tuesday-rail`;
  const r = await doFetch(url, {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (!r.ok) return { reason: "unread", steps: [], readyCount: 0, unread: true, status: r.status };
  const body = await r.json();
  return body && typeof body === "object" ? body : { reason: "unread", steps: [], readyCount: 0 };
}

/** I-05 — public door up ⇒ 0 rail cells (id or body class). */
function publicLandingIsUp(doc) {
  return Boolean(
    doc?.getElementById?.("luxon-public-landing") ||
      doc?.body?.classList?.contains("luxon-public-landing"),
  );
}

/** U-FW-07 Q3 + I-05 — empty + inline none; stylesheet flex beats [hidden]. */
function hideRailWhileLanding(doc, el) {
  if (!doc || !el) return;
  const up = publicLandingIsUp(doc);
  if (up) {
    el.replaceChildren();
    el.setAttribute("data-ready-count", "0");
    el.removeAttribute("data-next-step");
    clearTuesdayRailReceipt(doc);
    doc.querySelectorAll("[data-volume-placed]").forEach((node) => node.remove());
  }
  el.hidden = up;
  el.setAttribute("aria-hidden", up ? "true" : "false");
  el.style.display = up ? "none" : "";
}

function revealArrive(doc, panelId, role, text) {
  const result = doc.getElementById(panelId)?.querySelector(`[data-role='${role}']`);
  if (!result) return;
  result.hidden = false;
  result.textContent = text;
}

function railClickSentence(step, reason, consume, packLine) {
  if (step.id === "return" && packLine) return packLine;
  const orphan = returnOrphanLine(step);
  if (step.id === "return" && orphan) return orphan;
  if (step.id === "open" && consume) return consume;
  if (step.id === "open" && isFilenameReady(reason)) return tr(FILENAME_READY_LINE);
  if (step.id === "open" && isUnreadableVersion(reason)) return tr(UNREADABLE_VERSION_LINE);
  if (step.id === "process" && isNoSnapshot(reason)) return tr(NO_SNAPSHOT_LINE);
  const said = {
    bind: BIND_RESULT,
    pull: PULL_RESULT,
    process: PROCESS_RESULT,
    open: OPEN_RESULT,
    decide: DECIDE_RESULT,
    return: RETURN_RESULT,
  }[step.id];
  return said ? tr(said) : "";
}

const ARRIVE_RESULT = {
  pull: ["versions_panel", "tuesday-arrive-pull-result"],
  process: ["versions_panel", "tuesday-arrive-process-result"],
  open: ["versions_panel", "tuesday-arrive-open-result"],
  return: ["withdraw_panel", "tuesday-arrive-return-result"],
};

function watchLandingForRail(doc) {
  if (!doc?.body || doc.body.dataset.tuesdayRailLandingWatch) return;
  doc.body.dataset.tuesdayRailLandingWatch = "1";
  let last = publicLandingIsUp(doc);
  new MutationObserver(() => {
    const up = publicLandingIsUp(doc);
    if (up === last) return;
    last = up;
    const rail = doc.getElementById(TUESDAY_RAIL_ID);
    if (up) {
      if (rail) hideRailWhileLanding(doc, rail);
      return;
    }
    paintTuesdayRail(rail?.parentElement || doc.body, { readyCount: 0, steps: [] }, { document: doc });
  }).observe(doc.body, { childList: true, subtree: true });
}

function railStepLabel(step) {
  const base = tr(_LABEL[step.id] || step.id);
  // FE-004: a check alone did not say the drawings were already pulled.
  if (step.id === "pull" && String(step.state || "") === "ready") {
    return `${base} ✓ — ${tr("already pulled")}`;
  }
  if (step.state === "ready" || step.state === "bound") return `${base} ✓`;
  return base;
}

export function paintTuesdayRail(host, payload, opts = {}) {
  const doc = opts.document || host?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  let el = doc.getElementById(TUESDAY_RAIL_ID);
  if (!el) {
    el = doc.createElement("nav");
    el.id = TUESDAY_RAIL_ID;
    el.setAttribute("data-tuesday-rail", "1");
    el.setAttribute("aria-label", tr("Tuesday rail"));
    (host || doc.body).appendChild(el);
  }
  el.replaceChildren();
  if (publicLandingIsUp(doc)) {
    hideRailWhileLanding(doc, el);
    return el;
  }
  const pack = payload && typeof payload === "object" ? payload : {};
  const raw = Array.isArray(pack.steps) ? pack.steps : [];
  const byId = new Map(raw.filter((s) => s && s.id).map((s) => [s.id, s]));
  const steps = TUESDAY_STEPS.map((id) => byId.get(id) || { id, state: "absent" });
  _railSteps = new Map(steps.map((s) => [s.id, s]));
  const readyN = steps.filter((s) => s.state === "ready").length;
  const quoted =
    Number.isFinite(Number(pack.readyCount)) && Number(pack.readyCount) >= 0
      ? Number(pack.readyCount)
      : readyN;
  el.setAttribute("data-ready-count", String(quoted));
  const nextStepId = nextSequentialTuesdayStep(steps);
  el.setAttribute("data-next-step", nextStepId);
  // No bid yet: one disclosure. The six steps stay inside it.
  let shell = "";
  try {
    shell = new URLSearchParams(doc.defaultView?.location?.search || "").get("shell") || "";
  } catch {
    /* no window */
  }
  // Classic walks keep the six steps in the bar. Spine cold landing folds them.
  const cold = Boolean(doc.body?.classList?.contains("luxon-landing") && shell !== "classic" && !journeyModeOn(doc.defaultView));
  let slot = el;
  if (cold) {
    const more = doc.createElement("details");
    more.dataset.role = "tuesday-rail-more";
    const summary = doc.createElement("summary");
    summary.textContent = tr("Six steps");
    more.appendChild(summary);
    el.appendChild(more);
    slot = more;
  }
  for (const step of steps) {
    const b = doc.createElement("button");
    b.type = "button";
    b.textContent = railStepLabel(step);
    b.setAttribute("data-tuesday-step", step.id);
    if (step.id === nextStepId) b.setAttribute("data-next-step", "1");
    b.setAttribute("data-state", String(step.state || "absent"));
    if (step.state === "ready") b.setAttribute("data-ready", "1");
    const reason = String(step.reason || "").trim();
    if (reason) b.setAttribute("data-reason", reason);
    const asOf = String(step.as_of || "").trim();
    const consumeRow = consumeBankRow(step);
    const consume = consumeReaderLine(step);
    const packLine = returnPackLine(step);
    if (asOf) b.setAttribute("title", asOf);
    else if (isFilenameReady(reason)) {
      b.setAttribute("data-filename-ready", "1");
      b.setAttribute("title", tr(FILENAME_READY_LINE));
    }
    else if (isUnreadableVersion(reason)) {
      b.setAttribute("data-unreadable-snapshot-version", "1");
      b.setAttribute("title", tr(UNREADABLE_VERSION_LINE));
    }
    else if (isNoSnapshot(reason)) b.setAttribute("title", tr(NO_SNAPSHOT_LINE));
    else if (reason === "graph_without_line") {
      const orphan = String(step.orphan || "").trim();
      b.setAttribute("data-graph-orphan", "1");
      if (orphan) b.setAttribute("data-orphan", orphan);
      b.setAttribute("title", returnOrphanLine(step) || orphan);
    }
    if (step.id === "process" && reason === "runner_behind") {
      const rsha = String(step.runner_sha || "").trim();
      const wsha = String(step.www_sha || "").trim();
      b.setAttribute("data-runner-behind", "1");
      if (rsha) b.setAttribute("data-runner-sha", rsha);
      if (wsha) b.setAttribute("data-www-sha", wsha);
      const named = rsha && wsha ? `${rsha} ≠ ${wsha}` : rsha || wsha;
      const fix = String(step.fix || "").trim();
      b.setAttribute("title", [named, fix].filter(Boolean).join(" · "));
    } else if (step.id === "process") {
      const runner = String(step.runner || "").trim();
      const why = String(step.runner_why || "").trim();
      if (runner) {
        b.setAttribute("data-runner", runner);
        if (why) b.setAttribute("data-runner-why", why);
        const head = processRunnerHead(runner);
        const said = processRunnerWhy(why);
        const line = said ? `${head} · ${said}` : head;
        const prev = String(b.getAttribute("title") || "").trim();
        b.setAttribute("title", prev ? `${prev} · ${line}` : line);
      }
    }
    const intent = String((step.use_case && step.use_case.intent) || "").trim();
    if (intent) b.setAttribute("data-intent", intent);
    const glanceFrom = String((step.glance && step.glance.from) || "").trim();
    if (glanceFrom) b.setAttribute("data-glance-from", glanceFrom);
    if (step.id === "decide" && String(step.reason || "").trim() === "From: unread") {
      b.setAttribute("data-from-unread", "1");
      b.setAttribute("title", tr("From: unread"));
    }
    if (step.id === "decide" && step.glance && typeof step.glance === "object") {
      const g = step.glance;
      const fff = ["form", "formless", "fix"].filter((n) => (g.fff_authored || []).includes(n));
      if (fff.length) b.setAttribute("data-fff-authored", fff.join(","));
      const who = String(g.interpreter || "").trim();
      if (who) b.setAttribute("data-interpreter", who);
      if (g.confidence === "unscored" || g.proposed) b.setAttribute("data-unscored", "1");
      if (glanceFrom && step.state !== "ready") {
        b.setAttribute("title", ["From: " + glanceFrom, ...fff.map((n) => tr(FFF_LABELS[n])), "◌"].join(" · "));
      }
    }
    if (consumeRow) {
      b.setAttribute("data-bank-consumed", "1");
      b.setAttribute("data-scope", "bank");
      b.setAttribute("data-consume-source", consumeRow.source_prefix);
      b.setAttribute("data-consume-part", consumeRow.part_type_id);
      b.setAttribute("data-consume-basis", consumeRow.basis);
      b.setAttribute("data-consume-as-of", consumeRow.as_of);
      b.setAttribute("title", asOf ? `${asOf} · ${consume}` : consume);
    }
    if (packLine) {
      b.setAttribute("data-return-pack", "1");
      b.setAttribute("data-schedule", "issue");
      const landedAs = String((step.pack && step.pack.landed_as) || "").trim();
      if (landedAs) b.setAttribute("data-landed-as", landedAs);
      const packSha = String((step.pack && step.pack.sha256) || "").trim();
      if (packSha) b.setAttribute("data-pack-sha", packSha);
      const rho = String((step.pack && step.pack.rho) || "").trim();
      if (rho) b.setAttribute("data-pack-rho", rho);
      b.setAttribute("title", asOf ? `${asOf} · ${packLine}` : packLine);
    }
    if (step.id === "open") {
      const authored = Array.isArray(step.fff_authored) ? step.fff_authored : [];
      const fff = ["form", "formless", "fix"].filter((n) => authored.includes(n));
      if (fff.length) b.setAttribute("data-fff-authored", fff.join(","));
      const source = String(step.source || "").trim();
      if (source) b.setAttribute("data-source", source);
      for (const k of ["part_source", "boq_source", "step_why", "fff_source"]) {
        const v = String(step[k] ?? "").trim();
        if (v) b.setAttribute(`data-${k.replaceAll("_", "-")}`, v);
      }
      for (const k of ["orphan", "skew"]) {
        const v = String(step[k] ?? "").trim();
        if (v) b.setAttribute(`data-${k}`, v);
      }
      const rich = step.richness && typeof step.richness === "object" ? step.richness : {};
      if (step.state === "ready" && (fff.length || step.as_of || rich.fff)) {
        const snap = [
          String(step.as_of || "").trim(),
          ...fff.map((n) => tr(FFF_LABELS[n])),
          String(rich.boq || "").trim() ? tr("BOQ") : tr("BOQ absent"),
          String(rich.parts || "").trim() ? tr("parts") : tr("parts absent"),
        ]
          .filter(Boolean)
          .join(" · ");
        b.setAttribute("data-open-snapshot", "1");
        const prev = String(b.getAttribute("title") || "").trim();
        const named = source === "mint_fixture" ? (snap ? `${snap} · mint_fixture` : "mint_fixture") : snap;
        b.setAttribute("title", consume ? prev || consume : named);
      }
    }
    b.addEventListener("click", () => {
      if (step.id !== "bind") {
        try {
          window.eventBus?.publish?.("request:open_panel", { id: _PANEL[step.id] });
        } catch {
          /* best-effort */
        }
      }
      syncVersionsArrive(doc, step.id);
      if (step.id === "bind") {
        void handleTuesdayBindClick({ document: doc, panel: doc.getElementById("bid_panel") });
      }
      if (step.id === "decide") {
        handleTuesdayDecideClick({
          document: doc,
          panel: doc.getElementById("decision_space_panel"),
        });
      }
      const sentence = railClickSentence(step, reason, consume, packLine);
      const arrive = ARRIVE_RESULT[step.id];
      if (arrive) revealArrive(doc, arrive[0], arrive[1], sentence);
      if (sentence) {
        paintTuesdayRailReceipt(doc, { stepId: step.id, sentence, asOf });
      }
      focusRailHighlight(el, step.id);
      pointFromRail(doc, step);
    });
    slot.appendChild(b);
    if (step.id === "open" && isUnreadableVersion(reason)) {
      const fixBtn = pathwayButton(String(step.fix || "Re-Process").trim() || "Re-Process", { id: "versions" }, {
        document: doc,
        onClick: () => {
          try {
            window.eventBus?.publish?.("request:open_panel", { id: "versions", source: "unreadable_snapshot_version" });
          } catch {
            /* best-effort */
          }
          syncVersionsArrive(doc, "process");
        },
      });
      fixBtn.setAttribute("data-reprocess-snapshot", "1");
      slot.appendChild(fixBtn);
    }
    if (step.pack && (step.pack.approved_items || step.pack.unresolved_exceptions)) {
      const manifestHost = doc.createElement("div");
      paintReturnPackManifest(manifestHost, step.pack, doc);
      slot.appendChild(manifestHost);
    }
    const pair = U6_RAIL.find((row) => row[1] === step.id);
    if (pair) slot.appendChild(helpMark(doc, pair[0], pair[1]));
  }
  const bindStep = steps.find((s) => s.id === "bind");
  const advance = bindStep?.state === "bound" || quoted > 0;
  focusRailHighlight(el, advance ? nextStepId : "bind");
  // K3: the MAI reading names the one next step when this bid has one.
  applyJourneyNextToRail(el);
  watchJourneyNextForRail(doc, TUESDAY_RAIL_ID);
  hookPanelHelp(doc);
  refreshArriveHeadings(doc);
  hideRailWhileLanding(doc, el);
  placeFinishScreenRows(doc);
  return el;
}

export async function refreshTuesdayRail(opts = {}) {
  const prefix = String(opts.prefix || resolveActiveBidPrefix(opts.getPrefix)).trim();
  const fetchRail = typeof opts.fetchRail === "function" ? opts.fetchRail : fetchTuesdayRail;
  let payload = { reason: "unbound", steps: [], readyCount: 0 };
  if (prefix) {
    try {
      payload = await fetchRail(prefix, opts);
    } catch {
      payload = { reason: "unread", steps: [], readyCount: 0 };
    }
  }
  const painted = paintTuesdayRail(opts.host, payload, opts);
  if (!prefix) {
    const doc = opts.document || painted?.ownerDocument;
    clearTuesdayRailReceipt(doc);
    doc?.querySelectorAll("[data-volume-placed]").forEach((node) => node.remove());
    try {
      const { paintRailArrive } = await import("./tuesday_rail_arrive_paint.js");
      const { railVolumeHost } = await import("./tuesday_rail_volume_paint.js");
      paintRailArrive(railVolumeHost(painted, { ...opts, document: doc }), "", {
        document: doc,
        arrive: {},
        payload: { reason: "unbound", steps: [] },
      });
    } catch {
      /* the receipt is already gone; the arrival line is the same sign-out */
    }
  }
  if (prefix) {
    try {
      const vol = await import("./tuesday_rail_volume_paint.js");
      await vol.paintRailCommandVolume(painted, prefix, { ...opts, payload });
      const consume = await import("./tuesday_rail_consume_paint.js");
      await consume.paintRailConsume(painted, prefix, payload, opts);
      const pack = await import("./tuesday_rail_pack_paint.js");
      await pack.paintRailPack(painted, prefix, payload, opts);
      const open = await import("./tuesday_rail_open_paint.js");
      await open.paintRailOpen(painted, payload, opts);
      const lanes = await import("./tuesday_rail_lane_paint.js");
      await lanes.paintRailLanes(painted, prefix, opts);
      const catalogJoin = await import("./tuesday_rail_catalog_join_paint.js");
      const pull = Array.isArray(payload?.steps)
        ? payload.steps.find((s) => s && s.id === "pull")
        : null;
      catalogJoin.paintPullCatalogJoin(
        painted?.querySelector?.('[data-tuesday-step="pull"]')
          || opts.document?.querySelector?.('[data-tuesday-step="pull"]'),
        pull,
      );
      const vendorEntry = await import("./vendor_entry.js");
      await vendorEntry.loadVendorPaintLeaves(
        painted?.querySelector?.('[data-tuesday-step="pull"]')
          || opts.document?.querySelector?.('[data-tuesday-step="pull"]'),
        "",
      );
    } catch {
      /* volume / consume / pack / open / lane dry are best-effort — rail still paints */
    }
  }
  return painted;
}

export function mountTuesdayRail(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) return { refresh: async () => null, el: null };
  watchLandingForRail(doc);
  const el = paintTuesdayRail(opts.host || doc.body, { readyCount: 0, steps: [] }, { document: doc });
  const refresh = () => refreshTuesdayRail({ ...opts, document: doc, host: el?.parentElement || opts.host });
  if (typeof opts.subscribe === "function") {
    opts.subscribe(() => {
      void refresh();
    });
  } else {
    try {
      bidContext.subscribe?.(() => {
        void refresh();
      });
    } catch {
      /* store optional */
    }
  }
  try {
    const bus = opts.eventBus || (typeof window !== "undefined" ? window.eventBus : null);
    for (const topic of _LIVE_TOPICS) {
      bus?.subscribe?.(topic, () => {
        void refresh();
      });
    }
  } catch {
    /* bus optional */
  }
  void refresh();
  return { refresh, el };
}
