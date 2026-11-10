/**
 * Platform Command's machine-presence wiring (MISSION_DOD.md §4), extracted
 * so the 900-line Command panel does not grow. Owns the host node and the
 * active project, and makes stale narration impossible: `note(project)`
 * refreshes after a good command paint; `clear()` blanks the line on a
 * project miss, 401/403, 404, or panel close — the board never says
 * "not available" while the muted line still narrates the last good sweep.
 *
 * The bid passport (BID_PASSPORT.md) rides the same host and lifecycle: six
 * as-of lines of what happened to this bid, under the presence line.
 */
import { attachMachinePresence } from "./machine_presence.js";
import { attachAwaitsMe } from "./awaits_me_face.js";
import { attachBidPassport } from "./bid_passport.js";
import { attachReprocessTickets } from "./reprocess_tickets_face.js";
import { attachTraceability } from "./traceability_face.js";
import { attachRuntimeState } from "./runtime_state_face.js";
import { mountCatchDesk, paintDeskPackets, setCatchDeskArmed } from "./catch_desk_face.js";
import { clearApproverHonesty, refreshApproverHonesty } from "./approver_honesty.js";
import { attachServiceHealth } from "./platform_command_reliability.js";
import { attachFactoryRules } from "./factory_rules_face.js";
import { attachJourneys } from "./journeys_face.js";
import { attachBidOutcomes } from "./bid_outcomes_card.js";
import { owningBidApiPrefix } from "./bid_api_prefix.js";
import { commandFacePrefix } from "./command_face_prefix.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { bidContext } from "./state/stores.js";
import { attachOpenBidLine } from "./open_bid_line.js";

export function createCommandPresence() {
  const host = document.createElement("div");
  host.className = "machine-presence-host";
  // PHASE_40 §4: name the open bid first — the same answer the header and the Menu give.
  attachOpenBidLine(host);
  let project = "";
  let activePrefix = "";
  /** Key painted by noteOpen() — the board's own note for the same bid is then not a second read. */
  let earlyKey = "";
  const getPrefix = () => {
    try {
      const fromCtx = owningBidApiPrefix(selectBidPrefix());
      return commandFacePrefix(fromCtx, owningBidApiPrefix(activePrefix));
    } catch {
      return commandFacePrefix("", owningBidApiPrefix(activePrefix));
    }
  };
  // Presence line first (it appends its own line), then the passport under it.
  const presence = attachMachinePresence({ host, getProject: () => project });
  // F4 — Ready lanes + waits read before the passport: scoreboard → R3 → waits → passport.
  const journeysHost = document.createElement("div");
  journeysHost.dataset.role = "journeys-host";
  host.appendChild(journeysHost);
  const passportHost = document.createElement("div");
  passportHost.className = "bid-passport-host";
  passportHost.dataset.role = "bid-passport-host";
  host.appendChild(passportHost);
  const passport = attachBidPassport(passportHost, {
    isVisible: () => Boolean(project) && host.isConnected !== false,
    getPrefix,
  });
  // One catch desk (EVENT_CATCH.md): Spectrum-inspired cards, same hosts, not a mega-dashboard.
  const desk = mountCatchDesk(host);
  const awaitsHost = document.createElement("div");
  awaitsHost.dataset.role = "awaits-me-host";
  desk.slot("What awaits").appendChild(awaitsHost);
  const awaits = attachAwaitsMe(awaitsHost, {
    isVisible: () => Boolean(project) && host.isConnected !== false,
    getPrefix,
  });
  const stateHost = document.createElement("div");
  stateHost.dataset.role = "runtime-state-host";
  desk.slot("As of this bid").appendChild(stateHost);
  const runtimeState = attachRuntimeState(stateHost, {
    isVisible: () => Boolean(project) && host.isConnected !== false,
    onPaint: (s) => paintDeskPackets(desk.packetsHost, s, { prefix: getPrefix() }),
    getPrefix,
  });
  const ticketsHost = document.createElement("div");
  ticketsHost.dataset.role = "reprocess-tickets-host";
  desk.slot("Tickets").appendChild(ticketsHost);
  const tickets = attachReprocessTickets(ticketsHost, {
    isVisible: () => Boolean(project) && host.isConnected !== false,
    getPrefix,
  });
  const traceHost = document.createElement("div");
  traceHost.dataset.role = "traceability-host";
  desk.slot("Trace").appendChild(traceHost);
  const trace = attachTraceability(traceHost, {
    isVisible: () => Boolean(project) && host.isConnected !== false,
    getPrefix,
  });
  // O3 · O4 · S3: this bid's Pull → Return, Decide load and Process seconds per phase.
  const outcomesHost = document.createElement("div");
  outcomesHost.dataset.role = "bid-outcomes-host";
  desk.slot("Outcomes").appendChild(outcomesHost);
  const outcomes = attachBidOutcomes(outcomesHost, {
    isVisible: () => Boolean(project) && host.isConnected !== false,
    getPrefix,
  });
  // Cold until a project/prefix is live — do not look like a catch desk.
  setCatchDeskArmed(desk.desk, false);
  // Single-approver honesty (admin-only read; non-admins see nothing).
  const approverHost = document.createElement("div");
  approverHost.dataset.role = "approver-honesty-host";
  host.appendChild(approverHost);
  const reliabilityHost = document.createElement("div");
  reliabilityHost.dataset.role = "service-health-host";
  host.appendChild(reliabilityHost);
  const reliability = attachServiceHealth({ host: reliabilityHost, getPrefix });
  // EVENT_FACTORY F4: which "a finished step starts the next" rules are on for this project.
  const rulesHost = document.createElement("div");
  rulesHost.dataset.role = "factory-rules-host";
  host.appendChild(rulesHost);
  const factoryRules = attachFactoryRules({ host: rulesHost, getProject: () => project });
  // JOURNEY_SPINE S3: the project's bids by stage, the oldest waits, the blocked by failure.
  const journeys = attachJourneys({ host: journeysHost, getProject: () => project });
  const api = {
    host,
    getPrefix,
    /**
     * The bid prefix is known before the board answers (field 2026-11-03): the bid
     * sections follow the open bid now, so a slow, failed or cancelled board read
     * never leaves them saying no bid is Open. No-op while already on this bid.
     */
    noteOpen(p, pfx = "") {
      const key = `${String(p || "").trim()}\n${String(pfx || "").trim()}`;
      if (!String(p || "").trim() || (project && key === `${project}\n${activePrefix}`)) {
        earlyKey = "";
        return;
      }
      api.note(p, pfx);
      earlyKey = key;
    },
    /** A command payload landed for this project — narrate the climb. */
    note(p, pfx = "") {
      const key = `${String(p || "").trim()}\n${String(pfx || "").trim()}`;
      const fresh = earlyKey && key === earlyKey;
      earlyKey = "";
      if (fresh) return;
      project = String(p || "").trim();
      activePrefix = String(pfx || "").trim();
      if (project) {
        setCatchDeskArmed(desk.desk, true);
        void presence.refresh();
        passport.note();
        awaits.note();
        runtimeState.note();
        tickets.note();
        trace.note();
        outcomes.note();
        void refreshApproverHonesty(approverHost);
        void reliability.note();
        void factoryRules.note();
        void journeys.note();
      } else {
        setCatchDeskArmed(desk.desk, false);
        presence.clear();
        passport.clear();
        awaits.clear();
        runtimeState.clear();
        tickets.clear();
        trace.clear();
        outcomes.clear();
        clearApproverHonesty(approverHost);
        reliability.clear();
        factoryRules.clear();
        journeys.clear();
      }
    },
    /** Context is gone (miss / auth / close) — say nothing, honestly. */
    clear() {
      project = "";
      activePrefix = "";
      earlyKey = "";
      setCatchDeskArmed(desk.desk, false);
      presence.clear();
      passport.clear();
      awaits.clear();
      runtimeState.clear();
      tickets.clear();
      trace.clear();
      outcomes.clear();
      clearApproverHonesty(approverHost);
      reliability.clear();
      factoryRules.clear();
      journeys.clear();
    },
  };
  return api;
}

export default { createCommandPresence };
