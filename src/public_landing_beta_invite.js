/**
 * Public landing — invited-beta face for outside parties.
 *
 * Cleaned from the B2B abstract. House nouns only: Form · Formless · Fix
 * (physical items), OE walks, AE computes, humans Approve. Vendors use the
 * existing drop — not a live API, not a silent catalog. Styles stay here so
 * public_landing_styles.js (frozen near 900) does not grow.
 */


const ROOT_ID = "luxon-public-landing";
const STYLE_ID = "luxon-public-landing-beta-invite";

export const BETA_INVITE_COPY = Object.freeze({
  eyebrow: "Invited beta",
  arriveTitle: "Built for the teams delivering the project",
  arriveLead:
    "Arrive — this screen is the public door. Click Team sign in above if you work here. Bring your design, fabrication, and supply teams into a shared engineering workflow.",
  heading: "Design firms, fabricators, and vendors",
  signInCta: "Team sign-in",
  seeResult: "You are being sent back to Team sign-in on Arrive.",
  lead:
    "The invited beta is for firms working with MDCC on project delivery. Offsite Components cover Structural, MEP, and ID through Form · Formless · Fix. Foundation and civil works stay on site.",
  offer:
    "Help develop a shared engineering basis across design, fabrication, and supply. Evaluate supported workflows against your project evidence, with unresolved conditions visible. Humans approve the decisions.",
  getsTitle: "Explore in the invited beta",
  gets: Object.freeze([
    "Keep drawings and specifications connected to the components they describe.",
    "Compare engineering requirements, supply options, and unresolved questions.",
    "Prepare production handoffs for human review and approval.",
    "Use an authorized SharePoint library or upload project files.",
    "Submit vendor catalogs for review before they enter the project workflow.",
  ]),
  whoTitle: "Who it is for",
  who: Object.freeze([
    {
      who: "Design firms",
      gain: "Connect design intent and requirements to the components and coordination questions that need attention.",
    },
    {
      who: "Fabricators",
      gain: "Review component information, interfaces, and production handoffs with their source and approval status.",
    },
    {
      who: "Vendors",
      gain: "Put product specifications, availability, and lead-time information forward for review.",
    },
    {
      who: "Owner-builders & developers",
      gain: "Request a project workspace that connects your design and delivery participants.",
    },
  ]),
  vendorTitle: "A clear entry point for suppliers",
  vendorSteps: Object.freeze([
    "Share a catalog or brochure link, upload supported files, or describe your products.",
    "Your submission stays pending review by MDCC.",
    "A reviewer checks the information before it is added to the vendor list.",
  ]),
  joinTitle: "Your first steps",
  joinArriveTitle: "Start with one project",
  joinArriveLead:
    "Arrive — this screen is the public door. Click Team sign in above if you work here. Request access for your firm. MDCC will review the fit and arrange an invitation and project access.",
  joinLead: "Invited users sign in with their work Microsoft email. Project access and SharePoint permissions must be in place before files can be used.",
  joinSteps: Object.freeze([
    "Tell us about your firm and the project you want to work on.",
    "After invitation and access setup, sign in with your work Microsoft email.",
    "Choose the project and add its files from an authorized SharePoint library or your computer.",
  ]),
  startTitle: "Get started",
  startLead:
    "Tell us about your team and project. We will discuss access and the SharePoint library or files you want to use.",
  interestLabel: "Request beta access",
  vendorLabel: "Share your product catalog",
  contact: "jpc@mdcc.com.ph · www.mdcc.online · Fort Bonifacio, Taguig, PH",
});

/**
 * @param {Document} doc
 */
export function ensureBetaInviteStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    #${ROOT_ID} [data-role="public-beta-invite"] .pl-who {
      margin: 0.85rem 0 0;
      padding: 0;
      list-style: none;
      border: 1px solid var(--mdcc-line);
    }
    #${ROOT_ID} [data-role="public-beta-invite"] .pl-who li {
      display: grid;
      gap: 0.2rem;
      padding: 0.75rem 1rem;
      border-bottom: 1px solid var(--mdcc-line);
    }
    #${ROOT_ID} [data-role="public-beta-invite"] .pl-who li:last-child {
      border-bottom: none;
    }
    #${ROOT_ID} [data-role="public-beta-invite"] .pl-who strong {
      font-size: max(16px, 1rem);
      color: var(--mdcc-navy);
    }
    #${ROOT_ID} [data-role="public-beta-invite"] .pl-who span {
      font-size: max(16px, 1rem);
      line-height: 1.5;
    }
    #${ROOT_ID} [data-role="public-beta-invite"] .pl-beta-doors {
      margin: 0.75rem 0 0;
      display: grid;
      gap: 0.45rem;
    }
    #${ROOT_ID} [data-role="public-beta-invite"] .pl-beta-doors a {
      font-weight: 700;
      color: var(--mdcc-navy);
    }
  `;
  doc.head.appendChild(style);
}

/**
 * @param {Document} doc
 * @param {typeof BETA_INVITE_COPY} [copy]
 * @returns {HTMLElement}
 */
export function buildBetaInviteSection(doc, copy = BETA_INVITE_COPY) {
  const sec = doc.createElement("section");
  sec.className = "pl-section";
  sec.id = "beta-invite";
  sec.dataset.role = "public-beta-invite";

  const eye = doc.createElement("p");
  eye.className = "pl-eyebrow";
  eye.textContent = copy.eyebrow;
  const h = doc.createElement("h2");
  h.textContent = copy.arriveTitle;
  const purpose = doc.createElement("p");
  purpose.className = "pl-lead";
  purpose.textContent = copy.arriveLead;
  const noun = doc.createElement("p");
  noun.className = "pl-lead";
  noun.textContent = copy.heading;
  const lead = doc.createElement("p");
  lead.className = "pl-lead"; lead.dataset.role = "public-beta-oc";
  lead.textContent = copy.lead;
  const offer = doc.createElement("p"); offer.dataset.role = "public-beta-oc";
  offer.textContent = copy.offer;

  const getsH = doc.createElement("p");
  getsH.className = "pl-motto";
  getsH.textContent = copy.getsTitle;
  const gets = doc.createElement("ol");
  gets.className = "pl-steps";
  gets.setAttribute("aria-label", copy.getsTitle);
  for (const line of copy.gets) {
    const li = doc.createElement("li");
    li.textContent = line;
    gets.appendChild(li);
  }

  const whoH = doc.createElement("p");
  whoH.className = "pl-motto";
  whoH.textContent = copy.whoTitle;
  const who = doc.createElement("ul");
  who.className = "pl-who";
  who.setAttribute("aria-label", copy.whoTitle);
  for (const row of copy.who) {
    const li = doc.createElement("li");
    const strong = doc.createElement("strong");
    strong.textContent = row.who;
    const span = doc.createElement("span");
    span.textContent = row.gain;
    li.appendChild(strong);
    li.appendChild(span);
    who.appendChild(li);
  }

  const vendH = doc.createElement("p");
  vendH.className = "pl-motto";
  vendH.textContent = copy.vendorTitle;
  const vend = doc.createElement("ol");
  vend.className = "pl-steps";
  vend.setAttribute("aria-label", copy.vendorTitle);
  for (const line of copy.vendorSteps) {
    const li = doc.createElement("li");
    li.textContent = line;
    vend.appendChild(li);
  }

  const joinWrap = doc.createElement("div");
  joinWrap.dataset.role = "public-beta-join";
  const joinArrive = doc.createElement("h2");
  joinArrive.textContent = copy.joinArriveTitle;
  const joinPurpose = doc.createElement("p");
  joinPurpose.className = "pl-lead";
  joinPurpose.textContent = copy.joinArriveLead;
  const joinH = doc.createElement("p");
  joinH.className = "pl-motto";
  joinH.textContent = copy.joinTitle;
  const joinLead = doc.createElement("p");
  joinLead.dataset.role = "public-beta-join-lead";
  joinLead.textContent = copy.joinLead;
  const join = doc.createElement("ol");
  join.className = "pl-steps";
  join.setAttribute("aria-label", copy.joinTitle);
  for (const line of copy.joinSteps) {
    const li = doc.createElement("li");
    li.textContent = line;
    join.appendChild(li);
  }


  joinWrap.appendChild(joinArrive);
  joinWrap.appendChild(joinPurpose);
  joinWrap.appendChild(joinH);
  joinWrap.appendChild(joinLead);
  joinWrap.appendChild(join);



  const startH = doc.createElement("p");
  startH.className = "pl-motto";
  startH.textContent = copy.startTitle;
  const startLead = doc.createElement("p");
  startLead.textContent = copy.startLead;
  const doors = doc.createElement("p");
  doors.className = "pl-beta-doors";
  const interest = doc.createElement("a");
  interest.href = "#platform-interest";
  interest.dataset.role = "public-beta-interest";
  interest.textContent = copy.interestLabel;
  const vendor = doc.createElement("a");
  vendor.href = "#vendor-drop";
  vendor.dataset.role = "public-beta-vendor";
  vendor.textContent = copy.vendorLabel;
  doors.appendChild(interest);
  doors.appendChild(doc.createElement("br"));
  doors.appendChild(vendor);
  const contact = doc.createElement("p");
  contact.textContent = copy.contact;

  sec.appendChild(eye);
  sec.appendChild(h);
  sec.appendChild(purpose);
  sec.appendChild(noun);
  sec.appendChild(lead);


  sec.appendChild(offer);
  sec.appendChild(getsH);
  sec.appendChild(gets);
  sec.appendChild(whoH);
  sec.appendChild(who);
  sec.appendChild(vendH);
  sec.appendChild(vend);
  sec.appendChild(joinWrap);
  sec.appendChild(startH);
  sec.appendChild(startLead);
  sec.appendChild(doors);
  sec.appendChild(contact);
  return sec;
}

/**
 * @param {{ document?: Document, body: HTMLElement }} opts
 */
export function appendPublicBetaInvite({ document: doc = document, body } = {}) {
  if (!doc || !body) return;
  ensureBetaInviteStyles(doc);
  body.appendChild(buildBetaInviteSection(doc));
}
