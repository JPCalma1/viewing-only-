/**
 * Public-landing Field Notes strip — archive + pointer to the interest loop.
 * The contact form lives on #platform-interest so every email creates a
 * message for jpc@mdcc.com.ph. Full archive stays at /notes.
 */

import { appendArriveSignIn } from "./public_landing_arrive_signin.js";

const STYLE_ID = "pl-field-notes-styles";

export const FOOTER_ARRIVE_COPY = Object.freeze({
  arriveTitle: "Build the next project with us",
  arriveLead:
    "Arrive — this screen is not a bid. Click Team sign in above if you work here. Explore invited beta access, share a vendor catalog, or sign in to an existing project.",
  signInCta: "Team sign-in",
  seeResult: "Continue with Team sign-in above using your invited Microsoft work account.",
});

function ensureStyles(doc) {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .pl-fn { margin-top: 1.25rem; padding-top: 1rem; border-top: 1px solid rgba(212,180,90,.25); }
    .pl-fn h2 { font-size: max(16px, 1rem); margin: 0 0 .35rem; color: #f4f6f9; }
    .pl-fn p { color: #c5ced8; font-size: max(16px, .9rem); }
    .pl-fn a { color: #d4b45a; }
    [data-role="public-footer-arrive"] h2 {
      font-size: max(16px, 1rem); margin: 0 0 .35rem; color: #f4f6f9;
    }
    [data-role="public-footer-arrive"] p { color: #c5ced8; font-size: max(16px, .9rem); }
  `;
  doc.head.appendChild(style);
}

/**
 * First footer lines — Arrive + one Team sign-in. Field Notes stays below.
 * @param {HTMLElement} host
 * @param {Document} doc
 */
export function prependFooterArrive(host, doc, copy = FOOTER_ARRIVE_COPY) {
  if (!host || !doc) return;
  ensureStyles(doc);
  const wrap = doc.createElement("div");
  wrap.dataset.role = "public-footer-arrive";
  const h = doc.createElement("h2");
  h.textContent = copy.arriveTitle;
  const lead = doc.createElement("p");
  lead.className = "pl-lead";
  lead.textContent = copy.arriveLead;
  wrap.appendChild(h);
  wrap.appendChild(lead);
  const [next, result] = appendArriveSignIn(doc, copy, "public-footer-sign-in");
  wrap.appendChild(next);
  wrap.appendChild(result);
  host.insertBefore(wrap, host.firstChild);
  return wrap;
}

/**
 * @param {HTMLElement} host
 * @param {Document} doc
 */
export function appendFieldNotesFooter(host, doc) {
  ensureStyles(doc);
  const wrap = doc.createElement("div");
  wrap.className = "pl-fn";
  wrap.dataset.role = "public-field-notes";

  const h = doc.createElement("h2");
  h.textContent = "MDCC Field Notes";
  const blurb = doc.createElement("p");
  blurb.textContent =
    "Project methods, engineering ideas, and updates from MDCC.";

  const loop = doc.createElement("p");
  const interest = doc.createElement("a");
  interest.href = "#platform-interest";
  interest.dataset.role = "public-field-notes-interest";
  interest.textContent = "Discuss your project";
  loop.appendChild(interest);

  const more = doc.createElement("p");
  const a = doc.createElement("a");
  a.href = "/notes";
  a.dataset.role = "public-field-notes-link";
  a.textContent = "Read the notes and the checklist";
  more.appendChild(a);

  wrap.appendChild(h);
  wrap.appendChild(blurb);
  wrap.appendChild(loop);
  wrap.appendChild(more);
  host.appendChild(wrap);
  return wrap;
}
