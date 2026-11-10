/** Canonical keys from GET /v1/decision-space/mai-steps: step, state, at, say. */
import { atom } from "nanostores";
import { doorHasWork, EMPTY_CONTENT_BUTTON, EMPTY_CONTENT_HONEST } from "./door_has_work.js";
import { subscribeAuthSession } from "./credential_session.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { isBidBoundPrefix, ownerPrefix } from "./bid_prefix.js";

export const MAI_STEP_STATES = Object.freeze(["reached", "not_reached", "unread"]);

const STATES = new Set(MAI_STEP_STATES);

function text(value) {
  return String(value == null ? "" : value).trim();
}

/**
 * One step. `state` wins over `status`. Anything other than the three
 * canonical states is unread. A time is kept only on a reached step.
 * A row with no step name is dropped.
 */
export function normalizeMaiStep(step) {
  const src = step && typeof step === "object" ? step : {};
  const name = text(src.step);
  if (!name) return null;
  const canonical = text(src.state);
  const raw = canonical || text(src.status);
  const state = STATES.has(raw) ? raw : "unread";
  return {
    step: name,
    state,
    at: state === "reached" ? text(src.at) : "",
    say: text(src.say),
  };
}

/** Null when the route did not answer with at least one named step. */
export function normalizeMaiStepsPayload(body) {
  if (!body || typeof body !== "object" || !Array.isArray(body.steps)) return null;
  const steps = body.steps.map(normalizeMaiStep).filter(Boolean);
  if (!steps.length) return null;
  return {
    prefix: text(body.prefix || body.key_prefix || body.keyPrefix),
    steps,
  };
}

let _lastMaiSteps = { prefix: "", steps: [] };

/** Live reading for the middle strip. Listeners repaint when a bid's steps arrive. */
export const maiStepsStore = atom({ prefix: "", steps: [] });

/** Normalize a MAI steps payload and remember it for the next chat turn. */
export function readMaiSteps(payload) {
  const body = payload && typeof payload === "object" ? payload : null;
  const rawSteps = body && Array.isArray(body.steps) ? body.steps : null;
  const incoming = text(body?.prefix || body?.key_prefix || body?.keyPrefix);
  if (body && rawSteps && rawSteps.length === 0 && incoming && incoming !== text(_lastMaiSteps.prefix)) {
    _lastMaiSteps = { prefix: "", steps: [] };
    maiStepsStore.set({ prefix: "", steps: [] });
    return null;
  }
  const normalized = normalizeMaiStepsPayload(payload);
  if (normalized && normalized.steps.length) {
    _lastMaiSteps = { prefix: normalized.prefix, steps: normalized.steps };
    maiStepsStore.set({ prefix: _lastMaiSteps.prefix, steps: _lastMaiSteps.steps });
  }
  return normalized;
}

/** Drop a remembered reading that belongs to a different bid. */
export function clearMaiStepsIfPrefixChanged(activePrefix) {
  const want = text(activePrefix);
  const held = text(_lastMaiSteps.prefix);
  if (!held || held === want) return false;
  _lastMaiSteps = { prefix: "", steps: [] };
  maiStepsStore.set({ prefix: "", steps: [] });
  return true;
}

/** Product order. The route may list FCD later; the next move still follows this. */
export const MAI_SEQUENCE = Object.freeze([
  "bind",
  "pull",
  "fcd",
  "process",
  "decide",
  "issue",
  "return",
  "price",
  "source",
  "hand_off",
  "learn",
]);

/**
 * First step in the MAI sequence that is present and not reached.
 * A step the reading did not include is not invented. An unknown name
 * that is still open is used only after the sequence is clear.
 * @param {Array<{step?: string, state?: string}>} steps
 */
export function nextSequentialMaiStep(steps) {
  const rows = Array.isArray(steps) ? steps : [];
  const by = new Map();
  for (const row of rows) {
    const name = text(row?.step);
    if (name) by.set(name, row);
  }
  for (const id of MAI_SEQUENCE) {
    const row = by.get(id);
    if (row && row.state !== "reached") return id;
  }
  for (const row of rows) {
    const name = text(row?.step);
    if (name && row.state !== "reached" && !MAI_SEQUENCE.includes(name)) return name;
  }
  return "";
}

/**
 * Unreached steps that sit after `nextStep` in the MAI sequence.
 * @param {Array<{step?: string, state?: string}>} steps
 * @param {string} nextStep
 */
export function upcomingSequentialMaiSteps(steps, nextStep) {
  const by = new Map();
  for (const row of Array.isArray(steps) ? steps : []) {
    const name = text(row?.step);
    if (name) by.set(name, row);
  }
  const start = MAI_SEQUENCE.indexOf(text(nextStep));
  if (start < 0) return [];
  const later = [];
  for (const id of MAI_SEQUENCE.slice(start + 1)) {
    const row = by.get(id);
    if (row && row.state !== "reached") later.push(row);
  }
  return later;
}

/** Owning panel for the one unreached MAI step. Unknown names have no door. */
const MAI_STEP_DOORS = Object.freeze({
  bind: { id: "bid_upload", stage: "bring_in", label: "Bind folder →" },
  pull: { id: "bid_upload", stage: "bring_in", label: "Pull files →" },
  fcd: { id: "docs", stage: "understand", label: "Review FCD drawings →" },
  process: { id: "versions", stage: "bring_in", label: "Check rows (Process) →" },
  decide: { id: "decision_space", stage: "decide", label: "Decide rows →" },
  issue: { id: "withdraw", stage: "issue", label: "Approve pack (Issue) →" },
  return: { id: "withdraw", stage: "issue", label: "Return pack →" },
  price: { id: "decision_space", stage: "decide", label: "Approve Priced BOQ →" },
  source: { id: "procurement", stage: "issue", label: "Compare & accept quote →" },
  hand_off: { id: "decision_space", stage: "decide", label: "Sign Production Handoff →" },
  learn: { id: "decision_space", stage: "decide", label: "Propose Reuse →" },
});

export function panelForMaiStep(step, evidence) {
  const row = MAI_STEP_DOORS[text(step).toLowerCase()];
  if (!row) return null;
  if (!doorHasWork(row.id, evidence)) {
    return {
      id: "bid_upload",
      stage: "bring_in",
      label: EMPTY_CONTENT_BUTTON,
      honest: EMPTY_CONTENT_HONEST,
    };
  }
  return { id: row.id, stage: row.stage, label: row.label };
}

/**
 * Open the panel and spine stage that clear this MAI step.
 * @param {string} step
 * @param {(topic: string, payload: object) => void} publish
 */
export function openMaiStepDoor(step, publish) {
  const door = panelForMaiStep(step);
  if (!door || typeof publish !== "function") return null;
  const source = "panes-middle-mai";
  publish("request:set_stage", { stage: door.stage, source });
  publish("request:open_panel", { id: door.id, source });
  return door;
}

const _maiInflight = new Map();

/**
 * GET /v1/decision-space/mai-steps for one bid. In-flight calls for the same
 * prefix share one request. A reading already stored for that prefix is reused.
 * @param {string} prefix
 * @param {object} [opts]
 */
export async function fetchMaiStepsForPrefix(prefix, opts = {}) {
  const want = text(prefix);
  // Bare project roots / _legacy umbrellas are not bids — the API 4xx's on them.
  if (!want || !isBidBoundPrefix(want)) return null;
  if (!opts.force && text(_lastMaiSteps.prefix) === want && (_lastMaiSteps.steps || []).length) {
    return { prefix: want, steps: _lastMaiSteps.steps };
  }
  const pending = _maiInflight.get(want);
  if (pending) return pending;
  const job = loadMaiSteps(want, opts).finally(() => {
    if (_maiInflight.get(want) === job) _maiInflight.delete(want);
  });
  _maiInflight.set(want, job);
  return job;
}

async function loadMaiSteps(prefix, opts) {
  try {
    const resolveAuth = opts.resolveGatewayAuth || resolveGatewayAuth;
    const fetchImpl = opts.fetchWithDeadline || fetchWithDeadline;
    const urlFor = opts.gatewayUrl || gatewayUrl;
    const auth = await resolveAuth();
    if (!auth?.authorization) return null;
    const url = urlFor(`/v1/decision-space/mai-steps?prefix=${encodeURIComponent(ownerPrefix(prefix))}`);
    if (!url) return null;
    const response = await fetchImpl(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!response?.ok) return null;
    const body = await response.json();
    if (!body || typeof body !== "object") return null;
    return readMaiSteps({ ...body, prefix: body.prefix || prefix });
  } catch {
    return null;
  }
}

/** Clear the remembered reading. Tests use this so one file does not leak into the next. */
export function resetMaiStepsForTests() {
  _lastMaiSteps = { prefix: "", steps: [] };
  _maiInflight.clear();
  maiStepsStore.set({ prefix: "", steps: [] });
}

subscribeAuthSession((ev) => {
  if (ev?.type === "logout" || ev?.type === "manual-clear") resetMaiStepsForTests();
});

/** Compact `{ step, state, say }` rows for the chat envelope. */
export function readCachedMaiStepsForChat(prefix = "") {
  const want = text(prefix);
  const steps = _lastMaiSteps.steps || [];
  if (!steps.length) return [];
  if (want && _lastMaiSteps.prefix !== want) return [];
  return steps.map((row) => ({ step: row.step, state: row.state, say: row.say }));
}

/**
 * Compact step progress for the middle strip. Null when this bid has no reading.
 * @param {string} [prefix]
 */
export function summarizeMaiStepsForMiddle(prefix = "") {
  const want = text(prefix);
  if (!want && text(_lastMaiSteps.prefix)) return null;
  const steps = readCachedMaiStepsForChat(prefix);
  if (!steps.length) return null;
  const reached = steps.filter((s) => s.state === "reached").length;
  const total = steps.length;
  const nextStep = nextSequentialMaiStep(steps);
  const allUnread = steps.every((s) => s.state === "unread");
  const counted = nextStep ? `${reached}/${total} · ${nextStep}` : `${reached}/${total}`;
  return {
    reached,
    total,
    nextStep,
    label: allUnread ? "not read" : counted,
  };
}
