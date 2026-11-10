import { tr } from "./i18n.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import * as bus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { watchBidEvents } from "./bid_events_stream.js";

const STATES = {
  sourced: () => tr("read"), read: () => tr("read"), claimed: () => tr("claimed"),
  decided: () => tr("decided"), committed: () => tr("committed"), installed: () => tr("installed"),
  superseded: () => tr("superseded"), withdrawn: () => tr("withdrawn"), expired: () => tr("expired"),
  unread: () => tr("unread"),
};
const said = (value) => String(value || "").trim() || tr("unread");
const state = (value) => (STATES[value] || STATES.unread)();

async function gatewayRead(path) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw Error("gateway_unconfigured");
  return fetchWithDeadline(auth.gatewayUrl.replace(/\/+$/, "") + path, {
    headers: { Authorization: auth.authorization }, cache: "no-store", mode: "cors",
  });
}

export function mountTruthStream(host, button, opts) {
  const doc = host.ownerDocument;
  const stream = doc.createElement("div");
  stream.style.cssText = "white-space:normal;overflow-wrap:anywhere";
  stream.hidden = true;
  stream.setAttribute("aria-live", "polite");
  host.appendChild(stream);
  const prefix = String(opts.prefix || "").replace(/^\/+|\/+$/g, "");
  const path = opts.path || `/v1/decision-space/truth?prefix=${encodeURIComponent(prefix)}&subject=${encodeURIComponent(opts.subject || "")}`;
  let sequence = 0;
  let unread = false;
  async function refresh() {
    const turn = ++sequence;
    try {
      const response = await (opts.fetcher || gatewayRead)(path);
      if (!response.ok) throw Error(`HTTP ${response.status}`);
      const reading = await response.json();
      if (turn !== sequence || !host.isConnected) return;
      const history = Array.isArray(reading.history) ? reading.history : [];
      unread = false;
      host.setAttribute("data-truth-chip", reading.state || "unread");
      button.textContent = `${tr("Truth stream")} · ${state(reading.state)}`;
      stream.replaceChildren();
      if (!history.length) stream.textContent = tr("unread");
      for (const event of history) {
        const line = doc.createElement("div");
        const detail = event.detail || {};
        line.textContent = `${state(event.state)} · ${said(event.server_time || event.started_at)} · ${tr("by")} ${said(event.by)}`;
        if (event.state === "claimed") {
          line.textContent += ` · ${tr("valid until")} ${said(detail.valid_until)} · ${said(detail.currency)} · ${said(Array.isArray(detail.scope) ? detail.scope.join(", ") : detail.scope)}`;
        }
        stream.appendChild(line);
      }
    } catch {
      if (turn !== sequence || !host.isConnected) return;
      host.setAttribute("data-truth-chip", "unread");
      unread = true;
      button.textContent = tr("Truth unread — retry");
      stream.textContent = tr("Stream not read. Check gateway access, then retry.");
    }
  }
  let unwatch = () => {};
  let unsubscribe = () => {};
  let observer;
  function stop() {
    ++sequence;
    unwatch();
    unsubscribe();
    observer?.disconnect();
  }
  return {
    async toggle() {
      if (unread && !stream.hidden) return refresh();
      stream.hidden = !stream.hidden;
      opts.onOpen?.(!stream.hidden);
      button.setAttribute("aria-expanded", String(!stream.hidden));
      if (stream.hidden) return stop();
      unsubscribe = bus.subscribe(TOPICS.BID_EVENT, (event) => {
        if (!host.isConnected) return stop();
        if (String(event?.prefix || "").replace(/^\/+|\/+$/g, "") !== prefix) return;
        if (event.resync || event.journeys?.includes("truth")) void refresh();
      });
      if (!opts.fetcher) unwatch = watchBidEvents(prefix);
      observer = new MutationObserver(() => { if (!host.isConnected) stop(); });
      observer.observe(doc.body, { childList: true, subtree: true });
      await refresh();
      if (!stream.hidden && host.isConnected) stream.scrollIntoView?.({ block: "nearest" });
    },
  };
}
