/**
 * Anonymous public landing for www.mdcc.online — MDCC operations website.
 *
 * mdcc.com.ph is the corporate website. Team enters via Microsoft
 * Entra (@mdcc.com.ph accounts) on this surface.
 */

import { ensurePublicLandingStyles } from "./public_landing_styles.js";
import { ensurePublicLandingTypography } from "./public_landing_typography.js";
import { buildCapabilityGallery } from "./public_landing_capability_gallery.js";
import { PRODUCT_CHROME_NAME } from "./product_chrome.js";
import {
  applyPublicLandingSeo as applySeoHead,
  buildPublicLandingSeoModel,
} from "./public_landing_seo.js";
import { appendFieldNotesFooter, prependFooterArrive } from "./public_landing_field_notes.js";
import { appendPublicPlatformNotice } from "./public_landing_platform_notice.js";
import { appendPublicFindHere } from "./public_landing_find_here.js";
import { appendPublicBetaInvite } from "./public_landing_beta_invite.js";
import { appendPublicThisSite } from "./public_landing_this_site.js";
import { appendPublicVendorDrop } from "./public_landing_vendor_drop.js";

export const PUBLIC_LANDING_ID = "luxon-public-landing";
export const PUBLIC_LANDING_BODY_CLASS = "luxon-public-landing";

export const MDCC_CORP_ORIGIN = "https://www.mdcc.com.ph";
export const MDCC_PORTAL_ORIGIN = "https://www.mdcc.online";
export const MDCC_LINKEDIN_URL =
  "https://www.linkedin.com/company/multi-development-and-construction-corporation/";


/**
 * Validated company facts: mdcc.com.ph + MDCC Capability Memo + BIC concept
 * (year-end 2026). Do not invent wins beyond the memo.
 */
export const PUBLIC_LANDING_COPY = Object.freeze({
  legalName: "Multi-Development and Construction Corporation",
  shortName: "MDCC",
  tagline: "The Architecture of Construction",
  arriveLine: "Methodology intelligence for the built world",
  arrivePurpose:
    "This page is the public door, not a bid. Sign in to open your bid. We are building an engineering runtime that turns project intent into increasingly precise component definitions, engineering decisions, and production instructions. AI develops the method. Humans review and approve the work.",
  signInResult:
    "You are being sent to Microsoft. Opening Microsoft sign-in. Use the work account invited to your project.",
  seeLine: "From evidence to executable engineering.",
  seeLead:
    "Arrive — this screen is not a bid. Click Team sign in above if you work here. The ambition is a continuous engineering thread: every component connected to its requirements, interfaces, supply choices, and the evidence behind each decision.",
  seeResult: "Continue with Team sign-in above using your invited Microsoft work account.",
  historyLine: "50 years in interiors",
  historyTitle: "Built on five decades of construction experience",
  historyLead:
    "Arrive — this screen is not a bid. Click Team sign in above if you work here. Originally built for WFH employees, AEP AI is evolving from a remote operations workspace into methodology intelligence for architectural projects. Its development draws on MDCC’s experience coordinating design, fabrication, and site delivery.",
  productLine: PRODUCT_CHROME_NAME,
  heroLine: "AEP AI · Engineering to production",
  portalBlurb:
    "AEP AI is in invited beta. Supported file processing, component review, and handoff capabilities depend on the project and available evidence. Production use requires project-specific verification and human approval.",
  orgBlurb:
    "Developed by MDCC, a Philippine interior construction company established in 1975.",
  whySurface:
    "Intent, scope, and schedule — then repeating assemblies, manufactured off-site and integrated on-site.",
  sitesSplit:
    "mdcc.com.ph is MDCC’s corporate website for company information, projects, and contact. mdcc.online is the AEP AI platform website.",
  companyArriveTitle:
    "The team behind AEP AI",
  companyLead:
    "Arrive — this screen is not a bid. Click Team sign in above if you work here. Developed in Fort Bonifacio, Taguig, by Multi-Development and Construction Corporation.",
  historyBlurb:
    "Since 1975, MDCC has delivered continuous interior fit-out across the Philippines’ most demanding hospitality, gaming, and mixed-use developments — the same execution standard whether the brief is a landmark ballroom or a disciplined budget hotel.",
  competencies: Object.freeze([
    "Interior fit-out EPC",
    "Pre-engineered assemblies",
    "Hospitality & gaming interiors",
    "Fabrication & production",
    "Material engineering",
    "Supply-chain integration",
  ]),
  /**
   * Engineering track record — samples from MDCC_Capability_Memo.pdf
   * ("Selected Portfolio Highlights · Past 50 Years"). Fraction of portfolio only.
   */
  capabilityTitle: "Engineering track record",
  capabilityArriveTitle:
    "MDCC’s engineering track record",
  capabilityLead:
    "Arrive — this screen is not a bid. Click Team sign in above if you work here. Selected company projects that inform the platform’s practical approach to coordination and delivery.",
  capabilityIntro:
    "Fifty years of Philippine interior construction — hospitality, gaming, residential, retail, and mixed-use. Selected highlights:",
  capabilitySampleNote:
    "Selected highlights · past 50 years",
  capabilityFootnote:
    "A cross-section of completed work, not the full archive.",
  capabilityFootnoteHref: `${MDCC_CORP_ORIGIN}/projects/`,
  capabilityFootnoteLinkLabel: "MDCC project portfolio",
  capabilityHighlights: Object.freeze([
    {
      label: "Okada Manila",
      detail:
        "Largest single project — awarded ~60% of interior areas, 120,000 sqm, PHP 6.7 Billion; among the largest hospitality interior commissions in Philippine history.",
    },
    {
      label: "Marriott Grand Ballroom",
      detail:
        "Large-format hospitality interiors for a 3,000 sqm column-free event space.",
    },
    {
      label: "Salon de Ning, Manila Peninsula",
      detail:
        "Rich finishes and decorative detailing, alongside two full hotel renovations of Manila Peninsula in the same period.",
    },
    {
      label: "Shangri-La Boracay & New World Hotel Manila",
      detail:
        "Hospitality interiors with luxury materials, bespoke millwork, and international brand requirements.",
    },
    {
      label: "Novotel Manila & Crimson Boracay",
      detail:
        "Hospitality interiors balancing material coordination, project budgets, and brand requirements.",
    },
    {
      label: "Winford Casino Manila",
      detail:
        "Casino and hotel interiors with coordinated durability, finish, and cost requirements.",
    },
    {
      label: "Shang Palace Tower Condominium",
      detail:
        "Premium residential interiors developed to Shangri-La group requirements.",
    },
    {
      label: "EDSA Shangri-La Mall New Wing Extension",
      detail:
        "Retail interiors integrated with the requirements of an established mall environment.",
    },
  ]),
  /** Bold strategy — premium interiors today; path toward complete buildings (feeds BIC). */
  strategy: Object.freeze({
    eyebrow: "Bold strategy",
    valueArriveTitle:
      "Where coordination matters most",
    valuePurpose:
      "Arrive — this screen is not a bid. Click Team sign in above if you work here. Complex spaces bring together many trades, materials, and decisions. Good coordination makes those interfaces visible before work reaches the site.",
    valueTitle: "Where MDCC Creates the Most Value",
    valueLead:
      "MDCC is particularly well suited to the spaces where a building’s quality is most visible and the margin for error is smallest.",
    valueBody:
      "These environments demand more than technical competence — they require precision in coordination, materials, detailing, acoustics, finishes, and the integration of the intended guest experience. MDCC’s wider experience across Hospitality, Leisure, Recreation, Cultural, and Institutional environments provides a natural differentiator.",
    valueSpaces: Object.freeze([
      "Main & executive lobbies",
      "Executive offices",
      "Boardrooms",
      "Auditoriums",
      "Museums",
      "Restaurants & lounges",
      "Reception areas",
      "Premium public spaces",
    ]),
    nextTitle: "The Next High Point: Offsite Components",
    nextLead:
      "Extend that coordination to Offsite Components — Structural, MEP, and ID — with clear interfaces between trades.",
    nextBody:
      "Opportunity Engineering helps teams examine uncertainty, compare methods, and develop the evidence for a decision. Foundation and civil works stay on site.",
    nextHighlight:
      "Offsite Components — repeating assemblies configured off-site, then placed on site. Civil and foundation stay site works.",
  }),
  /** BIC — Building Integration Contracting (year-end 2026 concept). */
  bic: Object.freeze({
    eyebrow: "Delivery concept · year-end 2026",
    name: "BIC",
    fullName: "Building Integration Contracting",
    title: "Building Integration Contracting",
    lead:
      "Arrive — this screen is not a bid. Click Team sign in above if you work here. A proposed delivery model for year-end 2026: coordinate design, off-site manufacture, and on-site integration around the required project outcomes.",
    motto: "Performance. Integration. Certainty.",
    summary:
      "MDCC’s year-end 2026 delivery model for Philippine projects — Performance-Based Design Build (PBDB) with the FIDIC Yellow Book, pre-engineered assemblies, off-site manufacture, and on-site integration for outcome-driven fit-out and building systems.",
    poweredBy: "Development direction · subject to project requirements and human approval",
    steps: Object.freeze([
      "Design Intent",
      "Configure Assemblies",
      "Off-site Manufacture",
      "On-site Integration",
      "Performance Delivery",
    ]),
    foundations: Object.freeze([
      "Built on FIDIC Yellow Book",
      "Designed for outcomes — Performance-Based Design Validation (PBDV)",
    ]),
    stakeholders: Object.freeze([
      "MDCC TECH OPC — off-site assembly manufacturer",
      "MDCC — Main Contractor of Record · 50 years in interiors",
    ]),
    systems:
      "Structural · MEP · ID — Offsite Components on Form · Formless · Fix. Foundation and civil works stay on site.",
    imageSrc: "/brand/bic-building-integration-contracting.png",
    imageAlt:
      "BIC Building Integration Contracting — Performance, Integration, Certainty. Pre-engineered modular assemblies into structure for Philippine fit-out.",
    /** Sample / concept visualization — not a named client commission. */
    sampleProject: Object.freeze({
      status: "Concept visualization",
      title: "BIC sample — stick-frame assembly",
      lead:
        "A living tower concept for the BIC path: white stick beams are the assembly — modular members configured off-site, then integrated on-site with glass, terraces, and landscape.",
      highlight:
        "Read the sticks as Form assemblies — repeating frame members that stack, join, and rise — not a cast monolith. Configure assemblies → off-site manufacture → on-site integration.",
      imageSrc: "/brand/bic-sample-stick-assembly.jpg",
      imageAlt:
        "Sample BIC project visualization — mountain-like tower with white stick-frame assemblies over glass and integrated greenery.",
    }),
  }),
  nap: "Clipp Center, 39th St cor 11th Avenue, Fort Bonifacio, Taguig, 1634 Metro Manila, Philippines",
  /** Clipp Center / BGC — for GEO meta + JSON-LD Place (approx). */
  geo: Object.freeze({
    latitude: 14.5515,
    longitude: 121.0497,
    region: "PH-00",
    placename: "Fort Bonifacio, Taguig, Metro Manila, Philippines",
  }),
  metaKeywords:
    "AEP AI, methodology intelligence, Automated Engineering Production, Form Formless Fix, MDCC, Multi-Development and Construction Corporation, interior fit-out Philippines, hospitality fit-out, gaming interiors, casino hotel interiors, executive lobbies, premium public spaces, boardrooms, museums, restaurants, Offsite Components, pre-engineered assemblies, pre-engineered fit-out, DFMA, Building Integration Contracting, BIC, Fort Bonifacio, Bonifacio Global City, BGC, Clipp Center, Taguig, Metro Manila, NCR, Pasay, Makati, Aklan, Boracay, off-site manufacture, interior construction Philippines, interior fit-out Taguig, BGC interior contractor, Okada Manila interiors, Shangri-La Boracay interiors",
  metaDescription:
    "AEP AI by MDCC: methodology intelligence for architectural projects. Building a continuous engineering thread from project intent to production. Invited beta.",
  pageTitle:
    "AEP AI by MDCC | Methodology Intelligence",
  signInCta: "Team sign-in",
  seeSystemCta: "How it works",
  companyCta: "Corporate website",
  sitesFootnoteLabel: "Corporate website",
  portalFootnoteLabel: "This site",
  linkedInCta: "LinkedIn",
  logoUrl: "/brand/mdcc-logo-regal-blue.png",
  heroImageSrc: "/brand/track-record/okada-manila.jpg",
  ogImagePath: "/brand/bic-building-integration-contracting.png",
  links: Object.freeze([
    { label: "How it works", href: "#see-a-system" },
    { label: "LinkedIn", href: MDCC_LINKEDIN_URL },
    { label: "Corporate website", href: `${MDCC_CORP_ORIGIN}/` },
  ]),
  /** Public company social profiles (canonical URLs only). */
  social: Object.freeze([{ label: "LinkedIn", href: MDCC_LINKEDIN_URL }]),
});

function _seoOrigins() {
  return {
    corpOrigin: MDCC_CORP_ORIGIN,
    portalOrigin: MDCC_PORTAL_ORIGIN,
    linkedInUrl: MDCC_LINKEDIN_URL,
  };
}

/** Pure SEO / GEO document head payload (also used by unit tests). */
export function publicLandingSeoModel() {
  return buildPublicLandingSeoModel(PUBLIC_LANDING_COPY, _seoOrigins());
}

/** Apply indexable head tags for the public shell (idempotent). */
export function applyPublicLandingSeo(doc = document) {
  applySeoHead(doc, PUBLIC_LANDING_COPY, _seoOrigins());
}

/**
 * Corporate MDCC tile — 2×2 white cells (M D / C C) on navy, matching mdcc.com.ph.
 * @param {Document} doc
 * @returns {SVGSVGElement}
 */
export function buildMdccMark(doc) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = doc.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("data-mark", "mdcc-tile");
  svg.classList.add("pl-mark");
  const gap = 2.25;
  const cell = (64 - gap) / 2;
  const tiles = [
    ["M", 0, 0],
    ["D", cell + gap, 0],
    ["C", 0, cell + gap],
    ["C", cell + gap, cell + gap],
  ];
  for (const [letter, x, y] of tiles) {
    const r = doc.createElementNS(NS, "rect");
    r.setAttribute("x", String(x));
    r.setAttribute("y", String(y));
    r.setAttribute("width", String(cell));
    r.setAttribute("height", String(cell));
    r.setAttribute("fill", "#ffffff");
    svg.appendChild(r);
    const t = doc.createElementNS(NS, "text");
    t.setAttribute("x", String(x + cell / 2));
    t.setAttribute("y", String(y + cell / 2 + 0.5));
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("dominant-baseline", "central");
    t.setAttribute("fill", "#0b1f3a");
    t.setAttribute("font-family", '"IBM Plex Sans", "Segoe UI", Helvetica, Arial, sans-serif');
    t.setAttribute("font-size", "26");
    t.setAttribute("font-weight", "700");
    t.setAttribute("letter-spacing", "-0.02em");
    t.textContent = letter;
    svg.appendChild(t);
  }
  return svg;
}

/**
 * Top lockup: mark + wordmark + maturity line.
 * @param {Document} doc
 * @param {typeof PUBLIC_LANDING_COPY} copy
 */
export function buildBrandLockup(doc, copy = PUBLIC_LANDING_COPY) {
  const wrap = doc.createElement("div");
  wrap.className = "pl-lockup";
  wrap.dataset.role = "public-brand-lockup";

  const row = doc.createElement("div");
  row.className = "pl-lockup__row";
  row.appendChild(buildMdccMark(doc));

  const textCol = doc.createElement("div");
  textCol.className = "pl-lockup__text";
  const logo = doc.createElement("img");
  logo.className = "pl-logo";
  logo.src = copy.logoUrl;
  logo.alt = copy.legalName;
  logo.decoding = "async";
  logo.addEventListener("error", () => {
    const fb = doc.createElement("span");
    fb.className = "pl-logo-fallback";
    fb.textContent = copy.shortName;
    logo.replaceWith(fb);
  });
  const maturity = doc.createElement("p");
  maturity.className = "pl-maturity";
  maturity.textContent = `${copy.historyLine.toUpperCase()} · EST. 1975 · PHILIPPINES`;
  textCol.appendChild(logo);
  textCol.appendChild(maturity);
  row.appendChild(textCol);
  wrap.appendChild(row);

  const legal = doc.createElement("p");
  legal.className = "pl-legal-line";
  legal.textContent = copy.legalName;
  wrap.appendChild(legal);
  return wrap;
}

function _section(doc, title, paragraphs, opts = {}) {
  const sec = doc.createElement("section");
  sec.className = "pl-section";
  if (opts.dataset) sec.dataset.role = opts.dataset;
  const h = doc.createElement("h2");
  h.textContent = title;
  sec.appendChild(h);
  paragraphs.forEach((text, i) => {
    const p = doc.createElement("p");
    if (opts.lead && i === 0) p.className = "pl-lead";
    p.textContent = text;
    sec.appendChild(p);
  });
  return sec;
}

/**
 * @param {Document} doc
 * @param {string} label
 * @param {string[]} lines
 */
function _metaBlock(doc, label, lines) {
  const wrap = doc.createElement("div");
  wrap.className = "pl-meta__item";
  const dt = doc.createElement("p");
  dt.className = "pl-meta__label";
  dt.textContent = label;
  wrap.appendChild(dt);
  for (const line of lines) {
    const dd = doc.createElement("p");
    dd.className = "pl-meta__value";
    dd.textContent = line;
    wrap.appendChild(dd);
  }
  return wrap;
}

/**
 * @param {Document} [doc]
 * @returns {HTMLElement|null}
 */
export function dismissPublicLanding(doc = document) {
  try {
    doc.body?.classList?.remove(PUBLIC_LANDING_BODY_CLASS);
  } catch {
    /* ignore */
  }
  const el = doc.getElementById?.(PUBLIC_LANDING_ID);
  el?.remove?.();
  return el || null;
}

/**
 * Mount the anonymous public shell. Idempotent.
 * @param {{
 *   document?: Document,
 *   onSignIn?: () => void,
 *   copy?: typeof PUBLIC_LANDING_COPY,
 * }} [opts]
 * @returns {HTMLElement|null}
 */
export function mountPublicLanding({
  document: doc = document,
  onSignIn,
  copy = PUBLIC_LANDING_COPY,
} = {}) {
  if (!doc?.body) return null;
  const existing = doc.getElementById(PUBLIC_LANDING_ID);
  if (existing) return existing;

  ensurePublicLandingStyles(doc, { bodyClass: PUBLIC_LANDING_BODY_CLASS, rootId: PUBLIC_LANDING_ID });
  ensurePublicLandingTypography(doc, { rootId: PUBLIC_LANDING_ID });
  applyPublicLandingSeo(doc);
  doc.body.classList.add("luxon-landing");
  doc.body.classList.add(PUBLIC_LANDING_BODY_CLASS);

  const root = doc.createElement("div");
  root.id = PUBLIC_LANDING_ID;
  root.setAttribute("aria-label", `${copy.shortName} public landing`);

  const hero = doc.createElement("section");
  hero.className = "pl-hero";
  hero.setAttribute("role", "banner");

  const media = doc.createElement("div");
  media.className = "pl-hero__media";
  media.setAttribute("aria-hidden", "true");
  const heroImg = doc.createElement("img");
  heroImg.src = copy.heroImageSrc || copy.bic.imageSrc;
  heroImg.alt = "";
  heroImg.decoding = "async";
  heroImg.setAttribute("loading", "lazy");
  media.appendChild(heroImg);
  const scrim = doc.createElement("div");
  scrim.className = "pl-hero__scrim";
  hero.appendChild(media);
  hero.appendChild(scrim);

  const content = doc.createElement("div");
  content.className = "pl-hero__content";
  content.appendChild(buildBrandLockup(doc, copy));

  const rule = doc.createElement("div");
  rule.className = "pl-hero__rule";
  rule.setAttribute("aria-hidden", "true");
  content.appendChild(rule);

  const brand = doc.createElement("h1");
  brand.className = "pl-brand";
  brand.textContent = copy.arriveLine;
  content.appendChild(brand);

  const product = doc.createElement("p");
  product.className = "pl-product";
  product.textContent = copy.arrivePurpose;
  content.appendChild(product);

  const slogan = doc.createElement("p");
  slogan.className = "pl-maturity";
  slogan.textContent = "AEP AI · Automated Engineering Production";
  content.appendChild(slogan);

  const ctas = doc.createElement("div");
  ctas.className = "pl-ctas";
  const signIn = doc.createElement("button");
  signIn.type = "button";
  signIn.className = "pl-cta-primary";
  signIn.dataset.role = "public-sign-in";
  signIn.textContent = copy.signInCta;
  const signResult = doc.createElement("p");
  signResult.dataset.role = "public-sign-in-result";
  signResult.setAttribute("aria-live", "polite");
  signResult.hidden = true;
  signResult.textContent = "";
  signIn.addEventListener("click", () => {
    signResult.hidden = false;
    signResult.textContent = copy.signInResult;
    try {
      if (typeof onSignIn === "function") onSignIn();
      else doc.defaultView?.dispatchEvent?.(new Event("luxon:request-sign-in"));
    } catch {
      signResult.textContent = "Sign-in could not start. Try Team sign-in again, or reload this page.";
    }
  });
  const invite = doc.createElement("a");
  invite.className = "pl-cta-secondary";
  invite.href = "#platform-interest";
  invite.dataset.role = "public-request-invite";
  invite.textContent = "Request beta access";
  ctas.appendChild(invite);
  ctas.appendChild(signIn);
  ctas.appendChild(signResult);
  content.appendChild(ctas);
  appendPublicFindHere({ document: doc, heroContent: content });

  const support = doc.createElement("p");
  support.className = "pl-support";
  support.textContent = copy.orgBlurb;
  content.appendChild(support);
  hero.appendChild(content);
  root.appendChild(hero);

  const body = doc.createElement("div");
  body.className = "pl-body";
  appendPublicPlatformNotice({ document: doc, heroContent: content, body });
  appendPublicBetaInvite({ document: doc, body });
  appendPublicThisSite({ document: doc, body, copy });

  const seeSec = doc.createElement("section");
  seeSec.className = "pl-section";
  seeSec.id = "see-a-system";
  seeSec.dataset.role = "public-see-system";
  const seeH = doc.createElement("h2");
  seeH.textContent = copy.seeLine;
  const seeLead = doc.createElement("p");
  seeLead.className = "pl-lead";
  seeLead.textContent = copy.seeLead;
  const seeOl = doc.createElement("ol");
  seeOl.className = "pl-steps";
  for (const step of [
    "Read the evidence — bring drawings, specifications, and schedules from files or an authorized SharePoint library. Keep extracted information distinct from assumptions.",
    "Develop the engineering — describe physical components (object · surface path · fittings), their required properties, interfaces, quantities, and supply options. Make uncertainty explicit.",
    "Close the loop — review decisions before issuing production information. The long-term goal is to reconcile revisions and actual outcomes into a verified basis for the next project.",
  ]) {
    const li = doc.createElement("li");
    li.textContent = step;
    seeOl.appendChild(li);
  }


  const seeNote = doc.createElement("p");
  seeNote.appendChild(doc.createTextNode("Vendors: share a catalog in the "));
  const seeVendor = doc.createElement("a");
  seeVendor.href = "#vendor-drop";
  seeVendor.dataset.role = "public-see-vendor-drop";
  seeVendor.textContent = "vendor drop";
  seeNote.appendChild(seeVendor);
  seeNote.appendChild(doc.createTextNode(" below for review."));
  seeSec.appendChild(seeH);
  seeSec.appendChild(seeLead);
  seeSec.appendChild(seeOl);


  seeSec.appendChild(seeNote);
  body.appendChild(seeSec);

  const hist = _section(doc, copy.historyTitle, [copy.historyLead, copy.historyBlurb], {
    dataset: "public-history",
    lead: true,
  });
  const tags = doc.createElement("ul");
  tags.className = "pl-topics";
  tags.setAttribute("aria-label", "Competencies");
  for (const item of copy.competencies) {
    const li = doc.createElement("li");
    li.textContent = item;
    tags.appendChild(li);
  }
  hist.appendChild(tags);


  body.appendChild(hist);

  const cap = doc.createElement("section");
  cap.className = "pl-section pl-section--wide pl-section--cap";
  cap.dataset.role = "public-capability";
  cap.id = "track-record";
  const capEye = doc.createElement("p");
  capEye.className = "pl-eyebrow";
  capEye.textContent = copy.capabilitySampleNote;
  const capH = doc.createElement("h2");
  capH.textContent = copy.capabilityArriveTitle;
  const capLead = doc.createElement("p");
  capLead.className = "pl-lead";
  capLead.textContent = copy.capabilityLead;
  const capIntro = doc.createElement("p");
  capIntro.className = "pl-lead";
  capIntro.textContent = `${copy.capabilityTitle}. ${copy.capabilityIntro}`;
  const capList = doc.createElement("ul");
  capList.className = "pl-cap-list";
  for (const row of copy.capabilityHighlights) {
    const li = doc.createElement("li");
    const strong = doc.createElement("strong");
    strong.textContent = row.label;
    const span = doc.createElement("span");
    span.textContent = row.detail;
    li.appendChild(strong);
    li.appendChild(span);
    capList.appendChild(li);
  }
  const across = doc.createElement("div");
  across.className = "pl-cap-across";
  across.dataset.role = "public-capability-across";
  across.appendChild(capList);
  across.appendChild(buildCapabilityGallery(doc));
  const capFoot = doc.createElement("p");
  capFoot.className = "pl-powered";
  capFoot.appendChild(doc.createTextNode(`${copy.capabilityFootnote} · `));
  const capFootLink = doc.createElement("a");
  capFootLink.href = copy.capabilityFootnoteHref || `${MDCC_CORP_ORIGIN}/projects/`;
  capFootLink.target = "_blank";
  capFootLink.rel = "noopener noreferrer";
  capFootLink.dataset.role = "public-projects-link";
  capFootLink.textContent = copy.capabilityFootnoteLinkLabel || "MDCC project portfolio";
  capFoot.appendChild(capFootLink);
  cap.appendChild(capEye);
  cap.appendChild(capH);
  cap.appendChild(capLead);
  cap.appendChild(capIntro);
  cap.appendChild(across);
  cap.appendChild(capFoot);


  body.appendChild(cap);

  const strat = copy.strategy;
  if (strat) {
    const stratSec = doc.createElement("section");
    stratSec.className = "pl-section pl-section--wide";
    stratSec.dataset.role = "public-strategy";
    const stratEye = doc.createElement("p");
    stratEye.className = "pl-eyebrow";
    stratEye.textContent = strat.eyebrow;
    const valueH = doc.createElement("h2");
    valueH.textContent = strat.valueArriveTitle;
    const valuePurpose = doc.createElement("p");
    valuePurpose.className = "pl-lead";
    valuePurpose.textContent = strat.valuePurpose;
    const valueLead = doc.createElement("p");
    valueLead.className = "pl-lead";
    valueLead.textContent = `${strat.valueTitle}. ${strat.valueLead}`;
    const valueBody = doc.createElement("p");
    valueBody.textContent = strat.valueBody;
    const spaceTags = doc.createElement("ul");
    spaceTags.className = "pl-topics";
    spaceTags.setAttribute("aria-label", "Premium spaces");
    for (const space of strat.valueSpaces || []) {
      const li = doc.createElement("li");
      li.textContent = space;
      spaceTags.appendChild(li);
    }
    const nextH = doc.createElement("h2");
    nextH.textContent = strat.nextTitle;
    const nextLead = doc.createElement("p");
    nextLead.className = "pl-lead";
    nextLead.textContent = strat.nextLead;
    const nextBody = doc.createElement("p");
    nextBody.textContent = strat.nextBody;
    const nextMotto = doc.createElement("p");
    nextMotto.className = "pl-motto";
    nextMotto.textContent = strat.nextHighlight;
    stratSec.appendChild(stratEye);
    stratSec.appendChild(valueH);
    stratSec.appendChild(valuePurpose);
    stratSec.appendChild(valueLead);
    stratSec.appendChild(valueBody);
    stratSec.appendChild(spaceTags);
    stratSec.appendChild(nextH);
    stratSec.appendChild(nextLead);
    stratSec.appendChild(nextBody);
    stratSec.appendChild(nextMotto);


    body.appendChild(stratSec);
  }

  const bic = copy.bic;
  const bicSec = doc.createElement("section");
  bicSec.className = "pl-section pl-section--wide";
  bicSec.dataset.role = "public-bic";
  const eye = doc.createElement("p");
  eye.className = "pl-eyebrow";
  eye.textContent = bic.eyebrow;
  const bicH = doc.createElement("h2");
  bicH.textContent = bic.title;
  const bicLead = doc.createElement("p");
  bicLead.className = "pl-lead";
  bicLead.textContent = bic.lead;
  const motto = doc.createElement("p");
  motto.className = "pl-motto";
  motto.textContent = bic.motto;
  const bicSum = doc.createElement("p");
  bicSum.className = "pl-lead";
  bicSum.textContent = bic.summary;
  const bicImg = doc.createElement("img");
  bicImg.className = "pl-bic-img";
  bicImg.src = bic.imageSrc;
  bicImg.width = 1024; bicImg.height = 682;
  bicImg.alt = bic.imageAlt;
  bicImg.loading = "lazy";
  bicImg.decoding = "async";
  const powered = doc.createElement("p");
  powered.className = "pl-powered";
  powered.textContent = bic.poweredBy;
  const steps = doc.createElement("ol");
  steps.className = "pl-steps";
  steps.setAttribute("aria-label", "BIC delivery sequence");
  for (const step of bic.steps) {
    const li = doc.createElement("li");
    li.textContent = step;
    steps.appendChild(li);
  }
  const meta = doc.createElement("div");
  meta.className = "pl-meta";
  meta.appendChild(_metaBlock(doc, "Foundations", bic.foundations));
  meta.appendChild(_metaBlock(doc, "Delivery partners", bic.stakeholders));
  meta.appendChild(_metaBlock(doc, "Integrated systems", [bic.systems]));
  bicSec.appendChild(eye);
  bicSec.appendChild(bicH);
  bicSec.appendChild(bicLead);
  bicSec.appendChild(motto);
  bicSec.appendChild(bicSum);
  bicSec.appendChild(bicImg);
  if (bic.sampleProject) {
    const sample = bic.sampleProject;
    const fig = doc.createElement("figure");
    fig.className = "pl-bic-sample";
    fig.dataset.role = "public-bic-sample";
    const sampleEye = doc.createElement("p");
    sampleEye.className = "pl-eyebrow";
    sampleEye.textContent = sample.status;
    const sampleH = doc.createElement("h3");
    sampleH.className = "pl-bic-sample__title";
    sampleH.textContent = sample.title;
    const sampleLead = doc.createElement("p");
    sampleLead.className = "pl-lead";
    sampleLead.textContent = sample.lead;
    const sampleImg = doc.createElement("img");
    sampleImg.className = "pl-bic-sample__img";
    sampleImg.src = sample.imageSrc;
    sampleImg.width = 673; sampleImg.height = 1024;
    sampleImg.alt = sample.imageAlt;
    sampleImg.loading = "lazy";
    sampleImg.decoding = "async";
    const caption = doc.createElement("figcaption");
    caption.className = "pl-bic-sample__caption";
    caption.textContent = sample.highlight;
    fig.appendChild(sampleEye);
    fig.appendChild(sampleH);
    fig.appendChild(sampleLead);
    fig.appendChild(sampleImg);
    fig.appendChild(caption);
    bicSec.appendChild(fig);
  }
  bicSec.appendChild(powered);
  bicSec.appendChild(steps);
  bicSec.appendChild(meta);


  body.appendChild(bicSec);

  const companySec = doc.createElement("section");
  companySec.className = "pl-section";
  companySec.dataset.role = "public-company";
  const cH = doc.createElement("h2");
  cH.textContent = copy.companyArriveTitle;
  const cLead = doc.createElement("p");
  cLead.className = "pl-lead";
  cLead.textContent = copy.companyLead;
  const cP = doc.createElement("p");
  cP.className = "pl-lead";
  cP.textContent = `Company. ${copy.legalName} · ${copy.historyLine}.`;
  const sitesP = doc.createElement("p");
  sitesP.className = "pl-lead";
  sitesP.dataset.role = "public-sites-split";
  sitesP.textContent = copy.sitesSplit;
  const list = doc.createElement("ul");
  list.className = "pl-links";
  for (const link of copy.links) {
    const li = doc.createElement("li");
    const a = doc.createElement("a");
    a.href = link.href;
    if (!String(link.href).startsWith("#")) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    a.textContent = link.label;
    li.appendChild(a);
    list.appendChild(li);
  }
  companySec.appendChild(cH);
  companySec.appendChild(cLead);
  companySec.appendChild(cP);
  companySec.appendChild(sitesP);
  companySec.appendChild(list);
  if (copy.social?.length) {
    const social = doc.createElement("ul");
    social.className = "pl-social";
    social.dataset.role = "public-social";
    social.setAttribute("aria-label", "Social profiles");
    for (const row of copy.social) {
      const li = doc.createElement("li");
      const a = doc.createElement("a");
      a.href = row.href;
      a.target = "_blank";
      a.rel = "noopener noreferrer me";
      if (row.href === MDCC_LINKEDIN_URL) a.dataset.role = "public-linkedin";
      a.textContent = row.label;
      li.appendChild(a);
      social.appendChild(li);
    }
    companySec.appendChild(social);
  }


  body.appendChild(companySec);
  appendPublicVendorDrop({ document: doc, body });
  body.prepend(body.querySelector("#beta-invite"));
  body.prepend(seeSec);
  const main = doc.createElement("main");
  main.appendChild(body);
  root.appendChild(main);

  const footer = doc.createElement("footer");
  footer.className = "pl-footer";
  const footInner = doc.createElement("div");
  footInner.className = "pl-footer-inner";
  const year = new Date().getFullYear();
  const legal = doc.createElement("div");
  legal.textContent = `© ${year} ${copy.legalName}`;
  const addr = doc.createElement("address");
  addr.dataset.role = "public-nap";
  addr.textContent = copy.nap;
  footInner.appendChild(legal);
  footInner.appendChild(addr);
  const sitesRow = doc.createElement("nav");
  sitesRow.className = "pl-footer-sites";
  sitesRow.dataset.role = "public-footer-sites";
  sitesRow.setAttribute("aria-label", "MDCC websites");
  const corpA = doc.createElement("a");
  corpA.href = `${MDCC_CORP_ORIGIN}/`;
  corpA.target = "_blank";
  corpA.rel = "noopener noreferrer";
  corpA.dataset.role = "public-company-site";
  corpA.textContent = `${copy.sitesFootnoteLabel || "Corporate website"} — mdcc.com.ph`;
  const portalSpan = doc.createElement("span");
  portalSpan.textContent = `${copy.portalFootnoteLabel || "Operations website"} — mdcc.online`;
  sitesRow.appendChild(corpA);
  sitesRow.appendChild(portalSpan);
  footInner.appendChild(sitesRow);
  if (copy.social?.length) {
    const footSocial = doc.createElement("ul");
    footSocial.className = "pl-social pl-social--footer";
    footSocial.setAttribute("aria-label", "Social profiles");
    for (const row of copy.social) {
      const li = doc.createElement("li");
      const a = doc.createElement("a");
      a.href = row.href;
      a.target = "_blank";
      a.rel = "noopener noreferrer me";
      if (row.href === MDCC_LINKEDIN_URL) a.dataset.role = "public-linkedin";
      a.textContent = row.label;
      li.appendChild(a);
      footSocial.appendChild(li);
    }
    footInner.appendChild(footSocial);
  }
  prependFooterArrive(footInner, doc);
  appendFieldNotesFooter(footInner, doc);
  footer.appendChild(footInner);
  root.appendChild(footer);

  doc.body.appendChild(root);
  return root;
}

/**
 * True when anonymous Entra-enabled cold load should show the public shell.
 * @param {{ authEnabled?: boolean, account?: object|null, guestMode?: boolean }} [state]
 */
export function shouldShowPublicLanding({
  authEnabled = false,
  account = null,
  guestMode = false,
} = {}) {
  void guestMode;
  if (!authEnabled) return false;
  return !account;
}
