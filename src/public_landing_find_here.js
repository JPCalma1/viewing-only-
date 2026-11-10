/**
 * Public landing — first-viewport "what you can find here".
 *
 * Recites the three doors the page already owns. Does not invent a sample
 * pack, a live viewer, a count, or a pay button. Styles stay here so
 * public_landing_styles.js (frozen near 900) does not grow.
 */

import { listingTicketEnabled } from "./listing_ticket_flag.js";

const ROOT_ID = "luxon-public-landing";
const STYLE_ID = "luxon-public-landing-find-here";

/** Shown only when the listing-ticket flag is on (default off — H10). */
export const FIND_HERE_VENDOR_TICKET_TEXT =
  "Drop box free. ₱100 / $2 GPU ticket pay outside. No card.";
export const FIND_HERE_VENDOR_SHARE_TEXT = "Share-link drop. Pending review. No card.";

export function findHereVendorDoorText(enabled = listingTicketEnabled()) {
  return enabled ? FIND_HERE_VENDOR_TICKET_TEXT : FIND_HERE_VENDOR_SHARE_TEXT;
}

export const FIND_HERE_COPY = Object.freeze({
  arriveTitle: "Explore AEP AI",
  arriveLead:
    "Arrive — this screen is not a bid. Click Team sign in above if you work here. See the workflow, meet the project teams, or share your products.",
  heading: "What you can find here",
  signInCta: "Team sign-in",
  seeResult: "You are being sent back to Team sign-in on Arrive.",
  missing: "Explore the workflow below. A public sample pack is not yet available.",
  doors: Object.freeze([
    Object.freeze({
      id: "sign-in",
      label: "Who it is for",
      href: "#beta-invite",
      role: "public-find-here-sign-in",
      text: "Design firms, fabricators, developers, and suppliers.",
    }),
    Object.freeze({
      id: "see",
      label: "How it works",
      href: "#see-a-system",
      role: "public-find-here-see",
      text: "How project files develop into assemblies and reviewed handoffs.",
    }),
    Object.freeze({
      id: "vendor",
      label: "Vendor drop",
      href: "#vendor-drop",
      role: "public-find-here-vendor",
      text: FIND_HERE_VENDOR_SHARE_TEXT,
    }),
  ]),
});

/** @param {Document} doc */
export function ensureFindHereStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    #${ROOT_ID} .pl-find-here {
      margin: 0.55rem 0 0;
      max-width: 34rem;
      padding: 0.4rem 0 0;
      border-top: 1px solid rgba(212, 180, 90, 0.35);
    }
    #${ROOT_ID} .pl-find-here h2 {
      margin: 0 0 0.15rem;
      font-size: max(16px, 1rem);
      font-weight: 700;
      letter-spacing: 0;
      text-transform: none;
      color: #fff;
    }
    #${ROOT_ID} .pl-find-here__intro {
      color: #ecf1f8;
      font-family: var(--mdcc-sans);
      font-size: max(16px, 1rem);
      line-height: 1.5;
    }
    #${ROOT_ID} .pl-find-here__h {
      margin: 0 0 0.15rem;
      font-size: max(16px, 1rem);
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--mdcc-gold-soft);
    }
    #${ROOT_ID} .pl-find-here__missing {
      margin: 0 0 0.25rem;
      font-size: max(16px, 1rem);
      line-height: 1.35;
      color: rgba(236, 241, 248, 0.82);
    }
    #${ROOT_ID} .pl-find-here__list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 0.2rem;
    }
    #${ROOT_ID} .pl-find-here__list li {
      margin: 0;
      font-size: max(16px, 1rem);
      line-height: 1.45;
      color: rgba(236, 241, 248, 0.88);
    }
    #${ROOT_ID} .pl-find-here__door {
      font-weight: 700;
      color: var(--mdcc-gold-soft);
    }
  `;
  doc.head.appendChild(style);
}

/**
 * @param {Document} doc
 * @param {typeof FIND_HERE_COPY} [copy]
 */
export function buildFindHereStrip(doc, copy = FIND_HERE_COPY) {
  const wrap = doc.createElement("div");
  wrap.className = "pl-find-here";
  wrap.id = "what-you-can-find-here";
  wrap.dataset.role = "public-find-here";

  const title = doc.createElement("h2");
  title.textContent = copy.arriveTitle;
  const purpose = doc.createElement("p");
  purpose.className = "pl-find-here__intro";
  purpose.textContent = copy.arriveLead;
  const h = doc.createElement("p");
  h.className = "pl-find-here__h";
  h.textContent = copy.heading;
  const missing = doc.createElement("p");
  missing.className = "pl-find-here__missing";
  missing.dataset.role = "public-find-here-missing";
  missing.textContent = copy.missing;

  const ul = doc.createElement("ul");
  ul.className = "pl-find-here__list";
  ul.setAttribute("aria-label", copy.heading);
  for (const door of copy.doors) {
    const li = doc.createElement("li");
    li.dataset.role = door.role;
    const name = doc.createElement("a");
    name.href = door.href;
    name.className = "pl-find-here__door";
    name.textContent = door.label;
    li.appendChild(name);
    const text = door.id === "vendor" ? findHereVendorDoorText() : door.text;
    li.appendChild(doc.createTextNode(` — ${text}`));
    ul.appendChild(li);
  }

  wrap.appendChild(title);
  wrap.appendChild(purpose);
  wrap.appendChild(ul);
  return wrap;
}

/**
 * @param {{ document?: Document, heroContent: HTMLElement }} opts
 */
export function appendPublicFindHere({ document: doc = document, heroContent } = {}) {
  if (!doc || !heroContent) return;
  ensureFindHereStyles(doc);
  heroContent.appendChild(buildFindHereStrip(doc));
}
