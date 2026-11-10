/**
 * NS-223. A clash marked unresolved is highlighted with its row, and each
 * pin opens connection:<id>. The page opt-in is off unless ?fit_connection=1,
 * localStorage luxon.fit_connection, or window.__LUXON_FIT_CONNECTION.
 * Off leaves the routing pins as they are. Open does not call this.
 */

import { tr } from "../i18n.js";
import * as eventBus from "../event_bus.js";

const ON = new Set(["1", "true", "yes", "on"]);

function flagOn(raw) {
  return ON.has(String(raw ?? "").trim().toLowerCase());
}

function fitConnectionEnabled(search) {
  try {
    if (typeof window !== "undefined" && flagOn(window.__LUXON_FIT_CONNECTION)) return true;
    const params = new URLSearchParams(
      search != null ? String(search) : (typeof window !== "undefined" ? window.location?.search || "" : ""),
    );
    if (flagOn(params.get("fit_connection"))) return true;
    if (typeof window !== "undefined") return flagOn(window.localStorage?.getItem("luxon.fit_connection"));
  } catch {
    return false;
  }
  return false;
}

function paintFitConnection(host, fitRows, pins, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  const el = doc.createElement("div");
  el.setAttribute("data-fit-connection", "1");
  for (const row of Array.isArray(fitRows) ? fitRows : []) {
    const buffer = String(row?.buffer || "").trim().toLowerCase();
    const mark = String(row?.mark || "").trim().toLowerCase();
    if (buffer !== "clash" || mark !== "unresolved") continue;
    const key = String(row?.component_key || row?.id || "").trim();
    if (!key) continue;
    const line = doc.createElement("div");
    line.dataset.fitHighlight = "unresolved";
    line.dataset.fitKey = key;
    const rowText = String(row?.row || key).trim();
    line.textContent = `${tr("unresolved clash")} ${rowText}`;
    el.appendChild(line);
  }
  for (const pin of Array.isArray(pins) ? pins : []) {
    const id = String(pin?.connection_point_id || pin?.id || "").trim();
    if (!id) continue;
    const btn = doc.createElement("button");
    btn.type = "button";
    const subject = `connection:${id}`;
    btn.dataset.connectionRow = subject;
    btn.textContent = tr("Open connection");
    btn.addEventListener("click", () => {
      btn.dataset.connectionOpened = subject;
      try {
        eventBus.publish("request:open_panel", {
          id: "ea",
          eaSection: "routing",
          subject,
        });
      } catch {
        /* the button still names the connection row */
      }
    });
    el.appendChild(btn);
  }
  host.appendChild(el);
  return el;
}

/**
 * NS-223 audit 11-09 (B7): the routing overlay's EA section is the real
 * caller. A pin publishes request:open_panel {id:"ea", eaSection:"routing",
 * subject:"connection:<id>"} through the event bus module; the drawer hands
 * the subject to openSection, which parks it here for the next routing
 * render, and takeRoutingSubject reads it (persisting across refreshes — H6 NS-223).
 */
let _routingSubject = null;

export function setRoutingSubject(subject) {
  _routingSubject = subject || null;
}

/**
 * H6 NS-223: the subject persists across EA refreshes. Consuming it on the
 * first take meant the second refresh re-rendered the routing section with a
 * null subject and wiped the connection banner. It now clears only when
 * openSection sets a new subject (or none).
 */
export function takeRoutingSubject() {
  return _routingSubject || null;
}

/** Mount the lens and read a connection subject on the routing section. */
export function paintRoutingConnectionLens(host, { fitRows, pins, subject, document: doc, search } = {}) {
  if (!host) return null;
  paintFitConnectionIfEnabled(host, fitRows, pins, { document: doc, search });
  const text = String(subject || "").trim();
  if (!text.startsWith("connection:")) return null;
  // H6 NS-223: the banner is part of the opt-in face — off paints nothing.
  if (!fitConnectionEnabled(search)) return null;
  const want = text.slice("connection:".length).trim();
  const rows = Array.isArray(pins) ? pins : [];
  const hit = rows.find((r) => String(r?.connection_point_id || r?.id || "").trim() === want);
  const banner = (doc || host.ownerDocument || document).createElement("div");
  banner.setAttribute("data-connection-subject", text);
  banner.className = "ea-section-summary";
  if (hit) {
    const scene = String(hit.scene_id || "?");
    const discipline = String(hit.discipline || "").trim() || tr("no discipline");
    banner.textContent = tr("Connection {id} · scene {scene} · {discipline}")
      .replace("{id}", want)
      .replace("{scene}", scene)
      .replace("{discipline}", discipline);
  } else {
    banner.textContent = tr("Connection {id} — no anchor row in this publish").replace("{id}", want);
  }
  host.appendChild(banner);
  return banner;
}

export function paintFitConnectionIfEnabled(host, fitRows, pins, opts = {}) {
  if (!fitConnectionEnabled(opts.search)) return null;
  return paintFitConnection(host, fitRows, pins, opts);
}
