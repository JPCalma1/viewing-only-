/**
 * Catch desk — one Platform Command surface for the stream.
 * EVENT_CATCH.md. Wraps existing hosts. Never invents a count.
 */
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { WAIT_TICKET_VERSIONS_LABEL } from "./process_vocabulary.js";
import {
  EVENT_CATCH_ABSENT,
  EVENT_CATCH_GLM_GLANCE,
  EVENT_CATCH_OE,
  EVENT_CATCH_ONE_LINER,
} from "./event_catch_talk.js";
import { catchLeansLine, catchYieldBits, leanReading, yieldEngineBlock } from "./event_catch_face.js";
import { ensureCatchDeskStyles } from "./catch_desk_chrome.js";
import { COMMAND_CATCH_JOIN_ID, paintCatchJoinOn } from "./tuesday_rail_catch_join.js";
import { paintTicketDiffCards } from "./ticket_diff_card.js";

export const DESK_ATTR = "data-catch-desk";
export const PACKETS_ATTR = "data-catch-desk-packets";
export const CATCH_NO_OPEN_ATTR = "data-catch-desk-cold";

/** No prefix — not a live desk. Open a bid is the door. Never invent a packet. */
export const CATCH_NO_OPEN =
  "No bid is Open — nothing to catch. Open a bid is the first move. Empty until then is honest.";

export const CATCH_NO_OPEN_PATHWAY = "Open a bid — Versions →";

/**
 * @param {HTMLElement} parent
 * @param {{ document?: Document, tr?: (s: string) => string, pathwayButton?: Function }} [opts]
 */
export function mountCatchDesk(parent, opts = {}) {
  if (!parent) return null;
  const doc = opts.document || parent.ownerDocument;
  const t = typeof opts.tr === "function" ? opts.tr : tr;
  ensureCatchDeskStyles(doc);
  let desk = parent.querySelector(`[${DESK_ATTR}]`);
  if (!desk) {
    desk = doc.createElement("div");
    desk.setAttribute(DESK_ATTR, "1");
    desk.className = "catch-desk";
    parent.appendChild(desk);
  }
  desk.replaceChildren();
  const head = doc.createElement("div");
  head.className = "catch-desk-head";
  const kicker = doc.createElement("div");
  kicker.className = "catch-desk-kicker";
  kicker.textContent = t("Catch desk");
  const title = doc.createElement("div");
  title.className = "catch-desk-title";
  title.textContent = t(EVENT_CATCH_ONE_LINER);
  const oe = doc.createElement("div");
  oe.className = "catch-desk-oe";
  oe.textContent = t(EVENT_CATCH_OE);
  const glance = doc.createElement("div");
  glance.className = "catch-desk-oe";
  glance.textContent = t(EVENT_CATCH_GLM_GLANCE);
  head.append(kicker, title, oe, glance);
  desk.appendChild(head);

  const cold = doc.createElement("div");
  cold.setAttribute(CATCH_NO_OPEN_ATTR, "1");
  cold.className = "catch-desk-card catch-desk-cold";
  cold.dataset.role = "catch-desk-cold";
  const coldLine = doc.createElement("p");
  coldLine.className = "catch-desk-empty";
  coldLine.textContent = t(CATCH_NO_OPEN);
  cold.appendChild(coldLine);
  cold.appendChild(
    pathwayButton(t(CATCH_NO_OPEN_PATHWAY), { id: "versions" }, { document: doc, primary: true }),
  );
  desk.appendChild(cold);
  desk.dataset.catchArmed = "0";

  const packetsCard = _card(doc, t("Packets"));
  const packetsBody = doc.createElement("div");
  packetsBody.setAttribute(PACKETS_ATTR, "1");
  packetsCard.appendChild(packetsBody);
  desk.appendChild(packetsCard);

  return {
    desk,
    slot(kickerText) {
      const card = _card(doc, t(kickerText));
      const body = doc.createElement("div");
      card.appendChild(body);
      desk.appendChild(card);
      return body;
    },
    packetsHost: packetsBody,
    setArmed(armed) {
      setCatchDeskArmed(desk, armed);
    },
  };
}

/**
 * Live desk only after a bid is Open. Cold = one honest card + Open door.
 * @param {HTMLElement|null|undefined} desk
 * @param {boolean} armed
 */
export function setCatchDeskArmed(desk, armed) {
  if (!desk) return null;
  desk.dataset.catchArmed = armed ? "1" : "0";
  return desk;
}

function _card(doc, kickerText) {
  const card = doc.createElement("section");
  card.className = "catch-desk-card";
  const k = doc.createElement("div");
  k.className = "catch-desk-card-kicker";
  k.textContent = kickerText;
  card.appendChild(k);
  return card;
}

/**
 * @param {HTMLElement|null|undefined} host
 * @param {{ catch?: { present?: boolean, line?: string, packets?: object[] } }|null|undefined} state
 * @param {{ document?: Document, tr?: (s: string) => string, pathwayButton?: Function, prefix?: string, canApprove?: boolean }} [opts]
 */
export function paintDeskPackets(host, state, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  const t = typeof opts.tr === "function" ? opts.tr : tr;
  const btn = typeof opts.pathwayButton === "function" ? opts.pathwayButton : pathwayButton;
  const desk = host.closest?.("[data-catch-desk]");
  if (desk) {
    paintCatchJoinOn(desk, state, {
      id: COMMAND_CATCH_JOIN_ID,
      role: "command-catch-join",
      document: doc,
      tr: t,
    });
  }
  host.replaceChildren();
  paintTicketDiffCards(host, state, { prefix: opts.prefix, canApprove: opts.canApprove, document: doc });
  const block = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const packets = block && Array.isArray(block.packets) ? block.packets : [];
  const tickets = state && state.tickets && typeof state.tickets === "object" ? state.tickets : null;
  const applied = Number(tickets && tickets.applied);
  const openN = Number(tickets && tickets.open);
  const stamped =
    Boolean(tickets && tickets.present) &&
    Number.isFinite(applied) &&
    applied > 0 &&
    (!Number.isFinite(openN) || openN === 0);
  const ticketBits = catchYieldBits(yieldEngineBlock(state));
  if (!block || !block.present || !packets.length) {
    if (stamped) {
      const empty = doc.createElement("p");
      empty.className = "catch-desk-empty";
      empty.dataset.catchStamp = "snapshot";
      empty.textContent = t("That stamp wrote the snapshot. Open it on Versions.");
      host.appendChild(empty);
      host.appendChild(
        btn(t("Open Versions — the snapshot is live"), { id: "versions" }, { document: doc, primary: true }),
      );
      return host;
    }
    if (ticketBits.length) {
      const row = doc.createElement("div");
      row.className = "catch-desk-row";
      const measured = doc.createElement("div");
      measured.className = "catch-desk-row-measured";
      measured.textContent = ticketBits.join(" · ");
      const skip = doc.createElement("div");
      skip.className = "catch-desk-row-skip";
      skip.textContent = t("Read the engine split on the ticket before Approve");
      row.append(measured, skip);
      host.appendChild(row);
    } else {
      const empty = doc.createElement("p");
      empty.className = "catch-desk-empty";
      empty.textContent = t(EVENT_CATCH_ABSENT);
      host.appendChild(empty);
    }
    host.appendChild(
      btn(t(WAIT_TICKET_VERSIONS_LABEL), { id: "versions" }, { document: doc, primary: true }),
    );
    return host;
  }
  const list = doc.createElement("div");
  list.className = "catch-desk-packets";
  for (const pkt of packets.slice(0, 8)) {
    if (!pkt || typeof pkt !== "object") continue;
    const row = doc.createElement("div");
    row.className = "catch-desk-row";
    const measured = doc.createElement("div");
    measured.className = "catch-desk-row-measured";
    measured.textContent = String(pkt.measured || pkt.id || "");
    const skip = doc.createElement("div");
    skip.className = "catch-desk-row-skip";
    const bits = [pkt.skip, pkt.first_move].filter(Boolean).map((s) => String(s));
    skip.textContent = bits.join(" — ");
    row.append(measured, skip);
    const lean = leanReading(pkt.lean);
    if (lean) {
      const chip = doc.createElement("div");
      chip.className = "catch-desk-row-lean";
      chip.textContent = lean;
      row.appendChild(chip);
    }
    list.appendChild(row);
  }
  const leansLine = catchLeansLine(block.leans);
  if (leansLine) {
    const reading = doc.createElement("p");
    reading.className = "catch-desk-empty";
    reading.textContent = leansLine;
    list.appendChild(reading);
  }
  host.appendChild(list);
  host.appendChild(btn(t("Open Decision Space →"), { id: "decision_space" }, { document: doc }));
  return host;
}

export default {
  DESK_ATTR,
  CATCH_NO_OPEN,
  CATCH_NO_OPEN_ATTR,
  CATCH_NO_OPEN_PATHWAY,
  mountCatchDesk,
  paintDeskPackets,
  setCatchDeskArmed,
};
