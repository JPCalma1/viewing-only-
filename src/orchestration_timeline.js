/**
 * Live Orchestration Timeline (Grok #1 from 10-Grok autonomous audit).
 *
 * A thin, always-visible status line that shows the most recent cross-box
 * orchestration events in real time. Improves operator cognition,
 * event traceability, and workflow observability.
 *
 * Subscribes directly to the global event bus (window.eventBus) which was
 * intentionally exposed for MCP + devtool / external driver scenarios.
 *
 * Non-destructive addition. Mount via the shell's dock system.
 */

// Inventory §3 density cap: the timeline shows the LAST 7 events (one quiet
// "what just changed" strip, not a log — the notification center is the log).
const MAX_EVENTS = 7;
const IMPORTANT_TOPICS = new Set([
  "bid:context_changed",
  "params:saved",
  "ingest:row_added",
  "decision:row_added",
  "request:open_panel",
  "dfma:coordination_state_updated",
  "dfma:lane_warning",
  "dfma:lane_error",
  "shell:notify:error",
]);

// The single most important thing an operator should see at all times.
let currentPosture = ""; // e.g. "Release: Hold · step 87% · human override"

let events = [];

function formatTime(ts) {
  try {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return "--:--:--";
  }
}

function _appendTimelineEntry(parent, ev, { includeAction = true } = {}) {
  const el = document.createElement("span");
  el.className = "orchestration-timeline-entry";
  if (ev.topic === "dfma:lane_error") el.classList.add("orchestration-timeline-entry--error");
  else if (ev.topic === "dfma:lane_warning") el.classList.add("orchestration-timeline-entry--warning");
  el.title = JSON.stringify(ev.payload || {}, null, 2);

  const ts = document.createElement("span");
  ts.className = "orchestration-timeline-ts";
  ts.textContent = formatTime(ev.at) + " ";

  const topic = document.createElement("span");
  topic.className = "orchestration-timeline-topic";
  topic.textContent = ev.topic;

  el.appendChild(ts);
  el.appendChild(topic);

  if (ev.summary) {
    const sum = document.createElement("span");
    sum.textContent = " " + ev.summary;
    el.appendChild(sum);
  }

  if (includeAction && ev.actionLabel) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "orchestration-timeline-action";
    btn.textContent = ev.actionLabel;
    btn.setAttribute("data-dfma-action", ev.actionType || "open-ea");
    btn.addEventListener("click", () => {
      if (typeof window !== "undefined" && window.eventBus && typeof window.eventBus.publish === "function") {
        window.eventBus.publish("request:open_panel", { id: "ea", source: "orchestration_timeline" });
      }
    });
    el.appendChild(document.createTextNode(" "));
    el.appendChild(btn);
  }

  parent.appendChild(el);
}

function _makePinnedAction(ev) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "orchestration-timeline-action";
  btn.textContent = ev.actionLabel;
  btn.setAttribute("data-dfma-action", ev.actionType || "open-ea");
  btn.title = ev.summary || "Open governance";
  btn.addEventListener("click", () => {
    if (typeof window !== "undefined" && window.eventBus && typeof window.eventBus.publish === "function") {
      window.eventBus.publish("request:open_panel", { id: "ea", source: "orchestration_timeline" });
    }
  });
  return btn;
}

function render(container) {
  if (!container) return;
  container.innerHTML = "";

  if (currentPosture) {
    const head = document.createElement("span");
    head.className = "orchestration-timeline-entry orchestration-timeline-posture";
    head.title = "Current DFMA coordination posture (from kernel)";
    head.textContent = "DFMA: " + currentPosture;
    container.appendChild(head);
  }

  const recent = [...events].reverse().slice(0, 7);
  const pinnedActionEv = recent.find((ev) => ev.actionLabel);

  const scroll = document.createElement("div");
  scroll.className = "orchestration-timeline-scroll";

  if (recent.length === 0 && !currentPosture) {
    const empty = document.createElement("span");
    empty.className = "orchestration-timeline-entry";
    empty.textContent = "orchestration quiet…";
    scroll.appendChild(empty);
  } else {
    for (const ev of recent) {
      _appendTimelineEntry(scroll, ev, { includeAction: !pinnedActionEv });
    }
  }
  container.appendChild(scroll);

  if (pinnedActionEv) {
    const pinned = document.createElement("div");
    pinned.className = "orchestration-timeline-pinned";
    pinned.appendChild(_makePinnedAction(pinnedActionEv));
    container.appendChild(pinned);
  }
}

function pushEvent(topic, payload = {}) {
  const t = String(topic || "").trim();
  if (!t) return;

  // Only keep high-signal events in the visible timeline
  const isImportant = IMPORTANT_TOPICS.has(t) || t.includes("error");

  if (!isImportant) return;

  let summary = "";
  if (t === "bid:context_changed" && payload.bid) {
    summary = `${payload.project || ""}/${payload.bid}`;
  } else if (t === "params:saved") {
    summary = "parameters saved";
  } else if (t === "dfma:lane_warning" || t === "dfma:lane_error") {
    // Must come before the generic `t.includes("error")` catch-all, otherwise
    // `dfma:lane_error` would render as a plain "error" label and lose the
    // category / lane / message context.
    const issue = payload || {};
    const cat = issue.category || "lane_issue";
    const where = issue.laneId ? ` [${issue.laneId}]` : "";
    summary = `${cat}${where}: ${issue.message || ""}`.trim();
  } else if (t.includes("error")) {
    summary = "error";
  } else if (t === "dfma:coordination_state_updated") {
    const st = payload?.state || payload;
    const rg = st?.releaseGate || {};
    const step = st?.lanes?.step_logic_generate || {};
    const human = rg.humanOverrideRequired ? " (human)" : "";
    summary = `gate:${rg.status || "??"}${human}`;
    if (step.qualityPercent != null) summary += ` step:${step.qualityPercent}%`;
    if (st?.changeSummary) summary += ` · ${st.changeSummary}`;

    // Update the persistent "Current Posture" header (cleaner when no bid yet).
    const projBid = [st?.project, st?.bid].filter(Boolean).join('/');
    currentPosture = `${rg.status || "—"}` + (projBid ? ` · ${projBid}` : '') + `${human}`;
    if (step.qualityPercent != null) currentPosture += ` · step ${step.qualityPercent}%`;
  }

  const entry = {
    at: Date.now(),
    topic: t,
    payload,
    summary,
  };
  if ((t === "dfma:lane_warning" || t === "dfma:lane_error") && payload?.action?.type === "open-ea") {
    entry.actionLabel = payload.action.label || "Open governance";
    entry.actionType = payload.action.type;
  }
  events.push(entry);

  if (events.length > MAX_EVENTS) {
    events.shift();
  }
}

export function mountOrchestrationTimeline(host) {
  if (!host || !host.container) return { dispose: () => {} };

  const container = host.container;
  container.classList.add("orchestration-timeline");

  // Subscribe per-topic to the global bus. The bus has no wildcard, so we list
  // the topics we care about explicitly in IMPORTANT_TOPICS (a prior `*`
  // subscribe here was a no-op and is removed).
  let unsub = () => {};
  if (typeof window !== "undefined" && window.eventBus && typeof window.eventBus.subscribe === "function") {
    // Explicit subscriptions for the topics we care about
    const unsubs = [];
    for (const t of IMPORTANT_TOPICS) {
      unsubs.push(window.eventBus.subscribe(t, (payload) => {
        pushEvent(t, payload);
        render(container);
      }));
    }

    // Also listen directly to the kernel if it is already on window (MCP/dev path).
    // The bus subscription above will catch the published events in normal flow.
    if (typeof window !== "undefined" && window.dfmaKernel && typeof window.dfmaKernel.subscribe === "function") {
      unsubs.push(
        window.dfmaKernel.subscribe((state) => {
          pushEvent("dfma:coordination_state_updated", state);
          render(container);
        })
      );
    }

    // Also listen for generic shell notifications that may carry orchestration signals
    if (typeof host.onNotify === "function") {
      unsubs.push(host.onNotify((event) => {
        if (event && event.level === "error") {
          pushEvent("shell:notify:error", event);
          render(container);
        }
      }));
    }

    unsub = () => unsubs.forEach(fn => fn && fn());
  }

  // Seed with a welcome line
  pushEvent("timeline:mounted", { at: Date.now() });
  render(container);

  return {
    dispose() {
      unsub();
      container.innerHTML = "";
      events = [];
    },
    push(topic, payload) {
      pushEvent(topic, payload);
      render(container);
    },
  };
}

export default { mountOrchestrationTimeline };