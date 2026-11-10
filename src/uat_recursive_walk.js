/**
 * UAT Recursive Agent — operator walks as data (UAT_RECURSIVE_AGENT.md).
 * Maps SharePoint Feed → Process → RCD¹ draft → FFF enlarge → Decide →
 * Return onto the five frozen missions. Not a sixth mission. Verdicts
 * come from mission_walk_baseline.json — this module never invents green.
 */
import { MISSION_DOD, MISSION_IDS } from "./mission_dod.js";

/** Sealed: what this kernel is — and is not. */
export const UAT_RECURSIVE_FACE =
  "Operator walks are the same five missions named the way a first-week human moves — SharePoint Feed → Process → RCD¹ draft → Feed · Formations · Detail → Decide → Return. Self-correct against the committed mission-walk baseline: silent fails, honest_block is dirt not a lie, gifting cleared is invented green. Never a sixth mission.";

/**
 * @typedef {{ id: string, label: string, mission: string,
 *   steps: ReadonlyArray<string>, seals: ReadonlyArray<string> }} OperatorWalk
 */

/** Six operator names, five missions. W2 deepens take_shape/rcd; W3 is the hop. */
export const OPERATOR_WALKS = Object.freeze([
  Object.freeze({
    id: "W0",
    label: "Arrive",
    mission: "arrive",
    steps: Object.freeze(["door", "open_bid"]),
    seals: Object.freeze([]),
  }),
  Object.freeze({
    id: "W1",
    label: "SharePoint Feed",
    mission: "evidence_in",
    steps: Object.freeze(["land", "public_door", "outputs", "scored"]),
    seals: Object.freeze(["WORKSPACE_FEED_FACE", "ORG_SHAREPOINT_DEMARCATION_FACE"]),
  }),
  Object.freeze({
    id: "W2",
    label: "RCD load",
    mission: "take_shape",
    steps: Object.freeze(["rcd"]),
    seals: Object.freeze(["RCD_BID_PM_FACE"]),
  }),
  Object.freeze({
    id: "W3",
    label: "Take shape + enlarge",
    mission: "take_shape",
    steps: Object.freeze(["parts", "pattern", "rcd"]),
    seals: Object.freeze([
      "FFF_DEPTH_UNLOCK_FACE",
      "CONSTRUCTION_UNLOCK_FACE",
      "AS_BUILT_RICH_FACE",
    ]),
  }),
  Object.freeze({
    id: "W4",
    label: "Decide",
    mission: "decide",
    steps: Object.freeze(["proposals", "vendors", "rfq"]),
    seals: Object.freeze([]),
  }),
  Object.freeze({
    id: "W5",
    label: "Hand over",
    mission: "hand_over",
    steps: Object.freeze(["approve", "send_back", "download"]),
    seals: Object.freeze(["AS_BUILT_PROCUREMENT_FACE"]),
  }),
]);

/** `mission/step` keys named by the operator walks (duplicates allowed). */
export function walkStepKeys(walks = OPERATOR_WALKS) {
  const keys = [];
  for (const w of walks) {
    for (const step of w.steps) keys.push(`${w.mission}/${step}`);
  }
  return keys;
}

/** Mission steps the walks do not name — a hole in the playbook kernel. */
export function uncoveredMissionSteps(missions = MISSION_DOD, walks = OPERATOR_WALKS) {
  const covered = new Set(walkStepKeys(walks));
  const missing = [];
  for (const m of missions) {
    for (const s of m.steps) {
      const key = `${m.id}/${s.id}`;
      if (!covered.has(key)) missing.push(key);
    }
  }
  return missing;
}

/** Walk steps that are not in the frozen catalog — invented path. */
export function inventedWalkSteps(missions = MISSION_DOD, walks = OPERATOR_WALKS) {
  const canon = new Set();
  for (const m of missions) {
    for (const s of m.steps) canon.add(`${m.id}/${s.id}`);
  }
  return [...new Set(walkStepKeys(walks))].filter((k) => !canon.has(k));
}

/** Mission ids the walks use that are not in the five. */
export function inventedWalkMissions(walks = OPERATOR_WALKS, ids = MISSION_IDS) {
  const allowed = new Set(ids);
  return [...new Set(walks.map((w) => w.mission))].filter((id) => !allowed.has(id));
}

/**
 * @param {{ steps?: Record<string, string> }|null} baseline
 * @param {string} verdict
 */
export function baselineKeysWithVerdict(baseline, verdict) {
  const steps = baseline && typeof baseline.steps === "object" ? baseline.steps : {};
  const want = String(verdict || "");
  return Object.keys(steps)
    .filter((k) => steps[k] === want)
    .sort();
}

export function honestBlockKeys(baseline) {
  return baselineKeysWithVerdict(baseline, "honest_block");
}

export function silentKeys(baseline) {
  return baselineKeysWithVerdict(baseline, "silent");
}

export function clearedKeys(baseline) {
  return baselineKeysWithVerdict(baseline, "cleared");
}

/** Tally from the committed file — never a hand-copied percent. */
export function countByVerdict(baseline) {
  const steps = baseline && typeof baseline.steps === "object" ? baseline.steps : {};
  const out = { cleared: 0, honest_block: 0, silent: 0 };
  for (const v of Object.values(steps)) {
    if (v in out) out[v] += 1;
  }
  return out;
}

/** Keys the playbook text must still name (honest dirt + every mission step). */
export function playbookMissesKeys(playbook, keys) {
  const text = String(playbook || "");
  return (Array.isArray(keys) ? keys : []).filter((k) => !text.includes(k));
}

/**
 * Gifting `cleared` on baseline dirt, or waving silence, is invented green.
 * Progression is a real walked `--update`, not a playbook edit.
 * @param {string} proposed
 * @param {string} baselineVerdict
 */
export function giftedCleared(proposed, baselineVerdict) {
  const p = String(proposed || "");
  const b = String(baselineVerdict || "");
  if (b === "silent") return true;
  return p === "cleared" && b === "honest_block";
}

export default {
  UAT_RECURSIVE_FACE,
  OPERATOR_WALKS,
  walkStepKeys,
  uncoveredMissionSteps,
  inventedWalkSteps,
  inventedWalkMissions,
  baselineKeysWithVerdict,
  honestBlockKeys,
  silentKeys,
  clearedKeys,
  countByVerdict,
  playbookMissesKeys,
  giftedCleared,
};
