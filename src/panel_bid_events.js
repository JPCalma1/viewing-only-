/** Lane 5b + N9: bounded event coalescing for the active bid, with no panel polling. */
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { ownerPrefix } from "./bid_prefix.js";
import { tr } from "./i18n.js";

const clean = (prefix) => ownerPrefix(String(prefix || "").trim().replace(/^\/+|\/+$/g, ""));

// Keep the long-lived stream outside the entry chunk. A late import still releases its watch.
async function watchLater(prefix, onStatus) {
  const stream = await import("./bid_events_stream.js");
  return stream.watchBidEvents(prefix, onStatus);
}

/** Subscribe to server changes; sync follows a panel selection and dispose releases everything. */
export function followPanelBidEvents({
  host, getPrefix, refresh, isVisible = () => true, bus = eventBus, watch = watchLater,
  matchChildren = false,
}) {
  const note = host.ownerDocument.createElement("div");
  note.className = "vlink-why";
  note.dataset.bidLiveStatus = "1";
  note.hidden = true;
  const label = host.ownerDocument.createElement("span");
  label.textContent = tr("Live updates are unavailable. The displayed data may be out of date.");
  const retry = host.ownerDocument.createElement("button");
  retry.type = "button";
  retry.className = "panel-quick-btn";
  retry.textContent = tr("Refresh now");
  note.append(label, " ", retry);
  host.appendChild(note);
  let stopped = false;
  let prefix = "";
  let generation = 0;
  let unwatch = () => {};
  let timer = null;
  let reading = false;
  let pending = false;
  let matchChildPrefixes = Boolean(matchChildren);

  function sync() {
    const next = clean(getPrefix());
    if (stopped || next === prefix) return;
    prefix = next;
    const mine = ++generation;
    unwatch();
    unwatch = () => {};
    pending = false;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    note.hidden = true;
    if (!prefix) return;
    let missed = false;
    const onStatus = (value) => {
      if (stopped || mine !== generation) return;
      note.hidden = value !== "unavailable";
      if (value === "unavailable") missed = true;
      if (value === "live" && missed) { missed = false; schedule(); }
    };
    Promise.resolve(watch(prefix, onStatus)).then((off) => {
      if (stopped || mine !== generation) off?.();
      else unwatch = off || (() => {});
    }).catch(() => onStatus("unavailable"));
  }

  async function read() {
    timer = null;
    sync();
    if (stopped || !prefix || !isVisible()) return;
    if (reading) { pending = true; return; }
    pending = false;
    reading = true;
    try { await refresh(); }
    catch { if (!stopped) note.hidden = false; }
    finally {
      reading = false;
      if (pending && !stopped) schedule();
    }
  }

  function schedule() {
    if (timer === null) timer = setTimeout(read, 120);
  }
  retry.addEventListener("click", read);
  const offEvent = bus.subscribe(TOPICS.BID_EVENT, (event) => {
    sync();
    // Existing consumers use the stream's fallback clock. These panels only read real events.
    const eventPrefix = clean(event?.prefix);
    const matches = eventPrefix === prefix
      || (matchChildPrefixes && eventPrefix.startsWith(`${prefix}/`));
    if (!stopped && !event?.fallback && prefix && matches && isVisible()) schedule();
  });
  const offContext = bus.subscribe("bid:context_changed", sync);
  sync();
  return {
    sync,
    setMatchChildren(value) { matchChildPrefixes = Boolean(value); },
    dispose() {
      if (stopped) return;
      stopped = true;
      generation += 1;
      if (timer !== null) clearTimeout(timer);
      offEvent();
      offContext();
      unwatch();
      retry.removeEventListener("click", read);
      note.remove();
    },
  };
}

/**
 * N9: a surface that used to poll on its own clock. It reads on the bid's server events and on
 * the stream's `resync` / `fallback` ticks (so it still refreshes while the stream is down);
 * `refreshOnChange` also reads when the followed bid changes. No banner; `onStatus` hears the
 * stream status ("connecting" · "live" · "unavailable", "idle" with no bid).
 */
export function followBidPulse({
  getPrefix, refresh, isVisible = () => true, bus = eventBus, watch = watchLater,
  onStatus = () => {}, refreshOnChange = false, gatherMs = 120,
}) {
  let stopped = false;
  let prefix = "";
  let generation = 0;
  let unwatch = () => {};
  let timer = null;
  let reading = false;
  let pending = false;

  function sync() {
    const next = clean(getPrefix());
    if (stopped || next === prefix) return;
    prefix = next;
    const mine = ++generation;
    unwatch();
    unwatch = () => {};
    if (!prefix) { onStatus("idle"); return; }
    Promise.resolve(watch(prefix, (value) => {
      if (!stopped && mine === generation) onStatus(value);
    })).then((off) => {
      if (stopped || mine !== generation) off?.();
      else unwatch = off || (() => {});
    }).catch(() => { if (!stopped && mine === generation) onStatus("unavailable"); });
    if (refreshOnChange) schedule();
  }

  async function read() {
    timer = null;
    if (stopped || !prefix || !isVisible()) return;
    if (reading) { pending = true; return; }
    pending = false;
    reading = true;
    try { await refresh(); }
    catch { /* the next event or fallback tick reads again */ }
    finally {
      reading = false;
      if (pending && !stopped) schedule();
    }
  }

  function schedule() {
    if (timer === null && !stopped) timer = setTimeout(read, gatherMs);
  }
  const offEvent = bus.subscribe(TOPICS.BID_EVENT, (event) => {
    sync();
    if (!stopped && prefix && clean(event?.prefix) === prefix && isVisible()) schedule();
  });
  const offContext = bus.subscribe("bid:context_changed", sync);
  sync();
  return {
    sync,
    dispose() {
      if (stopped) return;
      stopped = true;
      generation += 1;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      offEvent();
      offContext();
      unwatch();
    },
  };
}
