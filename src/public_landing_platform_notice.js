/**
 * Public landing — platform disclaimer + public frame + outsider protection.
 *
 * High-level proposition only. Not a system map, API, or invitation to
 * inspect the employee runtime. Styles stay in this file so
 * public_landing_styles.js (frozen near 900) does not grow.
 */


const ROOT_ID = "luxon-public-landing";
const STYLE_ID = "luxon-public-landing-platform-notice";

export const PLATFORM_NOTICE_COPY = Object.freeze({
  eyebrow: "The technical vision",
  arriveTitle: "Automated Engineering Production for Architectural Projects",
  arriveLead:
    "From concept to as-built, architecture, engineering, and production develop together. Arrive — this screen is the public door. Click Team sign in above if you work here.",
  heading: "Abstract of the OS",
  lead:
    "Architecture is the arrangement of formed, formless, and fixed elements—components sourced from vendors, fabricated off-site, traded, or custom-made—organized as volumetric objects whose identities are defined by their engineering properties: structural, mechanical, electrical, plumbing, and aesthetic. The Architecture of Construction is thus an integrated assembly of all these states, where qualified components are coordinated as a unified system rather than layered or sculpted in isolation. Prefabrication and site work converge under this logic, with off-site building incentivized as the primary means of optimizing and faithfully realizing design intent. The OS develops intelligence from these methodologies through an iterative flow: arrangements and methods are proposed, developed, tested, validated, and refined against evidence and actual outcomes. Each iteration builds on what has been validated, with human review and approval guiding what can be carried forward. Across Offsite Components, the OS component engineering language is Form · Formless · Fix: objects, areas and surface paths, and fittings. Foundation and civil works stay on site.",
  signInCta: "Team sign-in",
  seeResult: "You are being sent back to Team sign-in on Arrive.",
  offer:
    "Invited beta access is available by request for design firms, fabricators, and developers. Vendors use the vendor drop to submit product information for review.",
  frameTitle: "Architecture · Engineering · Production",
  frameNote:
    "Our long-term ambition is an engineering system that carries intent, scope, and schedule together with constraints, human decisions, and verified evidence from concept to as-built across trades and vendors. This is the development direction; the invited beta does not yet prove that complete lifecycle on a live project.",
  frameSteps: Object.freeze([
    "Architecture — the arrangement of Form · Formless · Fix: objects, areas and surface paths, and fittings. Understand a project through how its components behave and relate.",
    "Engineering — develop richer descriptions of those components to achieve specific structural, mechanical, electrical, sanitary, and aesthetic properties, with applicable regulations and standards as requirements to verify.",
    "Production — integrate the actual supply: components built by MDCC or others, coordinated across trades and vendors, and integrated into the project.",
    "Opportunity Engineering — use Form · Formless · Fix to identify and develop uncertainties through evidence, options, and human decisions. Project circumstances shape multiple pathways; the work is not one rigid sequence.",
    "Concept to as-built — drawings begin with concept and develop toward the record of what was actually built. Engineering and production are embedded throughout. Humans approve; production and site evidence establish the as-built record.",
  ]),
  protectTitle: "Project access",
  protect:
    "Project workspaces require an authorized Microsoft account and assigned project access. SharePoint files also require permission to the source library.",
  protectDoor:
    "Registering interest requests an invitation; it does not grant access. Vendor submissions remain pending review.",
  loopTitle: "Bring your next project into the conversation",
  loopLead:
    "Arrive — this screen is the public door. Click Team sign in above if you work here. Tell us about your firm and project. MDCC will review your request for invited beta access. After submitting, send the prepared email to jpc@mdcc.com.ph. Field Notes updates require subscription confirmation.",
  loopCta: "Request beta access",
  hero:
    "Invited beta for design firms, fabricators, and developers. Vendors can share catalogs for review.",
  heroLink: "Discuss your project",
});

/**
 * @param {Document} doc
 */
export function ensurePlatformNoticeStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    #${ROOT_ID} .pl-hero-notice {
      margin: 1.35rem 0 0;
      max-width: 34rem;
      padding: 0.85rem 0 0 0;
      border-top: 1px solid rgba(212, 180, 90, 0.35);
      font-size: max(16px, 1rem);
      line-height: 1.55;
      color: rgba(236, 241, 248, 0.82);
      font-weight: 500;
    }
    #${ROOT_ID} .pl-hero-notice a {
      color: var(--mdcc-gold-soft);
      font-weight: 700;
      text-decoration: none;
      border-bottom: 1px solid rgba(212, 180, 90, 0.45);
    }
    #${ROOT_ID} .pl-hero-notice a:hover {
      color: #fff;
      border-bottom-color: #fff;
    }
    #${ROOT_ID} [data-role="public-platform-notice"] .pl-motto + .pl-steps {
      margin-top: 0.15rem;
    }
    #${ROOT_ID} .pl-interest-form {
      display: grid;
      gap: 0.55rem;
      margin: 1rem 0 0;
      max-width: 28rem;
    }
    #${ROOT_ID} .pl-interest-form label {
      display: grid;
      gap: 0.2rem;
      font-size: max(16px, 1rem);
      font-weight: 600;
      color: var(--mdcc-navy);
    }
    #${ROOT_ID} .pl-interest-form input,
    #${ROOT_ID} .pl-interest-form select,
    #${ROOT_ID} .pl-interest-form textarea {
      font: inherit;
      padding: 0.55rem 0.65rem;
      border: 1px solid var(--mdcc-line);
      border-radius: 1px;
      background: #fff;
      color: var(--mdcc-ink);
    }
    #${ROOT_ID} .pl-interest-form .hp { position: absolute; left: -9999px; }
    #${ROOT_ID} .pl-interest-form button {
      appearance: none;
      margin-top: 0.25rem;
      border: 1px solid var(--mdcc-gold);
      background: var(--mdcc-gold);
      color: var(--mdcc-navy-deep);
      font: inherit;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      padding: 0.75rem 1rem;
      cursor: pointer;
    }
    #${ROOT_ID} .pl-interest-form [data-kind="ok"] { color: #2d5a32; }
    #${ROOT_ID} .pl-interest-form [data-kind="err"] { color: #8a2b2b; }
  `;
  doc.head.appendChild(style);
}

/**
 * Compact hero line — first thing guests read after the CTAs.
 * @param {Document} doc
 * @param {typeof PLATFORM_NOTICE_COPY} [copy]
 */
export function buildPlatformNoticeHero(doc, copy = PLATFORM_NOTICE_COPY) {
  const p = doc.createElement("p");
  p.className = "pl-hero-notice";
  p.dataset.role = "public-platform-notice-hero";
  p.appendChild(doc.createTextNode(`${copy.hero} `));
  const a = doc.createElement("a");
  a.href = "#platform-interest";
  a.textContent = copy.heroLink;
  p.appendChild(a);
  return p;
}

/**
 * Full disclaimer + public frame + protection — first body section.
 * @param {Document} doc
 * @param {typeof PLATFORM_NOTICE_COPY} [copy]
 */
export function buildPlatformNoticeSection(doc, copy = PLATFORM_NOTICE_COPY) {
  const sec = doc.createElement("section");
  sec.className = "pl-section";
  sec.id = "platform-notice";
  sec.dataset.role = "public-platform-notice";

  const wrap = doc.createElement("div");
  wrap.dataset.role = "public-disclaimer";

  const eye = doc.createElement("p");
  eye.className = "pl-eyebrow";
  eye.textContent = copy.eyebrow;

  const h = doc.createElement("h2");
  h.textContent = copy.arriveTitle;

  const purpose = doc.createElement("p");
  purpose.className = "pl-lead";
  purpose.textContent = copy.arriveLead;

  const lead = doc.createElement("p");
  const abstractHeading = doc.createElement("h3");
  abstractHeading.textContent = copy.heading;
  lead.textContent = copy.lead;

  const offer = doc.createElement("p");
  offer.textContent = copy.offer;

  const frameH = doc.createElement("p");
  frameH.className = "pl-motto";
  frameH.textContent = copy.frameTitle;

  const frameNote = doc.createElement("p");
  frameNote.textContent = copy.frameNote;

  const frame = doc.createElement("div");
  frame.setAttribute("aria-label", "Public platform framework");
  for (const step of copy.frameSteps) {
    const p = doc.createElement("p");
    const label = doc.createElement("strong");
    const split = step.indexOf(" — ");
    label.textContent = step.slice(0, split);
    p.append(label, doc.createTextNode(step.slice(split)));
    frame.appendChild(p);
  }

  const protH = doc.createElement("p");
  protH.className = "pl-motto";
  protH.textContent = copy.protectTitle;

  const prot = doc.createElement("p");
  prot.textContent = copy.protect;

  const door = doc.createElement("p");
  door.textContent = copy.protectDoor;

  wrap.appendChild(eye);
  wrap.appendChild(h);
  wrap.appendChild(purpose);
  wrap.appendChild(abstractHeading);
  wrap.appendChild(lead);
  wrap.appendChild(offer);
  wrap.appendChild(frameH);
  wrap.appendChild(frameNote);
  wrap.appendChild(frame);
  wrap.appendChild(protH);
  wrap.appendChild(prot);
  wrap.appendChild(door);
  void import("./public_landing_quality_method.js").then((m) => {
    m.insertQualityMethod(wrap);
  });
  sec.appendChild(wrap);
  return sec;
}

export const PLATFORM_INTEREST_URL = "/v1/platform-interest/";

/**
 * @param {Record<string, string>} raw
 * @returns {{ ok: true, payload: Record<string, string> } | { ok: false, error: string }}
 */
export function validateInterest(raw) {
  const name = String(raw.name || "").trim();
  const work_email = String(raw.work_email || "").trim();
  const company = String(raw.company || "").trim();
  const city = String(raw.city || "").trim();
  const party = String(raw.party || "").trim();
  const note = String(raw.note || "").trim();
  const website = String(raw.website || "").trim();
  // Honeypot: fail with an EMPTY error — the submit handler stays silent.
  if (website) return { ok: false, error: "" };
  if (!name || !company || !city) {
    return {
      ok: false,
      error: "Name, company, and city are missing. Enter your name, company, and city, then click Request beta access.",
    };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(work_email)) {
    return { ok: false, error: "Use a work email." };
  }
  if (party !== "design_party" && party !== "developer" && party !== "fabricator") {
    return { ok: false, error: "Choose design firm, fabricator, or developer." };
  }
  return {
    ok: true,
    payload: { name, work_email, company, city, party, note, website: "" },
  };
}

/**
 * @param {Document} doc
 * @param {typeof PLATFORM_NOTICE_COPY} copy
 */
function buildInterestForm(doc, copy) {
  const wrap = doc.createElement("section");
  wrap.className = "pl-section";
  wrap.id = "platform-interest";
  wrap.dataset.role = "public-platform-interest";

  const h = doc.createElement("h2");
  h.textContent = copy.loopTitle;
  const lead = doc.createElement("p");
  lead.textContent = copy.loopLead;

  const form = doc.createElement("form");
  form.className = "pl-interest-form";
  form.setAttribute("novalidate", "");
  for (const [name, label, type] of [
    ["name", "Name", "text"],
    ["work_email", "Work email", "email"],
    ["company", "Company", "text"],
    ["city", "City", "text"],
  ]) {
    const lab = doc.createElement("label");
    lab.appendChild(doc.createTextNode(label));
    const input = doc.createElement("input");
    input.name = name;
    input.type = type;
    input.required = true;
    lab.appendChild(input);
    form.appendChild(lab);
  }
  const partyLab = doc.createElement("label");
  partyLab.appendChild(doc.createTextNode("I am"));
  const sel = doc.createElement("select");
  sel.name = "party";
  sel.required = true;
  for (const [value, label] of [
    ["", "Pick one"],
    ["design_party", "A design firm"],
    ["fabricator", "A fabricator"],
    ["developer", "A developer"],
  ]) {
    const opt = doc.createElement("option");
    opt.value = value;
    opt.textContent = label;
    sel.appendChild(opt);
  }
  partyLab.appendChild(sel);
  form.appendChild(partyLab);

  const noteLab = doc.createElement("label");
  noteLab.appendChild(doc.createTextNode("Your project or coordination challenge (optional)"));
  const ta = doc.createElement("textarea");
  ta.name = "note";
  ta.rows = 3;
  ta.maxLength = 500;
  noteLab.appendChild(ta);
  form.appendChild(noteLab);

  const hp = doc.createElement("label");
  hp.className = "hp";
  hp.setAttribute("aria-hidden", "true");
  hp.appendChild(doc.createTextNode("Website"));
  const hpIn = doc.createElement("input");
  hpIn.name = "website";
  hpIn.tabIndex = -1;
  hpIn.autocomplete = "off";
  hp.appendChild(hpIn);
  form.appendChild(hp);

  const btn = doc.createElement("button");
  btn.type = "submit";
  btn.dataset.luxonHighlight = "1";
  btn.dataset.role = "public-platform-interest-send";
  btn.textContent = copy.loopCta;
  form.appendChild(btn);
  const msg = doc.createElement("p");
  msg.dataset.role = "public-platform-interest-msg";
  msg.setAttribute("role", "status");
  msg.setAttribute("aria-live", "polite");
  form.appendChild(msg);

  const _mailFallback = () => {
    const mail = doc.createElement("a");
    mail.href = "mailto:jpc@mdcc.com.ph";
    mail.textContent = "Email jpc@mdcc.com.ph";
    msg.appendChild(doc.createTextNode(" "));
    msg.appendChild(mail);
    const notes = doc.createElement("a");
    notes.href = "/notes";
    notes.textContent = "Read Field Notes";
    msg.appendChild(doc.createTextNode(" · "));
    msg.appendChild(notes);
  };

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (btn.disabled) return;
    const raw = Object.fromEntries(new FormData(form).entries());
    const checked = validateInterest(raw);
    if (!checked.ok) {
      // Honeypot trips are silent no-ops (empty error) — never coach a bot.
      if (checked.error) {
        msg.textContent = checked.error;
        msg.dataset.kind = "err";
      }
      return;
    }
    btn.disabled = true;
    let stored = false;
    try {
      const res = await fetch(PLATFORM_INTEREST_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(checked.payload),
        signal: AbortSignal.timeout(30_000),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        msg.textContent =
          res.status === 429
            ? "Too many attempts — try again in a minute, or"
            : typeof data.detail === "string"
              ? data.detail
              : "Could not store interest.";
        msg.dataset.kind = "err";
        _mailFallback();
        return;
      }
      stored = true;
      msg.textContent =
        data.message ||
        "Request received. MDCC will review your project and contact you about invited beta access.";
      msg.dataset.kind = "ok";
      if (data.mailto) {
        const mail = doc.createElement("a");
        mail.href = data.mailto;
        mail.textContent = "Open mail to jpc@mdcc.com.ph";
        msg.appendChild(doc.createTextNode(" "));
        msg.appendChild(mail);
        try {
          doc.defaultView?.location?.assign?.(data.mailto);
        } catch {
          /* keep the visible link */
        }
      }
      if (data.blog) {
        const blog = doc.createElement("a");
        blog.href = data.blog;
        blog.textContent = "Read Field Notes";
        msg.appendChild(doc.createTextNode(" · "));
        msg.appendChild(blog);
      }
      if (data.blog_join?.confirm_url) {
        const confirm = doc.createElement("a");
        confirm.href = data.blog_join.confirm_url;
        confirm.textContent = "Confirm this address for the blog";
        msg.appendChild(doc.createTextNode(" · "));
        msg.appendChild(confirm);
      }
    } catch {
      msg.textContent = "Gateway not reachable.";
      msg.dataset.kind = "err";
      _mailFallback();
    } finally {
      // Stored once = stays locked (no accidental double POST). Errors re-enable.
      if (!stored) btn.disabled = false;
    }
  });

  wrap.appendChild(h);
  wrap.appendChild(lead);
  wrap.appendChild(form);
  return wrap;
}

/**
 * @param {{ document?: Document, heroContent: HTMLElement, body: HTMLElement }} opts
 */
export function appendPublicPlatformNotice({
  document: doc = document,
  heroContent,
  body,
} = {}) {
  if (!doc || !heroContent || !body) return;
  ensurePlatformNoticeStyles(doc);
  heroContent.appendChild(buildPlatformNoticeHero(doc));
  const notice = buildPlatformNoticeSection(doc);
  body.insertBefore(notice, body.firstChild);
  notice.after(buildInterestForm(doc, PLATFORM_NOTICE_COPY));
}
