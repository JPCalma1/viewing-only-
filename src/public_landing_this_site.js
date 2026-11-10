/**
 * Public landing — This site paragraph (employee portal note).
 *
 * One Arrive heading, one Team sign-in highlight, one result sentence.
 * Keeps the house noun "This site" after the purpose line.
 */

import { PUBLIC_AEP_FAQ } from "./public_landing_seo.js";
import { appendArriveSignIn } from "./public_landing_arrive_signin.js";

export const THIS_SITE_COPY = Object.freeze({
  arriveTitle: "Already invited? Open your workspace",
  arriveLead:
    "Arrive — this screen is not a bid. Click Team sign in above if you work here. MDCC team members and invited project partners can use Team sign-in with their authorized Microsoft work account.",
  noun: "This site",
  signInCta: "Team sign-in",
  seeResult: "Continue with Team sign-in above using your invited Microsoft work account.",
});

/**
 * @param {Document} doc
 * @param {{ whySurface: string, portalBlurb: string, sitesSplit: string }} landingCopy
 * @param {typeof THIS_SITE_COPY} [copy]
 */
export function buildThisSiteSection(doc, landingCopy, copy = THIS_SITE_COPY) {
  const sec = doc.createElement("section");
  sec.className = "pl-section";
  sec.dataset.role = "public-this-site";

  const h = doc.createElement("h2");
  h.textContent = copy.arriveTitle;
  const purpose = doc.createElement("p");
  purpose.className = "pl-lead";
  purpose.textContent = copy.arriveLead;
  const noun = doc.createElement("p");
  noun.className = "pl-lead";
  noun.textContent = `${copy.noun}. ${landingCopy.whySurface}`;
  const blurb = doc.createElement("p");
  blurb.textContent = landingCopy.portalBlurb;
  const sites = doc.createElement("p");
  sites.textContent = landingCopy.sitesSplit;

  sec.appendChild(h);
  sec.appendChild(purpose);
  sec.appendChild(noun);
  sec.appendChild(blurb);
  sec.appendChild(sites);
  const [next, result] = appendArriveSignIn(doc, copy, "public-this-site-sign-in");
  sec.appendChild(next);
  sec.appendChild(result);
  const answers = doc.createElement("div");
  answers.id = "aep-questions";
  const heading = doc.createElement("h2");
  heading.textContent = "About AEP AI and MDCC";
  answers.appendChild(heading);
  for (const { question, answer } of PUBLIC_AEP_FAQ) {
    const item = doc.createElement("details");
    const summary = doc.createElement("summary");
    summary.textContent = question;
    const text = doc.createElement("p");
    text.textContent = answer;
    item.append(summary, text);
    answers.appendChild(item);
  }
  sec.appendChild(answers);
  return sec;
}

/**
 * @param {{ document?: Document, body: HTMLElement, copy: { whySurface: string, portalBlurb: string, sitesSplit: string } }} opts
 */
export function appendPublicThisSite({ document: doc = document, body, copy } = {}) {
  if (!doc || !body || !copy) return;
  body.appendChild(buildThisSiteSection(doc, copy));
}
