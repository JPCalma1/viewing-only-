/**
 * Header presence stack — overlapping initials when 2+ people are online.
 *
 * Hidden when alone or cold (no project). Self-only stays on the existing
 * identity avatar; this stack is the multi-user glance only.
 */

import * as eventBus from "./event_bus.js";
import { startPresenceSession } from "./presence_client.js";
import { tr } from "./i18n.js";

const STYLE_ID = "luxon-presence-stack-styles";
const CSS = `
  .id-header-presence-stack {
    display: inline-flex;
    align-items: center;
    flex-direction: row-reverse;
    margin-left: 4px;
    margin-right: 2px;
  }
  .id-header-presence-stack[hidden] { display: none !important; }
  .id-header-presence-avatar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.45rem;
    height: 1.45rem;
    border-radius: 50%;
    background: linear-gradient(135deg, #3a5a7a, #5a9ae2);
    color: #fff;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 700;
    border: 2px solid rgba(18, 20, 26, 0.96);
    margin-left: -0.35rem;
    box-sizing: border-box;
  }
  .id-header-presence-avatar:last-child { margin-left: 0; }
  .id-header-presence-count {
    font-size: var(--lux-fs-xs, 0.8rem);
    color: #9aa0a6;
    margin-left: 4px;
    white-space: nowrap;
  }
`;

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const styleEl = doc.createElement("style");
  styleEl.id = STYLE_ID;
  styleEl.textContent = CSS;
  doc.head.appendChild(styleEl);
}

/** Face name: own email if the gateway sent it, else initials. Never invent a peer email. */
export function presenceFaceName(u) {
  return String(u?.email || u?.initials || "?").trim() || "?";
}

/**
 * Pure paint of an online list into a host.
 * @param {HTMLElement} host
 * @param {Array<{email?:string,initials?:string,bid?:string}>} online
 * @param {Document} [doc]
 */
export function renderPresenceStack(host, online, doc = document) {
  if (!host) return;
  ensureStyles(doc);
  host.replaceChildren();
  const list = Array.isArray(online) ? online : [];
  // Hide when alone — identity avatar already shows self.
  if (list.length <= 1) {
    host.hidden = true;
    host.setAttribute("aria-hidden", "true");
    return;
  }
  host.hidden = false;
  host.removeAttribute("aria-hidden");
  host.className = "id-header-presence-stack";
  host.setAttribute("role", "group");
  host.setAttribute("aria-label", tr("Online on this project"));
  host.title = list.map((u) => presenceFaceName(u)).join("\n");

  const maxShow = 4;
  const shown = list.slice(0, maxShow);
  for (const u of shown) {
    const av = doc.createElement("span");
    av.className = "id-header-presence-avatar";
    av.textContent = String(u.initials || "?").slice(0, 2);
    av.title = [presenceFaceName(u), u.bid ? `bid: ${u.bid}` : ""].filter(Boolean).join(" · ");
    host.appendChild(av);
  }
  if (list.length > maxShow) {
    const more = doc.createElement("span");
    more.className = "id-header-presence-count";
    more.textContent = `+${list.length - maxShow}`;
    host.appendChild(more);
  }
}

/**
 * Live-mount presence into an identity-header slot.
 * @param {HTMLElement} slot
 * @param {object} [opts]
 * @returns {() => void} dispose
 */
export function mountPresenceStack(slot, opts = {}) {
  if (!slot) return () => {};
  // Header mounts after the panel listener. main.js is over the file budget. The arrival rides a
  // lazy chunk (with the one writer it selects through, PHASE_40 §4), so the entry does not carry it.
  const search = opts.search ?? (typeof location !== "undefined" ? location.search : "");
  if (/[?&]panel=/.test(search)) {
    void import("./compass_arrival.js")
      .then((m) => m.arriveFromCompassLink({
        search,
        publish: opts.publish || ((topic, payload) => eventBus.publish(topic, payload)),
      }))
      .catch(() => {
        /* a compass link is best-effort; the header still mounts */
      });
  }
  const doc = opts.document || slot.ownerDocument || document;
  ensureStyles(doc);
  slot.className = "id-header-presence-stack";
  slot.hidden = true;

  const session = startPresenceSession({
    onOnline: (online) => renderPresenceStack(slot, online, doc),
    getStage: opts.getStage,
  });

  return () => {
    try {
      session.dispose();
    } catch {
      /* idempotent */
    }
    try {
      slot.replaceChildren();
      slot.hidden = true;
    } catch {
      /* idempotent */
    }
  };
}
