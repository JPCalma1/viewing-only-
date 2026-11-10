/**
 * Functionality-evaluation scorecard — the end-of-journey proof that the whole
 * orchestration actually ran.
 *
 * The integration journey walks an operator through the entire engine against
 * a connected (mock) SharePoint workspace; this module reads the live signals
 * `summary()` and grades, stage by stage, whether each beat of the loop truly
 * fired — workspace connected, files pulled, ingest landed, a snapshot opened,
 * a decision recorded, the release gate resolved, and results went back out.
 *
 * Two halves, cleanly split per guard G3:
 *   - `gradeRun(summary)` — PURE. No DOM, no bus, no clock. Maps a signals
 *     summary to `{ stages, passed, total, allClear, … }`. Unit-tested alone.
 *   - `createScorecardOverlay()` — the body-overlay renderer (hand-rolled,
 *     dependency-free, token-styled, append-to-body like the coach overlay and
 *     workspace picker), so it adds ZERO shell/drawer surface. Lazy-loaded.
 *
 * Colour language follows the semantic tokens (manual §5.1): GO = pass,
 * CHECK = an unmet optional stage, ACT = an unmet required stage.
 */

import { tr, translateAnnouncement } from "../i18n.js";
import { pathwayButton } from "../pathway_button.js";
import { doThisPathwayLabel } from "../runtime_plain_labels.js";
import { sosClimbProgress } from "../sos_climb.js";

export const SCORECARD_STYLE_ID = "luxon-scorecard-styles";

/**
 * Autocomplete pathway for a scorecard stage that is not PASS.
 * @param {string} stageId
 * @param {object} [summary]  full grade summary (for SOS climb)
 * @returns {{ id: string }|null}
 */
export function pathwayForScorecardStage(stageId, summary = null) {
  switch (String(stageId || "").trim()) {
    case "signin":
    case "connected":
      // Field incident: Chat cannot connect SharePoint. Door is Add Files.
      return { id: "bid_upload" };
    case "pulled":
    case "ingest":
      return { id: "bid_upload" };
    case "snapshot":
    case "lineage":
      return { id: "versions" };
    case "decision":
      return { id: "vendor_links" };
    case "gate":
    case "autonomy":
      return { id: "manufacturing" };
    case "out":
      return { id: "withdraw" };
    case "rcd":
      return { id: "rcd" };
    case "sos": {
      const climb = sosClimbProgress(summary?.sos || null);
      return climb.pathway || { id: "loop_monitor" };
    }
    default:
      return null;
  }
}

/** Scorecard-only Do-this copy — house nouns stay in runtime_plain_labels. */
function scorecardDoThisLabel(pathId) {
  switch (String(pathId || "").trim()) {
    case "rcd":
      return tr("Do this: Open the design-intent pack →");
    case "loop_monitor":
    case "manufacturing":
      return tr("Do this: Clear open Form · surface path · Fix work →");
    case "onm":
      return tr("Do this: Open naming cells →");
    default:
      return doThisPathwayLabel(pathId);
  }
}

/** Grade tones. */
export const STATUS = Object.freeze({ PASS: "pass", WARN: "warn", FAIL: "fail" });

// Above the coach overlay band (the scorecard shows after the coach disposes,
// but we keep it unambiguously on top of any lingering chrome).
const Z_BASE = 2147483600;

function n(v) {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

/** @param {object} sos */
function onmBridgeValue(sos) {
  const raw = sos?.onmBridge || sos?.onm_bridge || null;
  return String(raw?.value || "").trim().toLowerCase();
}

/** @param {object} sos */
function sosDetailOk(sos) {
  const label = sos.passCountLabel || `${n(sos.rungsPass)}/${n(sos.rungsTotal)}`;
  const onm = onmBridgeValue(sos);
  const base = `Interior order ${label} — upstream clear (Baseline · Parts · Pattern).`;
  if (onm === "design" || onm === "remind" || onm === "draft") {
    return `${base} Naming=${onm} — Understand → name the parts before compound STEP.`;
  }
  return onm && onm !== "named" ? `${base} Naming=${onm}.` : base;
}

/** @param {object} sos */
function sosDetailNo(sos) {
  const onm = onmBridgeValue(sos);
  const parts = sos?.rungs?.parts;
  const partsSt = String(parts?.status || "").toLowerCase();
  const pattern = sos?.rungs?.pattern_family;
  const patternSt = String(pattern?.status || "").toLowerCase();
  if (partsSt === "fail" || partsSt === "warning") {
    return (
      String(parts?.notes || "").trim() ||
      "Parts thin — write STEP-backed part_index rows (atoms for compound assemblies); vendors attach, they do not create the kit."
    );
  }
  if (patternSt === "fail" || patternSt === "warning" || patternSt === "na" || !patternSt) {
    return (
      String(pattern?.notes || "").trim() ||
      "Pattern family open — Understand → Loop Monitor before naming the parts."
    );
  }
  if (onm === "design" || onm === "remind" || onm === "draft") {
    return `Interior order not clear — Understand → name the parts (bridge=${onm}) before compound STEP.`;
  }
  if (sos && (sos.status || sos.passCountLabel || n(sos.rungsTotal) > 0)) {
    return `Interior order ${sos.passCountLabel || sos.status || "hold"} — use Next for the first failing step.`;
  }
  return "Interior order not scored this session — load a published bid (Next / Gate hydrate All-Systems-Go).";
}

/**
 * Prefer explicit summary.sos; else pull live kernel ladder (ASG hydrate).
 * @param {object|null|undefined} summary
 * @param {Window|null|undefined} win
 */
function summaryWithSos(summary, win) {
  const s = summary && typeof summary === "object" ? { ...summary } : {};
  if (s.sos && typeof s.sos === "object") return s;
  try {
    const ladder = win?.dfmaKernel?.getCurrent?.()?.sosLadder;
    if (ladder && typeof ladder === "object") s.sos = ladder;
  } catch {
    /* kernel optional */
  }
  return s;
}

/**
 * Grade a signals `summary()` into an ordered list of stage results. Required
 * stages that are unmet are FAIL (red); optional ones are WARN (amber). Pure.
 *
 * @param {object} summary - the object returned by signals `summary()`
 * @returns {{
 *   stages: Array<{id:string,label:string,status:string,detail:string,optional:boolean}>,
 *   passed:number, total:number, requiredPassed:number, requiredTotal:number,
 *   allClear:boolean
 * }}
 */
export function gradeRun(summary) {
  const s = summary && typeof summary === "object" ? summary : {};
  const ws = s.workspace && typeof s.workspace === "object" ? s.workspace : {};
  const fn =
    s.functionality && typeof s.functionality === "object"
      ? s.functionality
      : {};
  const un =
    s.understanding && typeof s.understanding === "object"
      ? s.understanding
      : {};
  const au =
    s.autonomy && typeof s.autonomy === "object" ? s.autonomy : {};
  const rcd = s.rcd && typeof s.rcd === "object" ? s.rcd : {};
  const sos = s.sos && typeof s.sos === "object" ? s.sos : {};

  const mk = (id, label, ok, optional, detailOk, detailNo) => ({
    id,
    label,
    status: ok ? STATUS.PASS : optional ? STATUS.WARN : STATUS.FAIL,
    detail: ok ? detailOk : detailNo,
    optional: !!optional,
  });

  const pulled = n(ws.filesPulled);
  const ingest = n(fn.ingest);
  const snaps = n(fn.bidContextOpens);
  const decisions = n(fn.decisions);
  const out = n(ws.filesPushed) + n(ws.downloads);

  // Document-control depth (Alt A): any of revision awareness, parts-bank
  // reuse, or a resolved send-back conflict proves the deeper lineage ran.
  const lineageBits = [];
  if (n(ws.revisionsFlagged) > 0) {
    lineageBits.push(
      `${n(ws.revisionsFlagged)} stale revision${n(ws.revisionsFlagged) === 1 ? "" : "s"} flagged`,
    );
  }
  if (n(ws.reuseHits) > 0) {
    lineageBits.push(`${n(ws.reuseHits)} parts-bank reuse`);
  }
  if (n(ws.stepReuseReady) > 0) {
    lineageBits.push(`${n(ws.stepReuseReady)} STEP ready to reuse`);
  }
  if (n(ws.conflictsResolved) > 0) {
    lineageBits.push(
      `${n(ws.conflictsResolved)} write-back conflict${n(ws.conflictsResolved) === 1 ? "" : "s"} resolved`,
    );
  }

  const stages = [
    mk(
      "signin",
      "Workspace identity",
      n(ws.sessionOpens) >= 1,
      false,
      "Signed in to your MDCC workspace.",
      "No workspace session — sign in with your @mdcc email.",
    ),
    mk(
      "connected",
      "SharePoint connected",
      ws.connected === true,
      false,
      "Connected to your document libraries.",
      "Workspace never connected.",
    ),
    mk(
      "pulled",
      "Files pulled in",
      pulled >= 1,
      false,
      `${pulled} file${pulled === 1 ? "" : "s"} pulled into the bid.`,
      "No files pulled from SharePoint.",
    ),
    mk(
      "ingest",
      "Ingest landed",
      ingest >= 1,
      false,
      `${ingest} row${ingest === 1 ? "" : "s"} reached the ingest path.`,
      "Nothing reached the ingest path.",
    ),
    mk(
      "snapshot",
      "Snapshot opened",
      snaps >= 1,
      false,
      "A bid snapshot opened (model + cost table).",
      "No snapshot was opened.",
    ),
    mk(
      "decision",
      "Decision recorded",
      decisions >= 1,
      false,
      `${decisions} proposal decision${decisions === 1 ? "" : "s"} recorded.`,
      "No proposal was decided.",
    ),
    mk(
      "gate",
      "Release gate read",
      fn.gate != null,
      false,
      `Release gate resolved to “${fn.gate}”.`,
      "Release gate never resolved.",
    ),
    mk(
      "out",
      "Sent / downloaded back",
      out >= 1,
      true,
      "Results left AEP AI (download or send-back).",
      "Nothing sent back or downloaded yet.",
    ),
    mk(
      "lineage",
      "Document control depth",
      lineageBits.length > 0,
      true,
      lineageBits.join(" · ") + ".",
      "No revision / reuse / conflict signal yet — pull a drawing or send one back.",
    ),
    mk(
      "rcd",
      "Project baseline",
      rcd.ingested === true,
      true,
      "Project baseline ingested — runtime grounded in the design-intent pack.",
      "No project baseline ingested — runtime is not grounded in a design-intent pack.",
    ),
    mk(
      "sos",
      "Interior order",
      String(sos.status || "").toLowerCase() === "pass" ||
        (n(sos.rungsPass) > 0 && n(sos.rungsPass) === n(sos.rungsTotal) && n(sos.rungsTotal) > 0),
      true,
      sosDetailOk(sos),
      sosDetailNo(sos),
    ),
    mk(
      "autonomy",
      "Runtime guidance",
      n(au.proposed) > 0,
      true,
      `Engine proposed ${n(au.proposed)} next action${n(au.proposed) === 1 ? "" : "s"}` +
        `, ${n(au.accepted)} accepted` +
        (au.acceptanceRate != null
          ? ` (${Math.round(n(au.acceptanceRate) * 100)}%).`
          : "."),
      "The runtime never proposed a next action this session.",
    ),
    mk(
      "coached",
      "Guided run completed",
      un.coachCompleted === true,
      true,
      "You finished the guided run.",
      "Guided run not completed (skipped or exited).",
    ),
  ];

  const required = stages.filter((x) => !x.optional);
  const requiredPassed = required.filter((x) => x.status === STATUS.PASS).length;
  return {
    stages,
    passed: stages.filter((x) => x.status === STATUS.PASS).length,
    total: stages.length,
    requiredPassed,
    requiredTotal: required.length,
    allClear: requiredPassed === required.length,
  };
}

/** One-line verdict for the header, derived from a grade. Pure. */
export function verdictLine(grade) {
  const g = grade || {};
  if (g.allClear) {
    return "The engine ran end to end — every core stage fired.";
  }
  const missing = g.requiredTotal - g.requiredPassed;
  return `${g.requiredPassed} of ${g.requiredTotal} core stages fired — ${missing} still to prove.`;
}

const TONE = {
  [STATUS.PASS]: {
    dot: "var(--lux-go, #5ec06d)",
    fg: "var(--lux-go-fg, #b7f0d2)",
    mark: "\u2713",
  },
  [STATUS.WARN]: {
    dot: "var(--lux-check, #c9a227)",
    fg: "var(--lux-check-fg, #ffe08a)",
    mark: "\u2013",
  },
  [STATUS.FAIL]: {
    dot: "var(--lux-act, #cc5555)",
    fg: "var(--lux-act-fg, #ffb4b4)",
    mark: "\u2715",
  },
};

const SCORECARD_CSS = `.luxon-sc-backdrop{position:fixed;inset:0;background:rgba(8,10,14,.6);z-index:${Z_BASE};display:flex;align-items:center;justify-content:center;padding:24px}.luxon-sc-dialog{box-sizing:border-box;width:min(560px,calc(100vw - 32px));max-height:min(86vh,760px);display:flex;flex-direction:column;background:var(--lux-surface-raised,#1f232b);color:var(--lux-text,#e8eaed);border:1px solid var(--lux-border,#3a3f48);border-radius:12px;box-shadow:0 18px 48px rgba(0,0,0,.6);z-index:${Z_BASE + 1};font:13px/1.5 sans-serif;overflow:hidden}.luxon-sc-head{padding:16px 18px 12px;border-bottom:1px solid var(--lux-border,#3a3f48)}.luxon-sc-arrive{font-size:var(--lux-fs-md, 1rem);font-weight:700;margin:0 0 6px;line-height:1.35}.luxon-sc-title{font-size:var(--lux-fs-md, 1rem);font-weight:700;margin:0 0 3px}.luxon-sc-q4{margin:8px 0 0;color:var(--lux-text-2,#b9c1cc);font-size:var(--lux-fs-xs, 0.8rem)}.luxon-sc-sub{margin:0;color:var(--lux-text-2,#b9c1cc);font-size:var(--lux-fs-xs, 0.8rem)}.luxon-sc-score{display:inline-flex;align-items:baseline;gap:6px;margin-top:10px;font-weight:700}.luxon-sc-score b{font-size:20px}.luxon-sc-list{list-style:none;margin:0;padding:8px 10px;overflow:auto}.luxon-sc-item{display:flex;align-items:flex-start;gap:11px;padding:9px 8px;border-radius:8px}.luxon-sc-item+.luxon-sc-item{border-top:1px solid var(--lux-border-subtle,#2a2e36)}.luxon-sc-dot{flex:0 0 auto;width:20px;height:20px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:var(--lux-fs-xs, 0.8rem);font-weight:800;color:#0b0d11;margin-top:1px}.luxon-sc-text{flex:1 1 auto;min-width:0}.luxon-sc-label{font-weight:650}.luxon-sc-detail{color:var(--lux-text-muted,#9aa0a6);font-size:var(--lux-fs-xs, 0.8rem)}.luxon-sc-foot{padding:11px 18px 14px;border-top:1px solid var(--lux-border,#3a3f48);display:flex;align-items:center;gap:10px}.luxon-sc-foot__spacer{flex:1 1 auto}.luxon-sc-btn{appearance:none;border:1px solid transparent;border-radius:7px;padding:7px 15px;font:inherit;font-weight:600;cursor:pointer;background:var(--lux-move-strong,#2c5fb8);color:var(--lux-move-on,#fff)}.luxon-sc-btn:hover{background:var(--lux-move-strong-hover,#3771d6)}.luxon-sc-btn:focus-visible{outline:2px solid var(--lux-focus,#4a90e2);outline-offset:2px}`;

/**
 * Create the scorecard overlay controller. `show(summary)` grades and renders;
 * `close()` hides; `dispose()` tears down. Append-to-body, no shell surface.
 *
 * @param {{doc?: Document, win?: Window}} [opts]
 */
export function createScorecardOverlay(opts = {}) {
  const doc = opts.doc || (typeof document !== "undefined" ? document : null);
  const win = opts.win || (typeof window !== "undefined" ? window : null);

  let root = null;
  let onKey = null;

  function ensureStyle() {
    if (!doc || doc.getElementById(SCORECARD_STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = SCORECARD_STYLE_ID;
    style.textContent = SCORECARD_CSS;
    (doc.head || doc.documentElement).appendChild(style);
  }

  function close() {
    if (onKey && win && win.removeEventListener) {
      win.removeEventListener("keydown", onKey, true);
    }
    onKey = null;
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
  }

  function show(summary) {
    if (!doc) return null;
    close();
    ensureStyle();
    const enriched = summaryWithSos(summary, win);
    const grade = gradeRun(enriched);

    root = doc.createElement("div");
    root.className = "luxon-sc-backdrop";
    root.setAttribute("data-luxon-scorecard", "1");

    const dialog = doc.createElement("div");
    dialog.className = "luxon-sc-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", tr("Functionality evaluation"));

    const head = doc.createElement("div");
    head.className = "luxon-sc-head";
    const arrive = doc.createElement("h2");
    arrive.className = "luxon-sc-arrive";
    arrive.textContent = tr(
      "Arrive — this screen is not a bid — what fired on the guided run.",
    );
    const title = doc.createElement("p");
    title.className = "luxon-sc-title";
    title.textContent = tr("Functionality evaluation");
    const sub = doc.createElement("p");
    sub.className = "luxon-sc-sub";
    sub.textContent = translateAnnouncement(verdictLine(grade));
    const result = doc.createElement("p");
    result.className = "luxon-sc-q4";
    result.setAttribute("data-role", "scorecard-q4");
    result.textContent = tr("You are being sent to the guided run.");
    const score = doc.createElement("div");
    score.className = "luxon-sc-score";
    const big = doc.createElement("b");
    big.textContent = `${grade.passed}/${grade.total}`;
    const scoreLabel = doc.createElement("span");
    scoreLabel.textContent = tr("checks passed");
    score.append(big, scoreLabel);
    head.append(arrive, title, sub, result, score);

    const list = doc.createElement("ul");
    list.className = "luxon-sc-list";
    for (const st of grade.stages) {
      const tone = TONE[st.status] || TONE[STATUS.WARN];
      const li = doc.createElement("li");
      li.className = "luxon-sc-item";
      li.setAttribute("data-stage", st.id);
      li.setAttribute("data-status", st.status);

      const dot = doc.createElement("span");
      dot.className = "luxon-sc-dot";
      dot.style.background = tone.dot;
      dot.textContent = tone.mark;
      dot.setAttribute("aria-hidden", "true");

      const text = doc.createElement("div");
      text.className = "luxon-sc-text";
      const label = doc.createElement("div");
      label.className = "luxon-sc-label";
      label.style.color = tone.fg;
      label.textContent = tr(st.label) + (st.optional ? ` ${tr("(optional)")}` : "");
      const detail = doc.createElement("div");
      detail.className = "luxon-sc-detail";
      detail.textContent = translateAnnouncement(st.detail);
      text.append(label, detail);
      // Autocomplete seal: every non-pass stage carries Do this → panel.
      if (st.status !== STATUS.PASS) {
        const path = pathwayForScorecardStage(st.id, enriched);
        if (path?.id) {
          text.appendChild(
            pathwayButton(scorecardDoThisLabel(path.id), path, { document: doc }),
          );
        }
      }

      li.append(dot, text);
      list.appendChild(li);
    }

    const foot = doc.createElement("div");
    foot.className = "luxon-sc-foot";
    const note = doc.createElement("span");
    note.className = "luxon-sc-sub";
    note.textContent = tr(
      "Employee SharePoint is live when you sign in with Microsoft. Practice files only when unsigned.",
    );
    const spacer = doc.createElement("span");
    spacer.className = "luxon-sc-foot__spacer";
    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "luxon-sc-btn";
    closeBtn.setAttribute("data-luxon-highlight", "1");
    closeBtn.textContent = tr("Next");
    closeBtn.addEventListener("click", close);
    foot.append(note, spacer, closeBtn);

    dialog.append(head, list, foot);
    root.appendChild(dialog);
    // Click the dim (outside the dialog) to dismiss.
    root.addEventListener("click", (e) => {
      if (e.target === root) close();
    });
    (doc.body || doc.documentElement).appendChild(root);

    onKey = (e) => {
      if (e.key === "Escape") close();
    };
    if (win && win.addEventListener) win.addEventListener("keydown", onKey, true);

    try {
      closeBtn.focus();
    } catch {
      /* focus is best-effort */
    }
    return grade;
  }

  return { show, close, dispose: close, isOpen: () => !!root };
}

export default {
  gradeRun,
  verdictLine,
  createScorecardOverlay,
  pathwayForScorecardStage,
  STATUS,
  SCORECARD_STYLE_ID,
};
