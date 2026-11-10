/** One global journey headline, from the same kept reading exposed by /readyz. */
import { tr } from "./i18n.js";
import { stageSay } from "./journey_record_read.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { attachWhosWho, paintLiveSetupBanner } from "./project_whos_who.js";

function count(value) {
  return Number.isInteger(value) && value >= 0 ? String(value) : tr("unread");
}

export function scoreboardLine(north, failures) {
  const observed = north?.state === "observed" || north?.state === "no_journey_started";
  const stages = observed && north?.in_progress_at;
  const waiting = stages && typeof stages === "object" && !Array.isArray(stages)
    ? Object.entries(stages).map(([stage, n]) => `${stageSay(stage) || stage} ${count(n)}`).join(", ") || count(0)
    : tr("unread");
  // Phase 32 G6: once journeys carry their project's stage, only Live projects count toward the 20;
  // testing (Sandbox) and Pilot returns are said beside it, never added in.
  const groups = observed && north?.groups && typeof north.groups === "object" ? north.groups : {};
  const staged = ["people_sandbox", "people_pilot", "people_live"].some((k) => groups[k]);
  const returned = staged ? (groups.people_live?.reached_return ?? 0) : observed ? north.reached_return : null;
  const beside = staged
    ? [["people_sandbox", "Testing: {n}"], ["people_pilot", "Pilot: {n}"]]
      .filter(([k]) => groups[k]).map(([k, label]) => tr(label).replace("{n}", count(groups[k].reached_return)))
    : [];
  return [
    tr("Returned {n} / 20").replace("{n}", count(returned)),
    ...beside,
    tr("Waiting by stage: {stages}").replace("{stages}", waiting),
    tr("Failures today: {n}").replace("{n}", count(failures?.today)),
  ].join(" · ");
}

async function readReady() {
  const auth = await resolveGatewayAuth();
  if (!auth?.configured) return null;
  const response = await fetchWithDeadline(`${String(auth.gatewayUrl).replace(/\/+$/, "")}/readyz`, {
    mode: "cors", cache: "no-store",
    headers: auth.authorization ? { Authorization: auth.authorization } : {},
  });
  // A degraded readiness status can still carry a valid north-star reading.
  return response.json();
}

/**
 * Phase 32 G8: the project's who's-who line under the scoreboard (lazy; admins get Change stage).
 * W14: it follows the project open now — re-attached when the project or admin rank changed, else
 * refreshed — never bound to whatever was open when Platform Command first mounted.
 */
function whosWhoFollower(host) {
  let readMod = null;
  let bound = null;
  let handle = null;
  let turn = 0;
  return async function follow({ reread = false } = {}) {
    const mine = ++turn;
    try {
      readMod = readMod || await import("./viewer_main_read.js");
      if (mine !== turn) return;
      const { _activeProjectSlug, hasRole } = readMod;
      const project = _activeProjectSlug() || "";
      const isAdmin = Boolean(project) && hasRole("admin");
      const key = `${project}\n${isAdmin}`;
      if (handle && key === bound) {
        if (reread) void handle.refresh();
        return;
      }
      for (const old of host.querySelectorAll(":scope > [data-project-whos-who], :scope > [data-live-setup-banner]")) old.remove();
      bound = key;
      handle = attachWhosWho(host, { project, isAdmin });
      if (project) paintLiveSetupBanner(host);
    } catch {
      // The who's-who line is a reading; the scoreboard stands without it and the server still gates.
    }
  };
}

export function attachReturnScoreboard(host, { read = readReady, onRetry, whosWho = true } = {}) {
  host.style.flexWrap = "wrap";
  const line = host.ownerDocument.createElement("p");
  line.dataset.returnScoreboard = "";
  line.className = "vlink-why";
  line.style.cssText = "margin:4px 0;flex:1 0 100%;min-width:0;overflow-wrap:anywhere";
  host.appendChild(line);
  const follow = whosWho ? whosWhoFollower(host) : null;
  let epoch = 0;
  const paint = (north, failures) => {
    line.replaceChildren();
    // F5 — no journey reading yet (board not answered, readyz without one) is one
    // line with a Retry door, never Returned / Waiting / Failures "unread".
    if (north?.state === "stale") {
      const sha = String(north.sha || "").trim() || tr("unread");
      const age = Number.isFinite(Number(north.age_s)) ? String(Math.round(Number(north.age_s))) : tr("unread");
      paintDoor(
        tr("Return scoreboard stale on {sha}, age {age}s. Next filing rewrites it.")
          .replace("{sha}", sha)
          .replace("{age}", age),
      );
      return;
    }
    if (north?.state !== "observed" && north?.state !== "no_journey_started") {
      const today = Number.isInteger(failures?.today) && failures.today >= 0
        ? ` · ${tr("Failures today: {n}").replace("{n}", String(failures.today))}` : "";
      paintDoor(`${tr("Return scoreboard not read yet")}${today}`);
      return;
    }
    line.textContent = scoreboardLine(north, failures);
  };
  // F5 — one line with one Retry door when the gateway cannot be read,
  // never a row of "unread" placeholders.
  const paintUnreachable = (reason) =>
    paintDoor(`${tr("Could not reach the gateway")}${reason ? ` — ${reason}` : ""}`);
  function paintDoor(text) {
    line.replaceChildren(host.ownerDocument.createTextNode(`${text} — `));
    const btn = host.ownerDocument.createElement("button");
    btn.type = "button";
    btn.className = "fact-upload-btn";
    btn.textContent = tr("Retry");
    btn.addEventListener("click", () => { void (onRetry ? onRetry() : refresh()); });
    line.appendChild(btn);
  }
  function clear() { epoch += 1; paint(null, null); if (follow) void follow(); }
  clear();
  async function refresh(failures) {
    const mine = ++epoch;
    paint(null, failures);
    if (follow) void follow({ reread: true });
    let ready;
    try { ready = await read(); } catch { ready = null; }
    if (mine !== epoch) return;
    if (ready == null) { paintUnreachable(); return; }
    paint(ready?.components?.job_queue?.occupancy?.ops?.north_star, failures);
  }
  function unavailable(reason) { epoch += 1; paintUnreachable(reason); }
  return { refresh, clear, unavailable };
}
