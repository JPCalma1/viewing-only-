/**
 * Three-pane layout, phase 3 — the right pane's top: Waiting for you (THREE_PANE_LAYOUT.md §3 Right, §9).
 *
 * Lazy, loaded by panes_layout.js only when the layout is on. Adds ONE section at the top of the
 * co-pilot (after its collapse toggle; nothing is moved), above the chat:
 *   - the existing awaits-me line and doors (attachAwaitsMe — this person's roles, bid-keyed);
 *   - one snapshot card per open reprocess ticket: the review's own counts (yield_summary,
 *     diff_summary) above the button to Platform Command, where a person approves.
 * It counts and links; it never approves. Unread says so, never 0. Re-reads on a bid change and the
 * human pulse only, never on a timer. Hidden inline; shown only by the panes stylesheet.
 */
import { AWAITS_NOT_READ_YET, attachAwaitsMe, paintAwaits } from "./awaits_me_face.js";
import { journeyNextLine } from "./journey_next_step.js";
import { maiStepsStore } from "./mai_step_read.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { isProcessableBidPrefix } from "./bid_prefix.js";
import { pathwayButton } from "./pathway_button.js";
import {
  TICKETS_NOT_READ_YET,
  fetchTickets,
  openTicketsByRowGravity,
  ticketRowGravity,
} from "./reprocess_tickets_face.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { bidContext } from "./state/stores.js";
import { tr } from "./i18n.js";
import { THREE_PANE_RIGHT_TITLE } from "./three_pane_doctrine.js";

export const PANES_RIGHT_ATTR = "data-panes-right";
/** Cards shown at most; the rest are on Platform Command. */
export const PANES_TICKET_CARDS = 3;
/** Sprint 5: remembers explicit user collapse of the right pane under `?shell=panes`. */
export const PANES_USER_COLLAPSED_KEY = "luxon.panes.copilot.user_collapsed.v1";

function _isPanesWide1280(doc, opts = {}) {
  if (typeof opts.isWide1280 === "function") return Boolean(opts.isWide1280());
  const win = doc?.defaultView || (typeof window !== "undefined" ? window : null);
  try {
    if (typeof win?.matchMedia === "function" && win.matchMedia("(min-width: 1280px)").matches) return true;
  } catch {
    /* ignore */
  }
  return Number(win?.innerWidth || 0) >= 1280;
}

/**
 * Sprint 5: when `?shell=panes` mounts at `>=1280px`, default `.spine-copilot` to expanded
 * (respecting explicit user collapse on this device) so all three panes are visible on arrival.
 */
export function applyPanesDefaultCopilotOpen(doc, copilot, opts = {}) {
  if (!doc || !copilot) return;
  const toggle = copilot.querySelector(":scope > .spine-copilot-toggle");
  const storage =
    opts.storage !== undefined
      ? opts.storage
      : typeof localStorage !== "undefined"
        ? localStorage
        : null;
  if (toggle && !toggle.dataset.panesUserCollapseWired) {
    toggle.dataset.panesUserCollapseWired = "1";
    toggle.addEventListener("click", (ev) => {
      // Only record explicit user clicks, not programmatic sweep/test toggles unless user-initiated.
      if (ev && ev.isTrusted === false && ev.detail === 0 && opts.trackProgrammaticClicks === false) return;
      try {
        const collapsedAfter = copilot.getAttribute("data-collapsed") === "1";
        storage?.setItem?.(PANES_USER_COLLAPSED_KEY, collapsedAfter ? "1" : "0");
      } catch {
        /* ignore */
      }
    });
  }
  const isPanes = doc.documentElement?.getAttribute("data-layout") === "panes";
  if (!isPanes || !_isPanesWide1280(doc, opts)) return;
  let userCollapsed = false;
  try {
    userCollapsed = storage?.getItem?.(PANES_USER_COLLAPSED_KEY) === "1";
  } catch {
    userCollapsed = false;
  }
  if (userCollapsed) return;
  if (copilot.getAttribute("data-collapsed") === "1") {
    const win = doc.defaultView || (typeof window !== "undefined" ? window : null);
    if (typeof win?.__luxonExpandCopilot === "function") {
      win.__luxonExpandCopilot();
    } else {
      copilot.removeAttribute("data-collapsed");
      toggle?.setAttribute("aria-expanded", "true");
    }
  }
}

function _diffTotals(ticket) {
  const diff = ticket?.diff_summary && typeof ticket.diff_summary === "object" ? ticket.diff_summary : {};
  const blocks = Object.values(diff).filter((b) => b && typeof b === "object");
  if (!blocks.length) return null;
  const sum = (k) => blocks.reduce((n, b) => n + (Number.isFinite(Number(b[k])) ? Number(b[k]) : 0), 0);
  return { added: sum("added"), changed: sum("changed"), removed: sum("removed") };
}

/**
 * What a ticket's review says, in one line (THREE_PANE_LAYOUT.md §9 card states). Never a made-up 0.
 * @param {object} ticket
 * @returns {string}
 */
export function ticketSnapshotLine(ticket) {
  const id = String(ticket?.ticket_id || "");
  if (id.startsWith("rpt-forced") || String(ticket?.trigger || "") === "forced") return tr("Forced — no review to show");
  if (ticket?.report_pending === true) return tr("Review still running — counts arrive when it finishes");
  const totals = _diffTotals(ticket);
  if (!totals) {
    // A review whose report failed is written with an empty yield (dry_run.py, dry_run_fail.py): it
    // says nothing about what is live, so it must not read as a first version (review).
    const ys = ticket?.yield_summary && typeof ticket.yield_summary === "object" ? ticket.yield_summary : {};
    const y = ys.yield && typeof ys.yield === "object" ? ys.yield : {};
    if (!Object.keys(y).length) return tr("Review did not finish — Platform Command names why");
    return tr("First version — nothing live to compare");
  }
  const rows = ticketRowGravity(ticket);
  let out = tr("{n} rows unlocked · {a} added · {c} changed · {r} removed vs live");
  for (const [k, v] of [
    ["{n}", rows == null ? tr("not read") : rows],
    ["{a}", totals.added],
    ["{c}", totals.changed],
    ["{r}", totals.removed],
  ]) {
    out = out.replaceAll(k, String(v));
  }
  return out;
}

/**
 * Mount once the co-pilot exists, however late it mounts. With a finite `timeoutMs`, resolves null after it.
 * @param {Document} [doc]
 * @param {{ timeoutMs?: number, isVisible?: () => boolean, fetchTicketsFn?: Function, gatewayJson?: Function }} [opts]
 * @returns {Promise<HTMLElement|null>}
 */
export function mountPanesRight(doc = document, opts = {}) {
  const timeoutMs = opts.timeoutMs ?? Infinity;
  return new Promise((resolve) => {
    let done = false;
    let observer = null;
    let timer = null;
    const finish = (value) => {
      if (done) return;
      done = true;
      observer?.disconnect();
      if (timer) clearTimeout(timer);
      resolve(value);
    };
    const tryMount = () => {
      const copilot = doc.querySelector('.luxon-shell-root[data-spine="1"] .spine-copilot');
      if (!copilot) return false;
      finish(_mount(doc, copilot, opts));
      return true;
    };
    if (tryMount()) return;
    observer = new MutationObserver(() => void tryMount());
    observer.observe(doc.body || doc.documentElement, { childList: true, subtree: true });
    if (Number.isFinite(timeoutMs)) timer = setTimeout(() => finish(null), timeoutMs);
  });
}

function _mount(doc, copilot, opts) {
  applyPanesDefaultCopilotOpen(doc, copilot, opts);
  const existing = copilot.querySelector(`:scope > [${PANES_RIGHT_ATTR}]`);
  if (existing) return existing;
  const section = doc.createElement("section");
  section.setAttribute(PANES_RIGHT_ATTR, "");
  section.setAttribute("aria-label", tr(THREE_PANE_RIGHT_TITLE));
  section.style.display = "none";
  // Seen only where panes applies and the co-pilot is open; nothing is read for a hidden pane (P9).
  const shown =
    typeof opts.isVisible === "function" ? opts.isVisible : () => section.isConnected && section.getClientRects().length > 0;

  const title = doc.createElement("span");
  title.dataset.panesRightTitle = "";
  title.textContent = tr(THREE_PANE_RIGHT_TITLE);

  // Every read is keyed by the open bid's prefix, as on Platform Command.
  const prefix = () => {
    try {
      return selectBidPrefix() || "";
    } catch {
      return "";
    }
  };

  // K3: the same next step the rail and the middle strip name. Text only; no reading says nothing.
  const journey = doc.createElement("p");
  journey.dataset.panesJourneyNext = "";
  const paintJourney = () => {
    const line = journeyNextLine(prefix());
    journey.textContent = line;
    journey.hidden = !line;
  };
  maiStepsStore.listen(paintJourney);

  // Waiting for you: the existing awaits face; a placeholder speaks while it has painted nothing.
  const awaitsHost = doc.createElement("div");
  awaitsHost.dataset.panesAwaits = "";
  const empty = doc.createElement("p");
  empty.dataset.panesAwaitsEmpty = "";
  const paintEmpty = () => {
    empty.hidden = awaitsHost.childElementCount > 0;
    // Only a real bid (a prefix with a bid segment) can have anything read — a
    // bare project root or no bid says open one first, never "nothing read yet".
    empty.textContent = isProcessableBidPrefix(prefix()) ? tr(AWAITS_NOT_READ_YET) : tr("No bid open");
  };
  new MutationObserver(paintEmpty).observe(awaitsHost, { childList: true });
  const awaits = attachAwaitsMe(awaitsHost, { isVisible: shown, gatewayJson: opts.gatewayJson });

  // Snapshot cards: what each open review would change, above the door to its approval.
  const cards = doc.createElement("div");
  cards.dataset.panesTickets = "";
  // A bid switch clears both at once, so the bid left behind never shows under the new one (P3).
  let paintedFor = prefix();
  bidContext.subscribe(() => {
    const now = prefix();
    if (now !== paintedFor) {
      paintedFor = now;
      paintAwaits(awaitsHost, null);
      awaitsHost.replaceChildren();
      cards.replaceChildren();
    }
    paintEmpty();
    paintJourney();
  });
  let asked = 0;
  const refreshTickets = async () => {
    const pfx = prefix();
    const mine = ++asked;
    if (!pfx) {
      cards.replaceChildren();
      return;
    }
    const face = await (opts.fetchTicketsFn || fetchTickets)(pfx);
    // A late answer for the bid the person left never paints onto the new one (pre-mortem P3).
    if (mine !== asked || prefix() !== pfx) return;
    cards.replaceChildren();
    if (!face) {
      const line = doc.createElement("p");
      line.dataset.panesTicketsUnread = "";
      line.textContent = tr(TICKETS_NOT_READ_YET);
      cards.appendChild(line);
      return;
    }
    for (const ticket of openTicketsByRowGravity(face.tickets).slice(0, PANES_TICKET_CARDS)) {
      const card = doc.createElement("div");
      card.dataset.panesTicket = String(ticket.ticket_id || "");
      const head = doc.createElement("span");
      head.dataset.panesTicketHead = "";
      head.textContent = `${tr("Reprocess review")} · ${String(ticket.dry_run_id || ticket.ticket_id || "")}`;
      const said = doc.createElement("span");
      said.dataset.panesTicketLine = "";
      said.textContent = ticketSnapshotLine(ticket);
      card.append(head, said, pathwayButton(tr("Review / Approve on Platform Command →"), { id: "manufacturing" }, { quiet: true, document: doc }));
      cards.appendChild(card);
    }
  };
  subscribeBidContext({
    isVisible: shown,
    refresh: () => void refreshTickets(),
    also: ["decision:row_added", "ingest:row_added"],
  });
  const read = () => {
    awaits.note();
    void refreshTickets();
  };

  section.append(title, journey, awaitsHost, empty, cards);
  paintJourney();
  const toggle = copilot.querySelector(":scope > .spine-copilot-toggle");
  if (toggle) toggle.after(section);
  else copilot.prepend(section);
  paintEmpty();
  // Push 2: My work today, across recent bids, at the top of the pane (lazy, like the queue below).
  void import("./my_work_face.js")
    .then((m) => m.mountMyWork(section, { isVisible: shown }))
    .catch(() => {
      /* the per-bid awaits face still works */
    });
  // Sprint 7: lazy-load the AI Transformation Queue above the reprocess ticket cards.
  void import("./panes_right_transforms.js")
    .then((m) => m.mountPanesRightTransforms(section, { document: doc }))
    .catch(() => {
      /* the awaits face and ticket cards still work */
    });
  // Read when the pane comes into view: opening the co-pilot, or a window grown past 1280px.
  const View = doc.defaultView?.IntersectionObserver;
  if (typeof View === "function") {
    let seen = false;
    new View((entries) => {
      const now = entries.some((e) => e.isIntersecting);
      if (now && !seen) read();
      seen = now;
    }).observe(section);
  } else if (shown()) {
    read();
  }
  return section;
}
