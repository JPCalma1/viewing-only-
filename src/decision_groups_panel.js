// Group dynamics in Decide: a SharePoint file's values are decided together.
//
// Field finding 2026-10-13: Process makes one row per value read, Return waits while any row is
// proposed, and each row took four steps — a real bid (1,839 rows) could never reach Return.
// The rows now name the file they were read from. This strip lists each file's group (its
// SharePoint folder, who made and last changed it) and lets a person Validate or Reject the
// whole group with one reason. The gateway moves each row through the same transition route,
// so every row still records who and when. The server stays the authority on who may decide.

import * as eventBus from "./event_bus.js";
import { broadcastBidMutation, ensureWindowSync } from "./multi_window_sync.js";
import { normalizeDecisionGroupsPayload } from "./gateway_viewer_payload.js";
import { paintProductionHandoff } from "./mai_handoff_face.js";
import { installMaiFaceStyles } from "./mai_faces_styles.js";
import { paintReuseRecommendation } from "./mai_reuse_face.js";
import { paintRevisionPairs } from "./mai_revision_pairs_face.js";
import { paintPricedBoq } from "./mai_priced_boq_face.js";
import {
  nextSequentialMaiStep,
  normalizeMaiStep,
  openMaiStepDoor,
  panelForMaiStep,
  readMaiSteps,
  upcomingSequentialMaiSteps,
} from "./mai_step_read.js";
import { pinToGlmCopilot } from "./panes_glm_context.js";
import { pathwayButton } from "./pathway_button.js";
import { paintPdfBoqAssemblyCard } from "./pdf_boq_assembly_card.js";
import { fffGateReason, fffReasonPreconditions, focusOpenFffRows } from "./release_gate_fff_reason.js";
import { dfmaGate, dfmaState } from "./state/stores.js";
import { tr } from "./i18n.js";
import { isBidBoundPrefix, ownerPrefix } from "./bid_prefix.js";

function line(doc, cls, text) {
  const div = doc.createElement("div");
  div.className = cls;
  div.textContent = text;
  return div;
}

export async function fetchDecisionGroups(fetcher, prefix) {
  if (!isBidBoundPrefix(prefix)) return null;
  const r = await fetcher(`/v1/decision-space/groups?prefix=${encodeURIComponent(ownerPrefix(prefix))}`);
  if (r && r.status === 504) return { timeout504: true, groups: [] };
  if (!r || !r.ok) return null;
  const body = normalizeDecisionGroupsPayload(await r.json().catch(() => null));
  return Array.isArray(body?.groups) ? body : null;
}

/**
 * Sprint 4: link `Gate: No-go · SOS 0/1` and `Release gate reading: fail · reuse`
 * to the exact unmet preconditions (`document_control`, `step_leaf_minting`, `boq_derivation`)
 * with pathway descriptors. T7: when the bid's FFF rows judge the gate (`fff` = the groups
 * payload's `release_gate_fff`), the exact open-row reason (or Go) replaces the generic list.
 */
export function releaseGatePreconditions(state = {}, fff = null) {
  const fffReason = fffGateReason(fff);
  if (fffReason) return fffReasonPreconditions(fffReason);
  const s = state && typeof state === "object" ? state : {};
  const rg = s.releaseGate && typeof s.releaseGate === "object" ? s.releaseGate : s;
  const gateStatus = String(rg.status || s.gate || "").trim().toLowerCase();
  const sos = s.sosLadder && typeof s.sosLadder === "object" ? s.sosLadder : null;
  let sosPassLabel = "";
  if (sos) {
    if (sos.passCountLabel && sos.passCountLabel !== "—") sosPassLabel = String(sos.passCountLabel);
    else if (sos.rungsPass != null && sos.rungsTotal != null) sosPassLabel = `${sos.rungsPass}/${sos.rungsTotal}`;
  }
  const sosFail = Boolean(
    sos &&
      (String(sos.status || "").toLowerCase() === "fail" ||
        sos.rungsPass === 0 ||
        (sosPassLabel.startsWith("0/") && sosPassLabel.length > 2)),
  );
  const isNoGo = ["fail", "no-go", "blocked"].includes(gateStatus) || sosFail;
  if (!isNoGo) {
    return { blocked: false, reading: "", items: [] };
  }
  const reading = sosPassLabel
    ? `${tr("Gate: No-go · SOS")} ${sosPassLabel} · ${tr("Release gate reading: fail · reuse")}`
    : tr("Release gate reading: fail · reuse");
  const items = [
    {
      code: "document_control",
      panelId: "document_control",
      label: tr("Unconfirmed document_control rows"),
      buttonLabel: tr("Open Document Control →"),
    },
    {
      code: "step_leaf_minting",
      panelId: "step_library",
      label: tr("Unminted STEP leaves"),
      buttonLabel: tr("Open STEP library →"),
    },
    {
      code: "boq_derivation",
      panelId: "boq",
      label: tr("Missing BOQ derivation rows"),
      buttonLabel: tr("Open BOQ & Scope →"),
    },
    {
      code: "withdraw",
      panelId: "withdraw",
      label: tr("Release gate No-go — Approve in Withdraw"),
      buttonLabel: tr("Open Withdraw to Approve →"),
    },
  ];
  return { blocked: true, reading, items };
}

/** Live gate for Decide. The frozen Decision Space caller does not pass `ctx.releaseGate`. */
export function resolveDecideReleaseGate(ctx = {}) {
  return (
    ctx.releaseGate ||
    dfmaState.get?.() ||
    (dfmaGate.get?.() ? { gate: dfmaGate.get() } : null)
  );
}

export function paintReleaseGatePreconditions(body, ctx = {}) {
  const doc = ctx.doc || body.ownerDocument;
  const pre = releaseGatePreconditions(ctx.releaseGate || {}, ctx.releaseGateFff);
  if (!pre.blocked && !pre.go) return null;
  const wrap = doc.createElement("div");
  wrap.className = "ds-release-preconditions vlink-why";
  wrap.setAttribute("data-release-gate-preconditions", pre.items.map((i) => i.code).join(","));
  if (pre.fff) wrap.setAttribute("data-release-gate-fff", pre.fff);
  wrap.appendChild(line(doc, "step-dec-summary", pre.reading));
  const openPanel =
    typeof ctx.openPanel === "function"
      ? ctx.openPanel
      : (target) => {
          if (typeof window !== "undefined" && window.eventBus?.publish) {
            window.eventBus.publish("request:open_panel", target);
          }
        };
  for (const item of pre.items) {
    const row = doc.createElement("div");
    row.className = "ds-precondition-row";
    if (item.label) row.appendChild(line(doc, "vlink-why", item.label));
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "confirm";
    btn.textContent = item.buttonLabel;
    btn.setAttribute("data-precondition-pathway", item.panelId);
    btn.addEventListener("click", () =>
      item.code === "fff_open_rows" ? focusOpenFffRows(body, openPanel) : openPanel({ id: item.panelId }),
    );
    row.appendChild(btn);
    wrap.appendChild(row);
  }
  if (ctx.prepend) body.insertBefore(wrap, body.firstChild);
  else body.appendChild(wrap);
  return wrap;
}

function paint504Fallback(strip, ctx, doc) {
  strip.setAttribute("data-ds-504-fallback", "1");
  const snap = ctx.snapshotSummary && typeof ctx.snapshotSummary === "object" ? ctx.snapshotSummary : {};
  const runId = String(snap.computeRunId || snap.runId || "").trim();
  const bits = [];
  if (Number.isFinite(Number(snap.drawingCount))) bits.push(`${Number(snap.drawingCount)} ${tr("drawings")}`);
  if (Number.isFinite(Number(snap.boqRowCount))) bits.push(`${Number(snap.boqRowCount)} ${tr("BOQ rows")}`);
  const snapLine = [runId, bits.join(" · ")].filter(Boolean).join(" — ");
  const msg = snapLine
    ? `${tr("Decision Space timed out (504) — your place is kept")}: ${snapLine}`
    : tr("Decision Space timed out (504) — your place is kept.");
  strip.appendChild(line(doc, "vlink-why", msg));
  const retryBtn = doc.createElement("button");
  retryBtn.type = "button";
  retryBtn.className = "confirm";
  retryBtn.textContent = tr("Retry Decision Space →");
  retryBtn.setAttribute("data-ds-retry", "1");
  retryBtn.addEventListener("click", () => {
    const fn = ctx.onRetry || ctx.onDone;
    if (typeof fn === "function") fn();
  });
  strip.appendChild(retryBtn);
  return strip;
}

export async function decideDecisionGroup(fetcher, prefix, group, toState, reason) {
  const r = await fetcher(`/v1/decision-space/groups/decide?prefix=${encodeURIComponent(prefix)}`, {
    method: "POST",
    body: JSON.stringify({ group, to_state: toState, override_notes: reason }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, detail: String(body?.detail || `HTTP ${r.status}`) };
  broadcastBidMutation(prefix, "decision_group");
  return { ok: true, decided: (body.decided || []).length, refused: body.refused || [] };
}

/** One sentence for a group: "A-803.pdf · Feed/Doors · Allen (last change) — 42 to decide of 42". */
export function groupSentence(g) {
  const name = g.group ? g.file || g.group : tr("Rows that name no file");
  const parts = [name];
  if (g.folder) parts.push(g.folder);
  if (g.author_line) parts.push(g.author_line);
  return `${parts.join(" · ")} — ${g.open} ${tr("to decide of")} ${g.total}`;
}

/**
 * Paint the groups strip above the row list. `ctx`: { doc, fetcher, prefix, canDecide, setStatus, onDone, ask }.
 * `ask(message)` returns the reason or "" (window.prompt in the app).
 */
const STEP_WORDS = {
  bind: "Bind", pull: "Pull", process: "Process", decide: "Decide", issue: "Issue", return: "Return",
  fcd: "FCD", price: "Price", source: "Source", hand_off: "Hand-off", learn: "Learn",
};

/** "Journey: ✓ Bind · ✓ Pull · … · — Price · ? FCD" — reached ✓, not reached —, unread ?. Never invented. */
export function journeyLine(steps) {
  const mark = { reached: "✓", not_reached: "—", unread: "?" };
  const rows = (Array.isArray(steps) ? steps : []).map(normalizeMaiStep).filter(Boolean);
  return `${tr("Journey")}: ${rows.map((s) => `${mark[s.state] || "?"} ${tr(STEP_WORDS[s.step] || s.step)}`).join(" · ")}`;
}

const MAI_SCROLL_FACE = {
  price: ".ds-mai-priced-boq",
  hand_off: ".ds-mai-handoff",
  learn: ".ds-mai-reuse",
  decide: ".ds-groups",
};

function nextUnreachedMaiStep(steps) {
  return nextSequentialMaiStep(steps);
}

function clearMaiNextTrail(holder) {
  let node = holder.nextElementSibling;
  while (node && (node.hasAttribute("data-mai-next-action") || node.getAttribute("data-mai-step-state") === "upcoming")) {
    const next = node.nextElementSibling;
    node.remove();
    node = next;
  }
}

function activateMaiNext(holder, nextStep, doc) {
  const sel = MAI_SCROLL_FACE[nextStep];
  const root = holder.parentElement || doc;
  const target = sel && root?.querySelector ? root.querySelector(sel) : null;
  if (target) {
    try {
      target.scrollIntoView({ block: "nearest" });
    } catch {
      /* scrollIntoView is best-effort */
    }
    target.setAttribute("data-luxon-highlight", "1");
    return;
  }
  const bus = doc.defaultView?.eventBus || eventBus;
  openMaiStepDoor(nextStep, (topic, payload) => bus.publish?.(topic, payload));
}

function syncMaiNextAction(holder, steps, doc) {
  clearMaiNextTrail(holder);
  const nextStep = nextUnreachedMaiStep(steps);
  const later = upcomingSequentialMaiSteps(steps, nextStep);
  if (later.length) holder.setAttribute("data-mai-upcoming", later.map((row) => row.step).join(","));
  else holder.removeAttribute("data-mai-upcoming");
  if (!nextStep) {
    holder.removeAttribute("data-mai-next-step");
    return;
  }
  const door = panelForMaiStep(nextStep);
  if (!door) {
    holder.removeAttribute("data-mai-next-step");
    return;
  }
  holder.setAttribute("data-mai-next-step", nextStep);
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "ds-mai-next-action";
  button.setAttribute("data-mai-next-action", nextStep);
  button.textContent = tr(door.label);
  button.addEventListener("click", () => activateMaiNext(holder, nextStep, doc));
  holder.insertAdjacentElement("afterend", button);
  let after = button;
  for (const row of later) {
    const pill = doc.createElement("span");
    pill.setAttribute("data-mai-step-state", "upcoming");
    pill.textContent = tr(STEP_WORDS[row.step] || row.step);
    after.insertAdjacentElement("afterend", pill);
    after = pill;
  }
}

async function paintJourney(body, ctx, doc) {
  let holder = typeof body.querySelector === "function" ? body.querySelector(".ds-mai-journey") : null;
  if (!holder) {
    holder = doc.createElement("div");
    holder.className = "vlink-why ds-mai-journey";
    body.appendChild(holder);
  }
  const r =
    ctx.prefix && isBidBoundPrefix(ctx.prefix)
      ? await ctx.fetcher(`/v1/decision-space/mai-steps?prefix=${encodeURIComponent(ownerPrefix(ctx.prefix))}`).catch(() => null)
      : null;
  const data = r && r.ok ? await r.json().catch(() => null) : null;
  const payload = readMaiSteps(data);
  if (!payload) {
    clearMaiNextTrail(holder);
    holder.remove();
    return;
  }
  holder.textContent = journeyLine(payload.steps);
  holder.setAttribute(
    "data-mai-journey",
    payload.steps.filter((s) => s.state === "reached").map((s) => s.step).join(","),
  );
  syncMaiNextAction(holder, payload.steps, doc);
}

let _pendingGroupFocus = "";
let _focusUnsub = () => {};

export function focusDecisionGroup(root, groupName) {
  if (!root || typeof root.querySelectorAll !== "function") return false;
  const want = String(groupName || "").trim();
  if (!want) return false;
  const rows = [...root.querySelectorAll("[data-decision-group]")];
  const target =
    rows.find((el) => el.getAttribute("data-decision-group") === want) ||
    (!want.includes("/")
      ? rows.find((el) => (String(el.getAttribute("data-decision-group") || "").split("/").pop() || "") === want)
      : null);
  if (!target) return false;
  for (const el of rows) {
    if (el === target) el.setAttribute("data-decision-group-focused", "1");
    else el.removeAttribute("data-decision-group-focused");
  }
  if (typeof target.scrollIntoView === "function") {
    try {
      target.scrollIntoView({ block: "nearest" });
    } catch {
      /* scrollIntoView is best-effort */
    }
  }
  return true;
}

function _onOpenDecisionPanel(payload) {
  if (String(payload?.id || payload?.panel || "") !== "decision_space") return;
  const want = String(payload?.group || "").trim();
  if (!want) return;
  _pendingGroupFocus = want;
  if (typeof document !== "undefined") {
    focusDecisionGroup(document, _pendingGroupFocus);
  }
}

function _bindGroupFocus() {
  _focusUnsub();
  _focusUnsub = eventBus.subscribe("request:open_panel", _onOpenDecisionPanel);
}

_bindGroupFocus();

const OWNED_STRIPS = [
  ".ds-release-preconditions",
  ".ds-mai-journey",
  "[data-mai-next-action]",
  "[data-mai-step-state='upcoming']",
  ".ds-groups",
  "[data-decided-file-groups]",
  ".ds-mai-priced-boq",
  ".ds-mai-handoff",
  ".ds-mai-revision-pairs",
  ".ds-mai-reuse",
].join(", ");

function currentMount(body, renderId) {
  const appendChild = body.appendChild.bind(body);
  return new Proxy(body, {
    get(target, prop) {
      if (prop === "appendChild") {
        return (node) => (target._luxonMaiRenderId === renderId ? appendChild(node) : node);
      }
      const value = target[prop];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export async function paintDecisionGroups(body, ctx) {
  _bindGroupFocus();
  const doc = ctx.doc || body.ownerDocument;
  installMaiFaceStyles(doc);
  const renderId = (Number(body._luxonMaiRenderId) || 0) + 1;
  body._luxonMaiRenderId = renderId;
  for (const el of [...body.querySelectorAll(OWNED_STRIPS)]) el.remove();
  const mount = currentMount(body, renderId);
  const subCtx = {
    ...ctx,
    onDone: async () => {
      await paintJourney(mount, ctx, doc);
      await ctx.onDone?.();
    },
  };
  const releaseGate = resolveDecideReleaseGate(ctx);
  if (releaseGate) {
    paintReleaseGatePreconditions(mount, { ...ctx, doc, releaseGate });
  }
  const journey = paintJourney(mount, ctx, doc);
  const seen = {};
  const strip = await paintGroupStrip(mount, { ...subCtx, seen }, doc);
  await journey;
  if (body._luxonMaiRenderId !== renderId) return null;
  const releaseGateFff = seen.data?.release_gate_fff;
  if (fffGateReason(releaseGateFff)) {
    for (const el of [...body.querySelectorAll(".ds-release-preconditions")]) el.remove();
    paintReleaseGatePreconditions(body, { ...ctx, doc, releaseGate: releaseGate || {}, releaseGateFff, prepend: true });
  }
  await paintPricedBoq(mount, subCtx);
  if (body._luxonMaiRenderId !== renderId) return null;
  await paintProductionHandoff(mount, subCtx);
  if (body._luxonMaiRenderId !== renderId) return null;
  await paintRevisionPairs(mount, subCtx);
  if (body._luxonMaiRenderId !== renderId) return null;
  await paintReuseRecommendation(mount, subCtx);
  return body._luxonMaiRenderId === renderId ? strip : null;
}

async function paintGroupStrip(body, ctx, doc) {
  // Hold the place above the rows now; the groups arrive after the list is painted.
  const strip = doc.createElement("div");
  strip.className = "ds-groups";
  body.appendChild(strip);
  const data = ctx.prefix ? await fetchDecisionGroups(ctx.fetcher, ctx.prefix).catch(() => null) : null;
  if (ctx.seen) ctx.seen.data = data;
  if (data?.timeout504) {
    return paint504Fallback(strip, ctx, doc);
  }
  const allGroups = Array.isArray(data?.groups) ? data.groups : [];
  const groups = allGroups.filter((g) => g.open > 0);
  const decidedGroups = allGroups.filter(
    (g) => g.open === 0 && (Number(g.states?.validated) || 0) > 0 && String(g.group || "").trim(),
  );
  if (!groups.length && !decidedGroups.length) {
    strip.remove();
    return null;
  }
  if (groups.length) {
    strip.setAttribute("data-decision-groups", String(groups.length));
    strip.appendChild(line(doc, "step-dec-summary", `${tr("Decide by SharePoint file")}: ${data.open} ${tr("rows to decide in")} ${groups.length} ${tr("files")}`));
  }
  for (const g of groups) {
    const row = doc.createElement("div");
    row.className = "ds-group";
    row.setAttribute("data-decision-group", g.group);
    row.appendChild(line(doc, "vlink-why", groupSentence(g)));
    for (const assembly of Array.isArray(g.assemblies) ? g.assemblies : []) {
      paintPdfBoqAssemblyCard(row, assembly, doc);
    }
    if (g.group) {
      const doors = doc.createElement("div");
      doors.setAttribute("data-decision-group-doors", "1");
      const filesBtn = pathwayButton(tr("Open Files →"), { id: "files", filename: g.group }, { quiet: true, document: doc });
      filesBtn.setAttribute("data-decision-group-files", g.group);
      const askBtn = doc.createElement("button");
      askBtn.type = "button";
      askBtn.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
      askBtn.setAttribute("data-decision-group-ask", g.group);
      askBtn.textContent = tr("Ask Co-Pilot →");
      askBtn.addEventListener("click", () => {
        pinToGlmCopilot(
          {
            card: {
              kind: "document_control_review",
              title: g.file || g.group,
              count: g.open,
              targetIds: [g.group],
              panelId: "decision_space",
            },
          },
          doc,
        );
      });
      doors.append(filesBtn, askBtn);
      row.appendChild(doors);
    }
    if (ctx.canDecide && g.group) {
      for (const [toState, label] of [["validated", "Validate all"], ["rejected", "Reject all"]]) {
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.className = toState === "validated" ? "confirm" : "waive";
        btn.textContent = `${tr(label)} ${g.open}`;
        btn.setAttribute("data-decision-group-action", toState);
        btn.addEventListener("click", async () => {
          const reason = String(ctx.ask(`${tr(label)} ${g.open} — ${g.file}. ${tr("Type one reason — it is kept on every row in this file")}:`) || "").trim();
          if (!reason) {
            ctx.setStatus(tr("Nothing decided — type a reason first."), "info");
            return;
          }
          // One batch transition per file group at a time: a rapid second click
          // on the group's other action must not post a competing decide.
          const actions = [...row.querySelectorAll("[data-decision-group-action]")];
          for (const control of actions) control.disabled = true;
          ctx.setStatus(`${tr(label)} ${g.open}…`);
          const res = await decideDecisionGroup(ctx.fetcher, ctx.prefix, g.group, toState, reason);
          if (!res.ok) {
            for (const control of actions) control.disabled = false;
            ctx.setStatus(`${tr(label)}: ${res.detail}`, "error");
            return;
          }
          const left = res.refused.length ? ` ${res.refused.length} ${tr("could not be decided; open them below")}.` : "";
          ctx.setStatus(`${res.decided} ${tr("rows decided for")} ${g.file}.${left}`, res.refused.length ? "info" : "ok");
          await ctx.onDone?.();
        });
        row.appendChild(btn);
      }
    } else if (!g.group) {
      row.appendChild(line(doc, "vlink-why", tr("These rows name no file. Decide them one by one below.")));
    }
    strip.appendChild(row);
  }
  if (decidedGroups.length) {
    const decidedWrap = doc.createElement("div");
    decidedWrap.className = "ds-decided-groups vlink-why";
    decidedWrap.setAttribute("data-decided-file-groups", String(decidedGroups.length));
    decidedWrap.appendChild(
      line(doc, "step-dec-summary", `${tr("Validated file groups ready to issue")}: ${decidedGroups.length}`),
    );
    for (const g of decidedGroups) {
      const drow = doc.createElement("div");
      drow.className = "ds-group";
      drow.setAttribute("data-decided-group", g.group);
      drow.appendChild(
        line(doc, "vlink-why", `${g.file || g.group} — ${Number(g.states?.validated) || 0} ${tr("validated")}`),
      );
      if (ctx.canOperate || ctx.canDecide) {
        const issueBtn = doc.createElement("button");
        issueBtn.type = "button";
        issueBtn.className = "confirm";
        issueBtn.setAttribute("data-decision-group-issue", g.group);
        issueBtn.textContent = tr("Issue scoped pack →");
        issueBtn.addEventListener("click", async () => {
          issueBtn.disabled = true;
          const scopeType = /\.(xlsx|xls|csv)$/i.test(g.group) ? "boq_trade" : "revision_set";
          try {
            const r = await ctx.fetcher("/v1/deliverables", {
              method: "POST",
              headers: { "Idempotency-Key": `scoped-pack:${ctx.prefix}:${g.group}` },
              body: JSON.stringify({
                key_prefix: ctx.prefix,
                scope: { type: scopeType, filters: { file_group: g.group } },
              }),
            });
            const bodyJson = r && r.ok ? await r.json().catch(() => ({})) : {};
            if (!r || !r.ok) {
              issueBtn.disabled = false;
              ctx.setStatus?.(bodyJson?.detail || `HTTP ${r?.status || 0}`, "error");
              return;
            }
            ctx.setStatus?.(`${tr("Scoped pack draft created for")} ${g.file || g.group}.`, "ok");
            const openPayload = {
              id: "withdraw",
              deliverableId: bodyJson?.deliverable_id || "",
              file_group: g.group,
            };
            if (typeof window !== "undefined" && window.eventBus?.publish) {
              window.eventBus.publish("request:open_panel", openPayload);
            } else {
              eventBus.publish("request:open_panel", openPayload);
            }
          } catch (err) {
            issueBtn.disabled = false;
            ctx.setStatus?.(String(err?.message || err), "error");
          }
        });
        drow.appendChild(issueBtn);
      }
      decidedWrap.appendChild(drow);
    }
    strip.appendChild(decidedWrap);
  }
  const wantFocus = String(ctx.focusGroup || _pendingGroupFocus || "").trim();
  if (wantFocus && focusDecisionGroup(strip, wantFocus)) {
    _pendingGroupFocus = "";
  }
  return strip;
}

ensureWindowSync();
