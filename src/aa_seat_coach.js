/**
 * Assembly Architect coach remap — hop 2.
 *
 * Design Director quizzes stay one coach. Dead spotlight IDs retarget live
 * panels. RCD tip is Load draft, not a baseline-file upload. No new quiz.
 * No third coach. Leaf so design_director.js does not grow quizzes.
 *
 * Doctrine: app/docs/AA_SEAT_HYGIENE.md · ASSEMBLY_ARCHITECT_SEAT.md
 */

import { AA_SEAT_UQ } from "./aa_seat_talk.js";
import { tr } from "./i18n.js";

export const AA_DEAD_COACH_IDS = Object.freeze([
  "#rcd-window",
  "#governance-panel",
  "#release-gate",
  "#analytics-dashboard",
  "#reuse-ratio-display",
  "#fabrication-impact",
  "#step-decisions-drawer",
  "#decide-stage",
  "#issue-outputs",
  "#view-baseline",
  "#ingest-baseline",
  "#toggle_governance",
]);

export const AA_LIVE_CONTROL_MAP = Object.freeze({
  "#rcd-window": "#rcd_panel",
  "#view-baseline": "#rcd_panel",
  "#ingest-baseline": "#rcd_panel",
  "#governance-panel": "#vendor_links_panel",
  "#toggle_governance": "#vendor_links_panel",
  "#release-gate": "#manufacturing_panel",
  "#analytics-dashboard": "#manufacturing_panel",
  "#fabrication-impact": "#manufacturing_panel",
  "#reuse-ratio-display": "#components_panel",
  "#step-decisions-drawer": "#components_panel",
  "#decide-stage": "#decision_space_panel",
  "#issue-outputs": "#outputs_panel",
  "#toggle_versions": "#versions_panel",
});

export const AA_LIVE_COACH_IDS = Object.freeze([
  "#rcd_panel",
  "#vendor_links_panel",
  "#manufacturing_panel",
  "#decision_space_panel",
  "#withdraw_panel",
  "#outputs_panel",
  "#components_panel",
  "#versions_panel",
  "#bid_panel",
  "#procurement_panel",
  "#loop_monitor_panel",
  "#help_panel",
  "#vendor_catalog_panel",
]);

export const AA_RCD_LOAD_DRAFT =
  "Process notes → rcd_baseline_proposals.csv → Load draft / apply-published-proposals. Approver signs. The machine never Approves.";

export const AA_RCD_HELP =
  "The design-intent pack (RCD) is Design Intent as a draft after Process. Open the pack, Load draft from published proposals. Not a baseline-file upload. The later authored pack C·W·F is written by you. Humans Approve.";

export const AA_FEED_FIRST =
  "Pull Feed and the design-intent pack, then Process, then Open. Bind this project's library — folder labels Feed · design-intent pack · Return.";

const AA_MINT_GLANCE =
  "Ask Chat file transformer or what did this bid generate. No analytics dashboard. No FIT zeroes.";

const AA_UQ_NAMED = AA_SEAT_UQ;

const AA_PATTERN_GREEN =
  "Pattern green is a Loop Monitor state — not a reuse dashboard. Promote unlocked Formations while Feed mint continues. Never invent FIT zeroes.";

export const AA_RELEASE_HELP =
  "Approve lives on Withdraw. Soft gates warn; they do not refuse. Old Governance Go / Hold / No-go is Menu-only — not a second override token.";

export const AA_DESIGN_IMPACT_HELP =
  "Ask Chat file transformer or what did this bid generate. Outputs names CSV · STEP · envelope-DXF as of the live snapshot. No analytics dashboard. Never invent FIT zeroes.";

const AA_RFQ_PATHWAY =
  "Purchase Orders after types exist. Never invent SKUs. Vendor Links is Accept / Reject / Defer — not a storefront.";

const AA_PUBLIC_DOOR =
  "Partner drop is Vendors quarantine — not a storefront, not MyWish. Add Files is not the public door. Accept is a receipt — it does not enter a bid.";

export const AA_OUTPUTS_GLANCE =
  "Outputs names what this bid generated — never an invented file. Trust slots: measured drafts · lobby BOQ · vendor sku/price is not BOQ · STEP is not the design-intent pack.";

export const AA_WITHDRAW_HOME =
  "Approve lives on Withdraw. You still Approve — never silent Go. Old Governance Release Gate is Menu-only.";

export const AA_SCORED_HOME =
  "Scoring lives on manufacturing + the long path. Staged ◌ becomes readings — or the blocker is named. Not an analytics dashboard.";

export const AA_DECIDE_EXPLAIN =
  "Decide is Decision Space — Accept / Reject what holds the bid, with one reason. Vendor Links is in Menu after types exist. Clearance lives on Platform Command. Old Governance is Menu-only.";

export const AA_SCORED_QUIZ_OK =
  "Manufacturing + the long path. Chat file transformer. Never FIT zeroes.";

export const AA_SCORED_EXPLAIN =
  "Scoring is named on manufacturing and the long path. Chat file transformer / what did this bid generate. No analytics dashboard. Never invent FIT zeroes.";

function _remapControl(sel) {
  const key = String(sel || "");
  if (Object.prototype.hasOwnProperty.call(AA_LIVE_CONTROL_MAP, key)) {
    return AA_LIVE_CONTROL_MAP[key];
  }
  return key;
}

function _remapControls(controls) {
  if (!Array.isArray(controls)) return controls;
  return [...new Set(controls.map(_remapControl).filter(Boolean))];
}

function _rewriteTips(step) {
  const tips = Array.isArray(step.coachingTips) ? [...step.coachingTips] : [];
  const next = tips.map((tip) => {
    const t = String(tip || "");
    if (/Ingest\s*\/\s*Update baseline|ingest-baseline|baseline-file|baseline file/i.test(t)) {
      return tr(AA_RCD_LOAD_DRAFT);
    }
    if (/analytics dashboard|High reuse ratio|DFMA-optimal/i.test(t)) {
      return tr(AA_MINT_GLANCE);
    }
    return tip;
  });
  if (step.id === "dd_1_platform_purpose" && !next.some((t) => /Pull Feed/i.test(String(t)))) {
    next.unshift(tr(AA_FEED_FIRST));
  }
  if (step.id === "dd_1_platform_purpose" && !next.some((t) => /Vendors quarantine/i.test(String(t)))) {
    next.push(tr(AA_PUBLIC_DOOR));
  }
  if (step.id === "dd_1_platform_purpose" && !next.some((t) => /Outputs names/i.test(String(t)))) {
    next.push(tr(AA_OUTPUTS_GLANCE));
  }
  if (step.id === "dd_2_rcd_basics" && !next.some((t) => /Load draft/i.test(String(t)))) {
    next.push(tr(AA_RCD_LOAD_DRAFT));
  }
  if (step.id === "dd_5_design_analytics" && !next.some((t) => /file transformer/i.test(String(t)))) {
    next.push(tr(AA_MINT_GLANCE));
  }
  if (step.id === "dd_5_design_analytics" && !next.some((t) => /Pattern green/i.test(String(t)))) {
    next.push(tr(AA_PATTERN_GREEN));
  }
  if (step.id === "dd_5_design_analytics" && !next.some((t) => /Scoring lives on manufacturing/i.test(String(t)))) {
    next.push(tr(AA_SCORED_HOME));
  }
  if (step.id === "dd_3_governance_basics" && !next.some((t) => /measured drafts/i.test(String(t)))) {
    next.push(tr(AA_UQ_NAMED));
  }
  if (step.id === "dd_3_governance_basics" && !next.some((t) => /Purchase Orders/i.test(String(t)))) {
    next.push(tr(AA_RFQ_PATHWAY));
  }
  if (step.id === "dd_6_guided_run" && !next.some((t) => /Approve lives on Withdraw/i.test(String(t)))) {
    next.push(tr(AA_WITHDRAW_HOME));
  }
  step.coachingTips = next;
  if (step.id === "dd_5_design_analytics") {
    const controls = Array.isArray(step.controls) ? [...step.controls] : [];
    if (!controls.includes("#loop_monitor_panel")) controls.push("#loop_monitor_panel");
    if (!controls.includes("#manufacturing_panel")) controls.push("#manufacturing_panel");
    step.controls = controls;
  }
  if (step.id === "dd_3_governance_basics") {
    const controls = Array.isArray(step.controls) ? [...step.controls] : [];
    if (!controls.includes("#procurement_panel")) controls.push("#procurement_panel");
    step.controls = controls;
  }
  if (step.id === "dd_1_platform_purpose") {
    const controls = Array.isArray(step.controls) ? [...step.controls] : [];
    if (!controls.includes("#vendor_catalog_panel")) controls.push("#vendor_catalog_panel");
    if (!controls.includes("#outputs_panel")) controls.push("#outputs_panel");
    step.controls = controls;
  }
  if (step.id === "dd_6_guided_run") {
    const controls = Array.isArray(step.controls) ? [...step.controls] : [];
    if (!controls.includes("#withdraw_panel")) controls.push("#withdraw_panel");
    step.controls = controls;
  }
}

function _rewriteDecideQuiz(step) {
  if (step.id !== "dd_3_governance_basics") return;
  const q = Array.isArray(step.assessmentQuestions) ? step.assessmentQuestions[0] : null;
  if (!q) return;
  q.question = tr("What are the three Vendor Links decisions?");
  q.options = [
    { text: tr("Pass, fail, warning"), score: 0 },
    { text: tr("Accept, Reject, Defer"), score: 100 },
    { text: tr("Approved, pending, rejected"), score: 0 },
    { text: tr("Go, hold, no-go"), score: 0 },
  ];
  q.explanation = tr(AA_DECIDE_EXPLAIN);
}

function _rewriteScoredQuiz(step) {
  if (step.id !== "dd_5_design_analytics") return;
  const q = Array.isArray(step.assessmentQuestions) ? step.assessmentQuestions[0] : null;
  if (!q) return;
  q.question = tr("Where does the AA read scoring?");
  q.options = [
    { text: tr("Reuse-ratio meters on an analytics dashboard"), score: 0 },
    { text: tr(AA_SCORED_QUIZ_OK), score: 100 },
    { text: tr("A sixth-mission scorecard"), score: 0 },
    { text: tr("Partner win-rate meters"), score: 0 },
  ];
  q.explanation = tr(AA_SCORED_EXPLAIN);
}

/**
 * Mutate one Design Director coaching module in place. No new steps. No
 * third coach. Step ids stay so existing progress keys do not break.
 * @param {object} coaching
 * @returns {object}
 */
export function applyAaSeatCoach(coaching) {
  if (!coaching || !Array.isArray(coaching.steps)) return coaching;
  for (const step of coaching.steps) {
    step.controls = _remapControls(step.controls);
    _rewriteTips(step);
    _rewriteDecideQuiz(step);
    _rewriteScoredQuiz(step);
  }
  for (const topic of coaching.helpTopics || []) {
    if (topic.id === "dd_rcd_baseline") {
      topic.answer = tr(AA_RCD_HELP);
    }
    if (topic.id === "dd_release_gate") {
      topic.answer = tr(AA_RELEASE_HELP);
    }
    if (topic.id === "dd_design_impact") {
      topic.answer = tr(AA_DESIGN_IMPACT_HELP);
    }
  }
  for (const sc of coaching.scenarios || []) {
    if (sc.id === "scenario_dd_2") {
      sc.solution = tr(
        "Yes — Load draft from published proposals after Process. Versions stay on the project-baseline panel. The platform never approves a baseline on its own.",
      );
    }
  }
  return coaching;
}
