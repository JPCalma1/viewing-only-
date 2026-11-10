/**
 * Seven shared screen state components (18 §5.2; NS-197).
 * Every refusal or error renders with a fix and an action button; missing action counts state:dead_end.
 */

import * as eventBus from "../event_bus.js";
import { TOPICS } from "../event_topics.js";
import { tr } from "../i18n.js";
import { paintFault } from "../ui/fault.js";
import { paintVacant } from "../ui/vacant.js";

function _doc(opts) {
  return opts && opts.document ? opts.document : typeof document !== "undefined" ? document : null;
}

function _fmt(s, params) {
  let out = tr(s);
  if (params && typeof params === "object") {
    for (const [k, v] of Object.entries(params)) {
      out = out.replaceAll(`{${k}}`, String(v ?? ""));
    }
  }
  return out;
}

function _btn(doc, label, onClick, attr = "") {
  const b = doc.createElement("button");
  b.type = "button";
  b.textContent = label;
  if (attr) b.setAttribute(attr, "");
  if (typeof onClick === "function") b.addEventListener("click", onClick);
  return b;
}

function _noteDeadEnd(panelId) {
  eventBus.publish(TOPICS.NAVIGATION_PANEL_CHANGED, {
    panelId: "",
    deadEndPanel: String(panelId || "unknown"),
  });
}

export function paintLoading(opts = {}) {
  const doc = _doc(opts);
  if (!doc) return null;
  const root = doc.createElement("div");
  root.dataset.screenState = "loading";
  const count = Math.max(1, Number(opts.rows) || 3);
  for (let i = 0; i < count; i += 1) {
    const r = doc.createElement("div");
    r.dataset.skeletonRow = String(i + 1);
    root.appendChild(r);
  }
  if (opts.overBudget && opts.p50) {
    const note = doc.createElement("div");
    note.textContent = _fmt("Still loading · usually {p50}", { p50: String(opts.p50) });
    root.appendChild(note);
  }
  return root;
}

export function paintEmpty(opts = {}) {
  const doc = _doc(opts);
  if (!doc) return null;
  const pathway = opts.pathway || (opts.actionLabel ? _btn(doc, tr(opts.actionLabel), opts.onAction) : null);
  const el = paintVacant({ ...opts, document: doc, pathway });
  if (el) el.dataset.screenState = "empty";
  return el;
}

export function paintUnread(opts = {}) {
  const doc = _doc(opts);
  const n = Number(opts.count) || 0;
  if (!doc || n <= 0) return null;
  const root = doc.createElement("div");
  root.dataset.screenState = "unread";
  const span = doc.createElement("span");
  span.textContent = _fmt("unread ({n})", { n });
  root.appendChild(span);
  root.appendChild(_btn(doc, opts.label ? tr(opts.label) : tr("Open"), opts.onOpen));
  return root;
}

export function paintError(opts = {}) {
  const doc = _doc(opts);
  if (!doc) return null;
  const hasAction = Boolean(opts.pathway || opts.actionLabel || typeof opts.onAction === "function");
  if (!hasAction) _noteDeadEnd(opts.panelId || opts.code || "error");
  const pathway =
    opts.pathway ||
    _btn(
      doc,
      opts.actionLabel ? tr(opts.actionLabel) : tr("Retry"),
      opts.onAction || (() => eventBus.publish(TOPICS.REQUEST_OPEN_PANEL, { id: "versions" })),
    );
  const el = paintFault({
    document: doc,
    does: opts.code ? _fmt(opts.code, opts.params) : "",
    next: opts.fix ? _fmt(opts.fix, opts.params) : "",
    basis: opts.basis,
    pathway,
  });
  if (el) el.dataset.screenState = "error";
  return el;
}

export function paintRefused(opts = {}) {
  const doc = _doc(opts);
  if (!doc) return null;
  const hasAction = Boolean(opts.pathway || typeof opts.onAsk === "function" || typeof opts.onBids === "function");
  if (!hasAction) _noteDeadEnd(opts.panelId || opts.view || "refused");
  const root = doc.createElement("div");
  root.dataset.screenState = "refused";
  const msg = doc.createElement("p");
  msg.textContent = _fmt("This {view} on {bid} is not shared with you. {owner} assigns roles.", {
    view: String(opts.view || "view"),
    bid: String(opts.bid || "this bid"),
    owner: String(opts.owner || "Project Owner"),
  });
  root.appendChild(msg);
  root.appendChild(
    _btn(
      doc,
      tr("Ask for a role"),
      opts.onAsk || (() => eventBus.publish(TOPICS.REQUEST_OPEN_PANEL, { id: "help", source: "refused_ask_role" })),
    ),
  );
  root.appendChild(
    _btn(
      doc,
      tr("Go to My bids"),
      opts.onBids || (() => eventBus.publish(TOPICS.REQUEST_OPEN_PANEL, { id: "versions", source: "refused_my_bids" })),
    ),
  );
  return root;
}

export function paintStale(opts = {}) {
  const doc = _doc(opts);
  if (!doc) return null;
  const root = doc.createElement("div");
  root.dataset.screenState = "stale";
  const run = String(opts.newerRun || "latest");
  const span = doc.createElement("span");
  span.textContent = _fmt("As of {asOf} · newer run {run} exists", {
    asOf: String(opts.asOf || "now"),
    run,
  });
  root.appendChild(span);
  root.appendChild(
    _btn(
      doc,
      _fmt("Open run {run}", { run }),
      opts.onOpenRun || (() => eventBus.publish(TOPICS.REQUEST_OPEN_PANEL, { id: "versions", run })),
    ),
  );
  return root;
}

export function paintOffline(opts = {}) {
  const doc = _doc(opts);
  if (!doc) return null;
  const root = doc.createElement("div");
  root.dataset.screenState = "offline";
  const span = doc.createElement("span");
  span.textContent = _fmt("Live updates paused · as of {asOf}", {
    asOf: String(opts.asOf || "now"),
  });
  root.appendChild(span);
  root.appendChild(_btn(doc, tr("Retry now"), opts.onRetry, "data-stream-retry"));
  return root;
}
