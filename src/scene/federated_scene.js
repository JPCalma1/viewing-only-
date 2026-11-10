/**
 * NS-224 first slice. A federated plan from rows the caller already has.
 * The page opt-in is off unless ?federated_scene=1, localStorage
 * luxon.federated_scene, or window.__LUXON_FEDERATED_SCENE.
 * Off leaves loadScene as it is. Open does not call this. Registration is
 * stated or authored only. An unplaced vendor part is left out.
 */

import { tr } from "../i18n.js";
import { pathwayButton } from "../pathway_button.js";
import { optInOn } from "../lib/opt_in.js";

const REGISTRATION = new Set(["stated", "authored"]);
const UNIT = /^[A-Za-z0-9.]{1,16}$/;

function federatedSceneEnabled(search) {
  return optInOn("federated_scene", search);
}

function registered(row) {
  const kind = String(row?.registration || "").trim();
  if (!REGISTRATION.has(kind)) return false;
  const transform = row?.transform;
  if (!transform || typeof transform !== "object") return false;
  return ["x", "y", "z"].every((axis) => Number.isFinite(Number(transform[axis])));
}

function summarize(row) {
  return {
    sha: String(row.sha || "").trim(),
    role: String(row.role || "").trim(),
    component_key: String(row.component_key || "").trim(),
    vendor: row.vendor === true,
  };
}

export function planFederatedLoad(models) {
  const kept = [];
  for (const row of Array.isArray(models) ? models : []) {
    if (!row || typeof row !== "object") continue;
    const sha = String(row.sha || "").trim();
    const role = String(row.role || "").trim();
    if (!sha || !role) continue;
    if (row.vendor === true && row.placed !== true) continue;
    kept.push(row);
  }
  // NS-224 audit 11-09 (B8): rows the caller has but none carry federation
  // identity (today's manifest scenes) are unregistered, not "together".
  const seen = (Array.isArray(models) ? models : []).filter((row) => row && typeof row === "object");
  if (!kept.length && seen.length) {
    return {
      together: false,
      models: [summarize(seen[0])],
      refusal: "not registered to the project origin",
      units: [],
    };
  }
  const unregistered = kept.filter((row) => !registered(row));
  if (unregistered.length) {
    return {
      together: false,
      models: [summarize(unregistered[0])],
      refusal: "not registered to the project origin",
      units: [],
    };
  }
  const units = [];
  let unitless = false;
  for (const row of kept) {
    const unit = String(row.units || "").trim();
    // NS-224 audit 11-09 (B8): a unitless model must not pass the one-unit
    // check — its unit is unknown, so the models cannot plan together.
    if (!unit) {
      unitless = true;
      continue;
    }
    if (!units.includes(unit)) units.push(unit);
  }
  if (unitless || units.length > 1) {
    return { together: false, models: [], refusal: "units mismatch", units };
  }
  return { together: true, models: kept.map(summarize), refusal: "", units };
}

function paintFederatedPlan(host, models, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  const plan = planFederatedLoad(models);
  // NS-224 audit 11-09 (B8): a vacuous plan (nothing registered, nothing
  // refused) paints nothing — an empty strip would claim "together".
  if (!plan.refusal && !plan.models.length) return null;
  const el = doc.createElement("div");
  el.setAttribute("data-federated-scene", "1");
  el.dataset.federatedTogether = plan.together ? "1" : "0";
  if (plan.refusal === "not registered to the project origin") {
    const line = doc.createElement("p");
    line.dataset.federatedRefusal = "unregistered";
    line.textContent = tr("not registered to the project origin");
    el.appendChild(line);
    el.appendChild(pathwayButton("Open registration", { id: "decision_space" }, { quiet: true, document: doc }));
  } else if (plan.refusal === "units mismatch") {
    const line = doc.createElement("p");
    line.dataset.federatedRefusal = "units";
    const named = plan.units.filter((unit) => UNIT.test(unit)).join(" ");
    line.textContent = `${tr("Units differ")} ${named}`.trim();
    el.appendChild(line);
    // NS-224 audit 11-09 (B8): no dead ends — the refusal opens a panel.
    el.appendChild(pathwayButton("Open Decision Space", { id: "decision_space" }, { quiet: true, document: doc }));
  }
  for (const model of plan.models) {
    const row = doc.createElement("div");
    row.dataset.federatedRole = model.role;
    row.dataset.federatedSha = model.sha;
    if (model.vendor && model.component_key) row.dataset.federatedKey = model.component_key;
    row.textContent = model.vendor && model.component_key ? model.component_key : model.role;
    el.appendChild(row);
  }
  const pickKey = String(opts.pickKey || "").trim();
  if (pickKey) {
    const hit = plan.models.find((model) => model.vendor && model.component_key === pickKey);
    if (hit) {
      const pick = doc.createElement("div");
      pick.dataset.federatedPick = pickKey;
      pick.textContent = pickKey;
      el.appendChild(pick);
    }
  }
  host.appendChild(el);
  return el;
}

/**
 * NS-224 audit 11-09 (B8): the real loadScene path calls this. Off: nothing.
 * On: plan the scene rows the caller already has and paint beside the
 * canvas; a refusal names its reason and carries a pathway, never a dead end.
 */
export function paintFederatedSceneLoad(scenes, doc = document) {
  if (!federatedSceneEnabled()) return null;
  const host = doc?.getElementById?.("xeokit_canvas")?.parentElement || null;
  if (!host) return null;
  for (const stale of [...host.querySelectorAll("[data-federated-scene]")]) stale.remove();
  return paintFederatedPlan(host, scenes, { document: doc });
}

export function paintFederatedPlanIfEnabled(host, models, opts = {}) {
  if (!federatedSceneEnabled(opts.search)) return null;
  if (!Array.isArray(models)) return null;
  return paintFederatedPlan(host, models, opts);
}
