/**
 * Deliverable & Decision Strip (UI sprint C4 / Box D).
 *
 * Persistent bottom strip: latest deliverable status pill plus the last five
 * merged audit rows from proposals, step-decisions, and deliverables feeds.
 * Auto-refreshes every 5 s while mounted.
 */

import { hostCurrentBid } from "./bid_prefix.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { fetchDecisionRegister } from "./decision_register_card.js";
import { setActiveStage } from "./state/stores.js";
import { isSpineShellActive } from "./spine_drawer_nav.js";
import { tr } from "./i18n.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { mountPlatformStripDensity } from "./platform_strip_density.js";
import { eventForBid, startBidEventsLater } from "./bid_event_match.js";
import { TOPICS } from "./event_topics.js";
import { attentionText } from "./decision_attention_line.js";

// Production 2026-10-21: a 5 s poll of two reads was 24 requests a minute per open tab (373 in
// ten minutes from one bid), over a 10-connection Spaces pool; it became a 60 s safety net. EVENT_FACTORY
// F2 (2026-10-25): no timer — this bid's events (another person's decision, a finished Process, the
// stream's own minute tick while it is not streaming) re-read it, gathered over a second.
const GATHER_MS = 1000;
const VISIBLE_ROWS = 5;

const INGEST_TONES = new Set(["received", "parsed", "published", "failed"]);

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

/**
 * The five everyday colours, mirroring the Help → "How the colours work"
 * key (same hex tokens). Shown as an always-visible mini-legend in the
 * bottom strip so an operator can read any gate/badge/pill without opening
 * Help. Purple (human override) is intentionally omitted here — it is rare
 * and stays documented in the full Help key.
 */
const COLOUR_KEY = [
  {
    label: "Go",
    bg: "var(--lux-go-bg, #1f4f3a)",
    fg: "var(--lux-go-fg, #b7f0d2)",
    bd: "var(--lux-go-border, #2f7a5a)",
    title:
      "Green — good to go: ready, current drawing, exact rate match, Go gate, fab-ready row.",
  },
  {
    label: "Check",
    bg: "var(--lux-check-bg, #3a3520)",
    fg: "var(--lux-check-fg, #ffe08a)",
    bd: "var(--lux-check-border, #7a6520)",
    title:
      "Amber — check: on hold or watch, drawing/spec needs review, approximate rate, Hold gate.",
  },
  {
    label: "Act",
    bg: "var(--lux-act-bg, #5c2323)",
    fg: "var(--lux-act-fg, #ffb4b4)",
    bd: "var(--lux-act-border, #cc5555)",
    title:
      "Red — act now: failed check, stale drawing, error, or No-go gate.",
  },
  {
    label: "Press",
    bg: "var(--lux-move-bg, #2a3544)",
    fg: "var(--lux-move-fg, #9bd3ff)",
    bd: "var(--lux-move-border, #3d5a78)",
    title:
      "Blue — your move: the main action (Upload, Ask, Open, Save & connect) and the panel you have open.",
  },
  {
    label: "None",
    bg: "var(--lux-idle-bg, #1f232a)",
    fg: "var(--lux-idle-fg, #c5c8cc)",
    bd: "var(--lux-idle-border, #3a3f48)",
    title:
      "Grey — nothing yet: no history, a control switched off, unknown status.",
  },
];

/**
 * Build the bottom-strip colour legend. Swatches are driven by the shared
 * colour-language tokens (with hex fallbacks) so the legend always matches
 * the real pills/badges/gates it explains — and still reads correctly before
 * the token sheet loads; layout + the popover reveal live in viewer_shell
 * strip styles.
 *
 * S12 c9 (inventory §3 density cap): the five pills no longer sit inline in
 * the strip footer — they fold behind a single "Colours" trigger and reveal
 * as a popover on hover/focus, so the footer carries one quiet word instead
 * of six elements. The full key also stays in Help → "How the colours work".
 *
 * @returns {HTMLElement}
 */
function buildColourKey() {
  const wrap = el("div", {
    cls: "decision-strip-key",
    attrs: { "aria-label": "Colour key — the same meaning in every view" },
  });
  const trigger = el("button", {
    cls: "decision-strip-key-btn",
    text: tr("Colours"),
    attrs: {
      type: "button",
      "aria-haspopup": "true",
      "aria-expanded": "false",
      title: "What the colours mean — hover or focus to see the key",
    },
  });
  const pop = el("div", { cls: "decision-strip-key-pop", attrs: { role: "tooltip" } });
  for (const c of COLOUR_KEY) {
    const pill = el("span", {
      cls: "decision-strip-key-pill",
      text: c.label,
      title: c.title,
    });
    pill.style.cssText =
      `background:${c.bg};color:${c.fg};border:1px solid ${c.bd};` +
      "border-radius:var(--lux-r-pill, 999px);padding:0 6px;" +
      "font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;" +
      "line-height:1.6;white-space:nowrap";
    pop.appendChild(pill);
  }
  wrap.appendChild(trigger);
  wrap.appendChild(pop);
  // CSS does the reveal; mirror it on aria-expanded for assistive tech.
  const setOpen = (open) => trigger.setAttribute("aria-expanded", open ? "true" : "false");
  wrap.addEventListener("mouseenter", () => setOpen(true));
  wrap.addEventListener("mouseleave", () => setOpen(false));
  trigger.addEventListener("focus", () => setOpen(true));
  trigger.addEventListener("blur", () => setOpen(false));
  return wrap;
}

const DELIVERABLE_TONE = { approved: "go", withdrawn: "check", revoked: "act" };

function paintDeliverablePill(node, status) {
  const s = String(status || "").trim().toLowerCase();
  const tone = DELIVERABLE_TONE[s] || "move";
  node.setAttribute("class", `luxon-pill luxon-pill--${tone}`);
  node.dataset.luxonPill = tone;
  node.textContent = s || "—";
}

function ingestStatusTone(status) {
  const s = String(status || "").trim().toLowerCase();
  return INGEST_TONES.has(s) ? s : "received";
}

function requestOpenPanel(host, id) {
  const target = String(id || "").trim();
  if (!target) return;
  const bus = typeof window !== "undefined" ? window.eventBus : null;
  if (bus && typeof bus.publish === "function") {
    bus.publish("request:open_panel", { id: target });
  } else {
    import(/* @vite-ignore */ "./event_bus.js")
      .then((mod) => mod.publish?.("request:open_panel", { id: target }))
      .catch(() => {});
  }
  host?.openDrawer?.(target);
}

function requestOpenIngestPanel(host) {
  requestOpenPanel(host, "ingest");
}

/**
 * S12 c6 — every ticker row deep-links to the surface that owns its kind
 * (was: only ingest rows were clickable; decision rows were dead-ends).
 */
const ROW_TARGET_BY_KIND = Object.freeze({
  ingest: "ingest",
  proposal_decision: "ea",
  proposal: "ea",
  step_handoff: "step_decisions",
  deliverable: "withdraw",
});

const ROW_TARGET_LABEL = Object.freeze({
  ingest: "Open ingest panel",
  ea: "Open Governance",
  step_decisions: "Open STEP Decisions",
  withdraw: "Open Deliverables",
});

async function fetchRecentDecisions(project, bid, limit = VISIBLE_ROWS) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) {
    throw new Error("Not connected — open Chat → Settings and set Service URL + access token.");
  }
  const path =
    `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}` +
    `/decisions/recent?limit=${encodeURIComponent(String(limit))}` +
    `&include_ingest=1`;
  const r = await fetchWithDeadline(gatewayUrl(path), {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(
      `${path} HTTP ${r.status}${detail ? `: ${detail.slice(0, 240)}` : ""}`,
    );
  }
  return r.json();
}

function resolveBid(currentBid) {
  if (!currentBid || typeof currentBid !== "object") return null;
  const project = String(currentBid.project || "").trim();
  const bid = String(currentBid.bid || "").trim();
  if (project && bid) return { project, bid };
  return null;
}

/**
 * @param {{ gatewayConfig?: object, currentBid?: { project?: string, bid?: string, prefix?: string } | (() => object) }} opts
 * @returns {{ id: string, title: string, mount: (host: object) => { dispose?: () => void } }}
 */
/**
 * Boxes A–G sprint mount contract (charter §"Opus O"):
 *
 *   import { mountDecisionStrip } from "./decision_strip.js";
 *   mountDecisionStrip(rootEl, { eventBus, host });
 *
 * Thin wrapper around `buildDecisionStrip(...)` — no behavioural
 * change. `buildDecisionStrip.mount` accepts either a DOM element or
 * `{ container, notify }`; we pass the second shape so `host.notify`
 * survives.
 *
 * @param {HTMLElement} rootEl
 * @param {{ eventBus?: object, host?: { notify?: Function, currentBid?: object } }} [opts]
 * @returns {{ id: string, title: string }}
 */
export function mountDecisionStrip(rootEl, opts = {}) {
  const host = opts.host || {};
  const bid = hostCurrentBid(host);
  const currentBid = bid && typeof bid !== "function" ? () => hostCurrentBid(host) : (bid || {});
  const spec = buildDecisionStrip({
    gatewayConfig: host.gatewayConfig,
    currentBid,
  });
  spec.mount({
    container: rootEl,
    notify:
      typeof host.notify === "function"
        ? host.notify.bind(host)
        : (_level, _msg) => {},
    openDrawer:
      typeof host.openDrawer === "function"
        ? host.openDrawer.bind(host)
        : undefined,
  });
  return { id: spec.id, title: spec.title };
}

export function buildDecisionStrip({ gatewayConfig: _gatewayConfig, currentBid } = {}) {
  const getCurrentBid =
    typeof currentBid === "function" ? currentBid : () => currentBid || null;

  return {
    id: "decision-strip",
    title: "Decisions",
    mount(host) {
      let disposed = false;
      let timer = null;

      const root = el("div", { cls: "decision-strip" });
      const statusRow = el("div", { cls: "decision-strip-status" });
      const statusPill = el("span", {
        cls: "luxon-pill luxon-pill--move",
        text: "—",
        attrs: { "data-luxon-pill": "move" },
      });
      statusRow.appendChild(
        el("span", { cls: "decision-strip-label", text: tr("Deliverable") }),
      );
      statusRow.appendChild(statusPill);

      const list = el("div", { cls: "decision-strip-list" });
      const empty = el("div", {
        cls: "decision-strip-empty",
        text: tr("No recent decisions."),
      });
      list.appendChild(empty);

      const footer = el("div", { cls: "decision-strip-footer" });
      // Register open-count: the single "what still needs a decision" rollup
      // across every surface (audit C13), fed by /decisions/register. Hidden
      // when nothing is open so the strip stays quiet.
      const attention = el("span", {
        cls: "decision-strip-attention",
        attrs: { "data-dr-attention": "" },
      });
      // Single converged "all decisions" action, shared by the explicit button
      // and the "N need attention" count so the amber count is a real
      // affordance (not faux-actionable text). The converged view is the
      // Decision Register card in the spine's Decide stage. The classic dock has
      // no register card (it keeps per-surface panels), so route to the EA
      // Governance Console — its History lane is the broadest cross-surface
      // decision view available there, rather than the narrower Proposals list.
      const openAllDecisions = () => {
        const inSpine = isSpineShellActive(
          typeof document !== "undefined" ? document : null,
        );
        if (inSpine) {
          try {
            setActiveStage("decide");
          } catch {
            /* store unavailable in a bare host */
          }
          try {
            scrollIntoViewRespectingMotion(
              document.querySelector("[data-spine-decide-register-host]"),
              { block: "nearest" },
            );
          } catch {
            /* scroll is best-effort */
          }
          return;
        }
        if (host && typeof host.openDrawer === "function") {
          host.openDrawer("ea");
        }
      };

      const viewAll = el("button", {
        cls: "decision-strip-view-all",
        text: tr("View all decisions →"),
        attrs: { type: "button" },
      });
      viewAll.addEventListener("click", openAllDecisions);
      // The count doubles as a shortcut to the same view; keyboard-operable.
      attention.addEventListener("click", () => {
        if (attention.getAttribute("data-open")) openAllDecisions();
      });
      attention.addEventListener("keydown", (e) => {
        if ((e.key === "Enter" || e.key === " ") && attention.getAttribute("data-open")) {
          e.preventDefault();
          openAllDecisions();
        }
      });
      footer.appendChild(buildColourKey());
      footer.appendChild(attention);
      footer.appendChild(viewAll);

      root.appendChild(statusRow);
      root.appendChild(list);
      root.appendChild(footer);
      // C5: the ticker rows sit behind a Diagnostics pill mounted lazily by
      // decision_strip_diag.js (armed from a lazy chunk — zero entry cost).

      if (host && host.container) {
        host.container.appendChild(root);
      } else if (host && typeof host.appendChild === "function") {
        host.appendChild(root);
      }

      // Density on the shell strip region (container for badges + this strip).
      const stripRegion =
        (host && host.container) ||
        (host && host.getAttribute && host.getAttribute("data-shell-region") === "strip"
          ? host
          : null) ||
        (root.parentElement &&
        root.parentElement.getAttribute?.("data-shell-region") === "strip"
          ? root.parentElement
          : null);
      const disposeDensity = mountPlatformStripDensity(stripRegion);

      function renderRows(decisions) {
        list.innerHTML = "";
        const rows = Array.isArray(decisions) ? decisions.slice(0, VISIBLE_ROWS) : [];
        if (!rows.length) {
          list.appendChild(
            el("div", { cls: "decision-strip-empty", text: tr("No recent decisions.") }),
          );
          return;
        }
        for (const row of rows) {
          const isIngest = String(row.kind || "").trim().toLowerCase() === "ingest";
          const status = String(row.status || "received").trim().toLowerCase();
          const pill = isIngest
            ? el("span", {
                cls: "luxon-pill",
                text: status || "received",
                attrs: {
                  "data-ingest": "",
                  "data-ingest-tone": ingestStatusTone(status),
                },
              })
            : null;
          const line = el("div", { cls: "decision-strip-row" }, [
            el("span", { cls: "decision-strip-ts", text: String(row.timestamp || "—") }),
            pill ||
              el("span", { cls: "decision-strip-kind", text: String(row.kind || "—") }),
            el("span", { cls: "decision-strip-actor", text: String(row.actor || "—") }),
            el("span", { cls: "decision-strip-summary", text: String(row.summary || "") }),
          ]);
          // S12 c6 — route by kind: ingest → ingest region, proposals →
          // Governance, STEP → STEP Decisions, deliverables → Deliverables.
          const kindKey = String(row.kind || "").trim().toLowerCase();
          const target = ROW_TARGET_BY_KIND[kindKey] || "ea";
          const targetLabel = tr(ROW_TARGET_LABEL[target] || "Open Governance");
          if (isIngest) line.classList.add("decision-strip-row--ingest");
          line.style.cursor = "pointer";
          line.title = targetLabel;
          line.setAttribute("role", "button");
          line.setAttribute("tabindex", "0");
          line.setAttribute("aria-label", targetLabel);
          line.addEventListener("click", () => requestOpenPanel(host, target));
          line.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              requestOpenPanel(host, target);
            }
          });
          list.appendChild(line);
        }
      }

      function renderStatus(status) {
        paintDeliverablePill(statusPill, status);
      }

      function renderCount(openCount, bySurface) {
        const n = Number(openCount);
        if (!Number.isFinite(n) || n <= 0) {
          attention.textContent = "";
          attention.removeAttribute("data-open");
          attention.removeAttribute("style");
          attention.removeAttribute("role");
          attention.removeAttribute("tabindex");
          attention.removeAttribute("title");
          return;
        }
        attention.textContent = attentionText(n, bySurface);
        attention.setAttribute("data-open", String(n));
        // Real affordance: it routes to the converged decisions view on
        // click/Enter/Space, so expose it as a button to AT + the keyboard.
        attention.setAttribute("role", "button");
        attention.setAttribute("tabindex", "0");
        attention.setAttribute("title", tr("View all decisions"));
        // Match the strip's mini-legend scale; amber = "check it" in the key.
        attention.style.cssText =
          "font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;white-space:nowrap;cursor:pointer;" +
          "color:var(--lux-check-fg,#ffe08a)";
      }

      async function refresh() {
        if (disposed) return;
        const bidCtx = resolveBid(getCurrentBid());
        if (!bidCtx) {
          renderStatus(null);
          renderRows([]);
          renderCount(null);
          return;
        }
        // Fetch the recent ticker + the register open-count in parallel so one
        // failing does not blank the other (the count is best-effort chrome).
        const [recent, reg] = await Promise.allSettled([
          fetchRecentDecisions(bidCtx.project, bidCtx.bid, VISIBLE_ROWS),
          fetchDecisionRegister(bidCtx.project, bidCtx.bid, { openOnly: true, limit: 1 }),
        ]);
        if (disposed) return;
        if (recent.status === "fulfilled") {
          renderStatus(recent.value.deliverable_status);
          renderRows(recent.value.decisions);
        } else {
          renderStatus(null);
          renderRows([]);
          if (host && typeof host.notify === "function") {
            const err = recent.reason;
            host.notify("warning", String(err?.message || err), {
              panel: "decision-strip",
              dfmaAction: { type: "open-panel", panel: "chat", label: "Open Chat settings" },
            });
          }
        }
        renderCount(
          reg.status === "fulfilled" ? reg.value?.open_count : null,
          reg.status === "fulfilled" ? reg.value?.by_surface : null,
        );
      }

      refresh();
      // A hidden tab does not read; an event it missed is read once when the tab is shown again.
      let missed = false;
      const onBidEvent = (event) => {
        const ctx = resolveBid(getCurrentBid());
        if (disposed || !ctx || !eventForBid(event, ctx.project, ctx.bid)) return;
        if (document.hidden) {
          missed = true;
          return;
        }
        if (timer != null) return;
        timer = setTimeout(() => {
          timer = null;
          if (!disposed) void refresh();
        }, GATHER_MS);
      };
      const onShown = () => {
        if (!document.hidden && missed && !disposed) {
          missed = false;
          void refresh();
        }
      };
      document.addEventListener("visibilitychange", onShown);

      // React to bid:context_changed (emitted by _syncHostCurrentBid after manifest
      // parse + _prefixProjectBid) so we re-fetch /decisions/recent immediately.
      // Closes G8: decision strip no longer relies on 5 s poll to show rows for
      // manifest-loaded bids in cross-box + drawer-orchestration E2E (mockDecisions
      // already provided the ingest/proposal rows; now they appear promptly).
      //
      // S12 c3 — the strip also joins the decision pulse: any surface that
      // records a decision (EA, STEP, procurement, deliverables, decision
      // space, remote SSE fan-out) or lands a file publishes on the bus, and
      // the strip refreshes instantly instead of lagging the register by up
      // to one 5 s poll.
      const w = typeof window !== "undefined" ? window : undefined;
      const bus = w && w.eventBus;
      let unsubs = [];
      if (bus && typeof bus.subscribe === "function") {
        const onPulse = () => {
          if (!disposed) void refresh();
        };
        unsubs = [
          bus.subscribe("bid:context_changed", onPulse),
          bus.subscribe("decision:row_added", onPulse),
          bus.subscribe("ingest:row_added", onPulse),
          bus.subscribe(TOPICS.BID_EVENT, onBidEvent),
        ];
        void startBidEventsLater();
      }

      return {
        dispose() {
          disposed = true;
          try {
            disposeDensity?.();
          } catch {
            /* ignore */
          }
          for (const u of unsubs) {
            try {
              u();
            } catch {
              /* idempotent */
            }
          }
          if (timer != null) {
            clearTimeout(timer);
            timer = null;
          }
          document.removeEventListener("visibilitychange", onShown);
          root.remove();
        },
      };
    },
  };
}
