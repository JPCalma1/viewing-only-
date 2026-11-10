/**
 * Decision Register card — the read-side convergence of the five decision
 * surfaces the audit (dim 3 / C13) flagged as overlapping. It renders a bid's
 * *open* decisions from the unified register endpoint
 * (`GET /v1/projects/{p}/bids/{b}/decisions/register`), grouped by surface,
 * with the longest-waiting group first. Each row deep-links to the owning
 * panel for its action. The card CAN optionally host the approver's STEP
 * Confirm/Waive inline (`onStepDecision`) as a spine-only convenience, but by
 * doctrine that hook is off by default: the `step_decisions` panel is retained
 * as the canonical sign-off surface (read/act split — see
 * `UI_SURFACE_INVENTORY.md` §2/§7/§14), so STEP rows deep-link to it.
 *
 * It is converged Decide-stage content (the spine re-hosts it into the Decide
 * pane, the same place it re-hosts EA), NOT a counted shell region or drawer
 * panel — see `UI_SURFACE_INVENTORY.md` §2/§9 — so the surface budget is
 * untouched by design.
 *
 * The render is a pure-ish builder with an injectable `fetchRegister` so the
 * unit spec drives it without a live gateway.
 */

import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { mountOutputReadinessStrip } from "./output_readiness_strip.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import { publish as publishBus } from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { bindDecisionSpaceFocus } from "./decision_space_focus.js";
import { eventForBid, startBidEventsLater } from "./bid_event_match.js";
import { attentionText } from "./decision_attention_line.js";

// EVENT_FACTORY F2: another person's decision reaches this card on `bid:event` (a write that
// forgets the shared reads is announced), gathered so a burst of decisions re-reads once.
const GATHER_MS = 1000;
const DEFAULT_LIMIT = 50;
const STYLE_ID = "luxon-decision-register-styles";

/**
 * Per-surface display label + deep-link drawer id. Labels intentionally mirror
 * the established drawer-panel names ("STEP Decisions", "Decision Space",
 * "Purchase Orders", "Deliverables") so the same decision reads the same word
 * in the register, the drawer, and the operations manual — one vocabulary.
 * `step_review` deep-links to the STEP panel by default (the panel is the
 * canonical sign-off surface); the optional `onStepDecision` hook can host the
 * action inline instead, but it is off by default (see module docstring).
 */
const SURFACE_META = {
  step_review: { label: "STEP Decisions", drawer: "step_decisions" },
  decision_space: { label: "Decision Space", drawer: "decision_space" },
  procurement: { label: "Purchase Orders", drawer: "procurement" },
  deliverables: { label: "Deliverables", drawer: "withdraw" },
};
// Render groups in loop order (decide → issue), so the operator reads them in
// the same order as the spine stages. Unknown surfaces fall to the end.
const SURFACE_ORDER = ["step_review", "decision_space", "procurement", "deliverables"];

const REGISTER_CSS = `
  .decision-register {
    background: rgba(18, 20, 26, 0.96);
    border: 1px solid #2c2f36;
    border-radius: var(--lux-r-card, 6px);
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    font-size: var(--lux-fs-md, 1rem);
    color: #c9d1d9;
    /* Match the dock panels' raised affordance so the spine Decide card does
       not read as a flat inline block against the shaded dock. */
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
  }
  .decision-register .dr-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .decision-register .dr-title { font-weight: 600; color: #f0f4f8; font-size: var(--lux-fs-lg, 1.125rem); }
  .decision-register .dr-count {
    font-size: var(--lux-fs-sm, 0.875rem);
    border-radius: var(--lux-r-pill, 999px);
    padding: 1px 9px;
    border: 1px solid #34465c;
    color: #9aa0a6;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .decision-register .dr-count--act { border-color: var(--lux-check-border, #5a4524); color: var(--lux-check-fg, #f6c177); }
  .decision-register .dr-ground { font-size: var(--lux-fs-sm, 0.875rem); color: #9aa0a6; margin: 0; }
  .decision-register .dr-body { display: flex; flex-direction: column; gap: 10px; }
  .decision-register .dr-group { display: flex; flex-direction: column; gap: 4px; }
  .decision-register .dr-group-head {
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--lux-text-faint, #8a9099);
    display: flex;
    gap: 6px;
    align-items: baseline;
  }
  .decision-register .dr-group-count { color: #9aa0a6; font-variant-numeric: tabular-nums; }
  .decision-register .dr-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
  .decision-register .dr-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 6px;
    border-radius: var(--lux-r-ctl, 4px);
    background: rgba(40, 90, 140, 0.08);
  }
  .decision-register .dr-state {
    flex: 0 0 auto;
    font-size: var(--lux-fs-xs, 0.8rem);
    border-radius: var(--lux-r-pill, 999px);
    padding: 0 7px;
    border: 1px solid #3d5a78;
    color: #9bd3ff;
    white-space: nowrap;
  }
  .decision-register .dr-summary {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .decision-register .dr-actions { flex: 0 0 auto; display: inline-flex; gap: 4px; }
  .decision-register .dr-btn {
    appearance: none;
    background: rgba(74, 144, 226, 0.16);
    color: #9bd3ff;
    border: 1px solid #3d5a78;
    border-radius: var(--lux-r-ctl, 4px);
    padding: 2px 8px;
    font: inherit;
    font-size: var(--lux-fs-sm, 0.875rem);
    cursor: pointer;
    white-space: nowrap;
    min-height: var(--lux-min-tap, 24px);
    display: inline-flex;
    align-items: center;
  }
  .decision-register .dr-btn:hover { background: rgba(74, 144, 226, 0.3); color: #f0f4f8; }
  .decision-register .dr-btn:focus-visible { outline: 2px solid #4a90e2; outline-offset: 2px; }
  .decision-register .dr-btn:active { filter: brightness(0.92); }
  .decision-register .dr-btn:disabled { opacity: var(--lux-disabled-opacity, 0.5); cursor: not-allowed; }
  .decision-register .dr-btn--waive { color: var(--lux-check-fg, #f6c177); border-color: var(--lux-check-border, #5a4524); background: color-mix(in srgb, var(--lux-check, #c9a227) 18%, transparent); }
  .decision-register .dr-btn--waive:hover { background: rgba(90, 69, 36, 0.34); }
  .decision-register .dr-empty { color: #9aa0a6; font-size: var(--lux-fs-md, 1rem); line-height: 1.45; margin: 0; }
  .decision-register .dr-status { font-size: var(--lux-fs-sm, 0.875rem); color: #9aa0a6; min-height: 0; }
  .decision-register .dr-status[data-kind="error"] { color: var(--lux-act-fg, #ff9a9a); }
  .decision-register .dr-status[data-kind="ok"] { color: var(--lux-go-fg, #9be6a8); }
`;

function ensureStyles(doc) {
  if (!doc || typeof doc.getElementById !== "function") return;
  if (doc.getElementById(STYLE_ID)) return;
  const styleEl = doc.createElement("style");
  styleEl.id = STYLE_ID;
  styleEl.textContent = REGISTER_CSS;
  doc.head.appendChild(styleEl);
}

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

function resolveBid(currentBid) {
  if (!currentBid || typeof currentBid !== "object") return null;
  const project = String(currentBid.project || "").trim();
  const bid = String(currentBid.bid || "").trim();
  if (project && bid) return { project, bid };
  return null;
}

/**
 * Default register fetch over the gateway. Returns the parsed JSON body
 * ({ open_count, by_surface, decisions, ... }). Throws when the gateway is not
 * configured or the request fails, so the card can render an honest hint.
 *
 * @param {string} project
 * @param {string} bid
 * @param {{ openOnly?: boolean, limit?: number }} [opts]
 * @returns {Promise<object>}
 */
export async function fetchDecisionRegister(project, bid, opts = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) {
    throw new Error("Not connected — open Chat → Settings and set Service URL + access token.");
  }
  const openOnly = opts.openOnly !== false; // default: only open decisions
  const limit = Math.max(1, Math.min(Number(opts.limit) || DEFAULT_LIMIT, 200));
  const path =
    `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}` +
    `/decisions/register?open_only=${openOnly ? "1" : "0"}&limit=${encodeURIComponent(String(limit))}`;
  const r = await fetchWithDeadline(gatewayUrl(path), {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

/**
 * Build the Decision Register card.
 *
 * @param {object} opts
 * @param {() => (object|null)} opts.getCurrentBid
 *        Returns `{ project, bid }` for the active bid (or null when none).
 * @param {(project: string, bid: string, o?: object) => Promise<object>} [opts.fetchRegister]
 *        Injectable fetch — defaults to {@link fetchDecisionRegister}; the unit
 *        spec passes a canned resolver.
 * @param {(surface: string, item: object) => void} [opts.onOpenSurface]
 *        Deep-link a row to its owning panel (host.openDrawer wiring).
 * @param {() => boolean} [opts.canApprove]
 *        Whether the caller may approve STEP rows (gates the inline action).
 * @param {(item: object, decision: "required"|"waived") => Promise<boolean|void>} [opts.onStepDecision]
 *        OPTIONAL spine-only convenience, OFF BY DEFAULT. When supplied AND
 *        `canApprove()` is true, pending STEP rows render an inline
 *        Confirm/Waive action instead of a deep-link. By doctrine the
 *        `step_decisions` panel is retained as the canonical sign-off surface
 *        (read/act split), so callers normally leave this unset and STEP rows
 *        deep-link. Return `false` to signal a cancelled/no-op submit.
 * @param {number} [opts.gatherMs] how long a burst of this bid's events is gathered before one re-read
 * @param {Document} [opts.document]
 * @returns {{ el: HTMLElement, refresh: () => Promise<void>, dispose: () => void }}
 */
export function buildDecisionRegisterCard(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  const getCurrentBid = typeof opts.getCurrentBid === "function" ? opts.getCurrentBid : () => null;
  const fetchRegister =
    typeof opts.fetchRegister === "function" ? opts.fetchRegister : fetchDecisionRegister;
  const onOpenSurface = typeof opts.onOpenSurface === "function" ? opts.onOpenSurface : null;
  const canApprove = typeof opts.canApprove === "function" ? opts.canApprove : () => false;
  const onStepDecision = typeof opts.onStepDecision === "function" ? opts.onStepDecision : null;
  const gatherMs = Number(opts.gatherMs) || GATHER_MS;

  ensureStyles(doc);

  let disposed = false;
  let timer = null;

  const root = el("section", {
    cls: "decision-register",
    attrs: { "data-decision-register": "", role: "region", "aria-label": "Decisions register" },
  });
  const head = el("div", { cls: "dr-head" });
  const title = el("span", { cls: "dr-title", text: "Decisions" });
  const count = el("span", {
    cls: "dr-count",
    text: "—",
    attrs: { "data-dr-open-count": "" },
  });
  head.appendChild(title);
  head.appendChild(count);
  const ground = el("p", {
    cls: "dr-ground",
    // Honest scope (C13): the register folds the four lifecycle-tracked
    // surfaces. EA proposals + vendor links are NOT counted here yet, so this
    // must not claim to cover "everything" — name what it actually tracks.
    text: "Open decisions tracked across STEP, decision space, purchase orders, and deliverables.",
  });
  const status = el("div", { cls: "dr-status", attrs: { "data-dr-status": "" } });
  const body = el("div", { cls: "dr-body", attrs: { "data-dr-body": "" } });

  root.appendChild(head);
  root.appendChild(ground);
  root.appendChild(status);
  root.appendChild(body);

  // Always-active seal: ready / single-blocker strip above the open queue.
  const readinessHost = el("div", { attrs: { "data-dr-readiness": "" } });
  root.insertBefore(readinessHost, head);
  const disposeReadiness = mountOutputReadinessStrip(readinessHost, { document: doc });

  function setStatus(text, kind = "info") {
    status.textContent = text || "";
    status.dataset.kind = kind;
  }

  function setCount(openCount, bySurface) {
    const n = Number(openCount) || 0;
    const text = n > 0 ? attentionText(n, bySurface) : "";
    count.textContent = n === 0 ? "all clear" : text;
    count.classList.toggle("dr-count--act", n > 0);
    // It is a status badge that summarises the actionable rows below — not a
    // control. Label it as such so AT does not announce it as clickable.
    count.setAttribute(
      "aria-label",
      n === 0 ? "All clear, no open decisions" : text,
    );
  }

  function renderEmpty(message, pathways = []) {
    body.innerHTML = "";
    const empty = el("p", { cls: "dr-empty", text: message });
    body.appendChild(empty);
    for (const [label, payload] of pathways) {
      body.appendChild(pathwayButton(tr(label), payload));
    }
  }

  function rowActions(item) {
    const surface = String(item.surface || "");
    const wrap = el("div", { cls: "dr-actions" });
    // Inline STEP sign-off (Phase C): the register IS the approver's pending
    // STEP queue once the standalone panel retires.
    if (surface === "step_review" && onStepDecision && canApprove()) {
      const confirmBtn = el("button", {
        cls: "dr-btn",
        text: "Confirm",
        attrs: { type: "button", "data-dr-step-confirm": "" },
      });
      const waiveBtn = el("button", {
        cls: "dr-btn dr-btn--waive",
        text: "Waive",
        attrs: { type: "button", "data-dr-step-waive": "" },
      });
      confirmBtn.addEventListener("click", () => void runStepDecision(item, "required"));
      waiveBtn.addEventListener("click", () => void runStepDecision(item, "waived"));
      wrap.appendChild(confirmBtn);
      wrap.appendChild(waiveBtn);
      return wrap;
    }
    // Otherwise deep-link to the owning panel.
    if (onOpenSurface && SURFACE_META[surface]) {
      const openBtn = el("button", {
        cls: "dr-btn",
        text: "Open",
        attrs: { type: "button", "data-dr-open": surface },
      });
      openBtn.addEventListener("click", () => {
        try {
          // Field 2026-10-14: Open on a decision landed at the top of Decision Space, collapsed, so
          // a validated decision looked unopenable. Name the decision so the panel lands on its row.
          const entryId = String(item?.id || item?.entry_id || "");
          if (surface === "decision_space" && entryId) {
            bindDecisionSpaceFocus();
            publishBus(TOPICS.REQUEST_OPEN_PANEL, { id: "decision_space", entry_id: entryId, source: "decision_register" });
          } else onOpenSurface(surface, item);
        } catch {
          /* deep-link is best-effort */
        }
      });
      wrap.appendChild(openBtn);
    }
    return wrap;
  }

  async function runStepDecision(item, decision) {
    if (!onStepDecision) return;
    setStatus(`Submitting ${decision} for ${item.id || "row"}…`);
    try {
      const res = await onStepDecision(item, decision);
      if (res === false) {
        // Cancelled / no-op (e.g. the approver dismissed the note prompt).
        setStatus("");
        return;
      }
      setStatus("Decision recorded.", "ok");
      await refresh();
    } catch (e) {
      setStatus(`Failed: ${e?.message || e}`, "error");
    }
  }

  function renderGroups(decisions) {
    body.innerHTML = "";
    const open = (Array.isArray(decisions) ? decisions : []).filter((d) => d && d.open);
    if (!open.length) {
      // C13 honesty: scope the "clear" claim to the tracked surfaces and point
      // at the two that are not folded in here, so an operator with open EA
      // proposals / vendor links is not told everything is done.
      renderEmpty(
        "No open items in the tracked surfaces. Vendor Links and leftover Governance (Menu) are reviewed in their own panels — check those if you're expecting work.",
        [
          ["Open Vendor Links →", { id: "vendor_links" }],
          ["Open Vendor Catalog →", { id: "vendor_catalog" }],
        ],
      );
      return;
    }
    const bySurface = new Map();
    for (const item of open) {
      const surface = String(item.surface || "other");
      if (!bySurface.has(surface)) bySurface.set(surface, []);
      bySurface.get(surface).push(item);
    }
    const ordered = [
      ...SURFACE_ORDER.filter((s) => bySurface.has(s)),
      ...[...bySurface.keys()].filter((s) => !SURFACE_ORDER.includes(s)),
    ];
    for (const surface of ordered) {
      const items = bySurface.get(surface);
      const meta = SURFACE_META[surface] || { label: surface };
      const group = el("div", { cls: "dr-group", attrs: { "data-dr-group": surface } });
      group.appendChild(
        el("div", { cls: "dr-group-head" }, [
          el("span", { text: meta.label }),
          el("span", { cls: "dr-group-count", text: String(items.length) }),
        ]),
      );
      const list = el("ul", { cls: "dr-list" });
      for (const item of items) {
        const row = el("li", {
          cls: "dr-row",
          attrs: { "data-dr-row": "", "data-surface": surface, "data-id": String(item.id || "") },
        });
        row.appendChild(
          el("span", { cls: "dr-state", text: String(item.state || "open") }),
        );
        row.appendChild(
          el("span", { cls: "dr-summary", text: String(item.summary || item.id || ""), title: String(item.summary || "") }),
        );
        row.appendChild(rowActions(item));
        list.appendChild(row);
      }
      group.appendChild(list);
      body.appendChild(group);
    }
  }

  async function refresh() {
    if (disposed) return;
    const bidCtx = resolveBid(getCurrentBid());
    if (!bidCtx) {
      setCount(0);
      setStatus("");
      renderEmpty("Open a published bid to see its open decisions.", [
        ["Open Versions →", { id: "versions" }],
      ]);
      return;
    }
    try {
      const data = await fetchRegister(bidCtx.project, bidCtx.bid, {
        openOnly: true,
        limit: DEFAULT_LIMIT,
      });
      setCount(data?.open_count, data?.by_surface);
      setStatus("");
      renderGroups(data?.decisions);
    } catch (err) {
      setCount(0);
      setStatus(String(err?.message || err), "error");
      renderEmpty("Could not load the decision register.", [
        ["Open Chat settings →", { id: "chat" }],
      ]);
    }
  }

  // Initial paint + react to bid context changes and this bid's events (same contract the
  // decision strip uses), so the card stays live without a manual reload or a timer.
  void refresh();
  const w = typeof window !== "undefined" ? window : undefined;
  const bus = w && w.eventBus;
  let busUnsub = () => {};
  if (bus && typeof bus.subscribe === "function") {
    const onBus = () => {
      if (!disposed) void refresh();
    };
    const onBidEvent = (event) => {
      const cur = getCurrentBid() || {};
      if (disposed || timer != null || !eventForBid(event, cur.project, cur.bid)) return;
      timer = setTimeout(() => { timer = null; onBus(); }, gatherMs);
    };
    const unsubs = [
      bus.subscribe("bid:context_changed", onBus),
      bus.subscribe("decision:row_added", onBus),
      bus.subscribe(TOPICS.BID_EVENT, onBidEvent),
    ];
    busUnsub = () => {
      for (const unsub of unsubs) {
        try {
          unsub?.();
        } catch {
          /* idempotent */
        }
      }
    };
    void startBidEventsLater();
  }

  function dispose() {
    disposed = true;
    busUnsub();
    try {
      disposeReadiness();
    } catch {
      /* idempotent */
    }
    if (timer != null) {
      clearTimeout(timer);
      timer = null;
    }
    try {
      root.remove();
    } catch {
      /* already detached */
    }
  }

  return { el: root, refresh, dispose };
}
