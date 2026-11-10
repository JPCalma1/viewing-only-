/**
 * NS-32. One day-one plan per role, from My work and the journey record.
 *
 * The static viewer does not read LUXON_DAY_ONE_COACH. The plan is off unless
 * the page opts in: ?day_one_coach=1, localStorage luxon.day_one_coach = "1",
 * or window.__LUXON_DAY_ONE_COACH. Off returns before a plan, so the existing
 * coach and proficiency gates stay.
 */

const DAY_ON = new Set(["1", "true", "yes", "on"]);
const DAY_ONE_STORAGE_KEY = "luxon.day_one_coach";
const ROLES = new Set(["procurement", "commercial", "production", "design_director"]);
const TEACH = ["Lift", "windows", "gates"];

function dayFlagOn(raw) {
  return DAY_ON.has(String(raw ?? "").trim().toLowerCase());
}

export function dayOneCoachOn(search) {
  try {
    if (typeof window !== "undefined" && dayFlagOn(window.__LUXON_DAY_ONE_COACH)) return true;
    const params = new URLSearchParams(
      search != null ? String(search) : (typeof window !== "undefined" ? window.location?.search || "" : ""),
    );
    if (dayFlagOn(params.get("day_one_coach"))) return true;
    if (typeof window !== "undefined") {
      return dayFlagOn(window.localStorage?.getItem(DAY_ONE_STORAGE_KEY));
    }
  } catch {
    return false;
  }
  return false;
}

function idsOf(list, key) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const row of list) {
    const id = row && row[key];
    if (id) out.push(String(id));
  }
  return out;
}

/**
 * Flag off: null. On: steps for Lift, windows and gates, drawn only from the
 * caller-supplied lists. A success claim is kept only for a live, non-mock
 * journey that already landed a pull.
 */
export function dayOnePlan({ role, myWork, journey, search } = {}) {
  if (!dayOneCoachOn(search)) return null;
  const known = ROLES.has(String(role || ""));
  const items = idsOf(myWork, "id");
  const events = idsOf(journey && journey.events, "name");
  const live = !!(journey && journey.live === true && journey.source !== "mock");
  const steps = TEACH.map((topic) => ({
    topic,
    from: "my_work_and_journey",
    items,
    events,
  }));
  const claims = [];
  if (known && live && events.includes("workspace:files_pulled")) {
    claims.push({ step: "pull", ok: true, from: "journey" });
  }
  return {
    role: known ? String(role) : "",
    steps,
    claims,
    scored: false,
    gated: false,
  };
}
