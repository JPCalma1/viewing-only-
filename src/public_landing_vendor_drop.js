/**
 * Public landing — vendor drop. Pending review; no silent catalog.
 */

import { listingTicketEnabled } from "./listing_ticket_flag.js";

const ROOT_ID = "luxon-public-landing";
const STYLE_ID = "luxon-public-landing-vendor-drop";

export const VENDOR_DROP_URL = "/v1/vendor-drop/";
export const VENDOR_DROP_FILE_URL = "/v1/vendor-drop/files";
export const VENDOR_DROP_INVITE_URL = (id) =>
  `/v1/vendor-drop/invitations/${encodeURIComponent(id)}`;
export const VENDOR_DROP_INVITE_REPLY_URL = (id) =>
  `/v1/vendor-drop/invitations/${encodeURIComponent(id)}/replies`;
export const VENDOR_DROP_INVITE_FILE_URL = (id) =>
  `/v1/vendor-drop/invitations/${encodeURIComponent(id)}/files`;
export const VENDOR_DROP_INVITE_MATCH_URL = (id) =>
  `/v1/vendor-drop/invitations/${encodeURIComponent(id)}/match`;
export const VENDOR_DROP_FILE_CAP = 4 * 1024 * 1024;
export const VENDOR_DROP_FILE_ACCEPT =
  ".pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx,.xls,.zip,.step,.stp,.dxf,.dwg,.ifc";

/** String or dict HTTPException detail. A dict shows reason (and fix) instead of a generic fallback. */
export function httpDetailText(detail, fallback = "") {
  if (typeof detail === "string" && detail.trim()) return detail;
  if (detail && typeof detail === "object") {
    const reason = String(detail.reason || "").trim();
    const message = String(detail.message || "").trim();
    const fix = String(detail.fix || "").trim();
    const lead = reason || message;
    if (lead && fix && lead !== fix) return `${lead}: ${fix}`;
    if (lead) return lead;
    if (fix) return fix;
  }
  return fallback;
}

function postJson(url, payload) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  });
}

export const VENDOR_DROP_COPY = Object.freeze({
  eyebrow: "Vendors",
  heading: "Put your products in the conversation",
  lead:
    "Arrive — this screen is not a bid. Click Team sign in above if you work here. Share a catalog link, upload supported files, or describe what you supply. Submissions go to platform catalog review and stay pending review until an MDCC reviewer adds them to the vendor list. For a private reply to a project firm, use the invitation link that firm issued. Questions: jpc@mdcc.com.ph.",
  ticket:
    "A ₱100 / $2 listing ticket (pay outside — send the receipt to jpc@mdcc.com.ph) queues GPU to read a brochure. Not live until an MDCC human commits. CSV / XLSX skip the box. No card on this form.",
  cta: "Submit for review",
});

export function readInviteId(search) {
  try {
    const raw = String(search || "").replace(/^\?/, "");
    return String(new URLSearchParams(raw).get("invite") || "").trim();
  } catch {
    return "";
  }
}

/**
 * @param {HTMLElement} sec
 * @param {string} search
 * @param {(input: RequestInfo, init?: RequestInit) => Promise<Response>} [fetchFn]
 */
export async function bindInvitationDestination(sec, search, fetchFn = fetch) {
  const invite = readInviteId(search);
  const form = sec?.querySelector?.("form.pl-vendor-drop-form");
  const heading = sec?.querySelector?.('[data-role="public-vendor-drop-heading"]');
  const lead = sec?.querySelector?.('[data-role="public-vendor-drop-lead"]');
  const btn = sec?.querySelector?.('[data-role="public-vendor-drop-send"]');
  const msg = sec?.querySelector?.('[data-role="public-vendor-drop-msg"]');
  if (!invite || !form) return { destination: "catalog" };
  form.dataset.destination = "pending";
  if (btn) btn.disabled = true;
  if (lead) lead.textContent = "Checking this invitation — it does not open the catalog until it is valid.";
  try {
    const res = await fetchFn(VENDOR_DROP_INVITE_URL(invite), {
      method: "GET",
      signal: AbortSignal.timeout(30_000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      form.dataset.destination = "invalid";
      if (heading) heading.textContent = "This invitation is not valid — not the catalog";
      if (lead) {
        lead.textContent =
          "This invitation is not valid or was revoked. It does not open platform catalog review. Ask the firm for a new link.";
      }
      if (msg) {
        msg.textContent = "Invitation not valid — the catalog drop is not used.";
        msg.dataset.kind = "err";
      }
      return { destination: "invalid" };
    }
    form.dataset.destination = "invitation";
    form.dataset.inviteId = invite;
    if (heading) heading.textContent = data.heading || "Private reply to this firm's invitation — not the catalog";
    if (lead) lead.textContent = data.lead || "";
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Next — send private reply";
    }
    paintSpecTemplate(sec, data.spec_template);
    wireSpecMatchPreview(sec, invite, fetchFn);
    return { destination: "invitation", workspace: data.workspace, spec_template: data.spec_template || null };
  } catch {
    form.dataset.destination = "invalid";
    if (lead) {
      lead.textContent =
        "Could not check this invitation. It does not fall back to the platform catalog.";
    }
    return { destination: "invalid" };
  }
}

/** @param {Document} doc */
export function ensureVendorDropStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    #${ROOT_ID} .pl-vendor-drop-form {
      display: grid;
      gap: 0.55rem;
      margin: 1rem 0 0;
      max-width: 28rem;
    }
    #${ROOT_ID} .pl-vendor-drop-form label {
      display: grid;
      gap: 0.2rem;
      font-size: max(16px, 1rem);
      font-weight: 600;
      color: var(--mdcc-navy);
    }
    #${ROOT_ID} .pl-vendor-drop-form input,
    #${ROOT_ID} .pl-vendor-drop-form textarea {
      font: inherit;
      padding: 0.55rem 0.65rem;
      border: 1px solid var(--mdcc-line);
      border-radius: 1px;
      background: #fff;
      color: var(--mdcc-ink);
    }
    #${ROOT_ID} .pl-vendor-drop-form .hp { position: absolute; left: -9999px; }
    #${ROOT_ID} .pl-vendor-drop-form button {
      appearance: none;
      margin-top: 0.25rem;
      border: 1px solid var(--mdcc-navy);
      background: var(--mdcc-navy);
      color: #fff;
      font: inherit;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      padding: 0.75rem 1rem;
      cursor: pointer;
    }
    #${ROOT_ID} .pl-vendor-drop-form [data-kind="ok"] { color: #2d5a32; }
    #${ROOT_ID} .pl-vendor-drop-form [data-kind="err"] { color: #8a2b2b; }
    #${ROOT_ID} [data-spec-template],
    #${ROOT_ID} [data-spec-match] {
      display: grid;
      gap: 0.25rem;
      margin: 0.75rem 0 0;
      max-width: 36rem;
      font-size: max(16px, 1rem);
    }
    #${ROOT_ID} [data-spec-schematic] svg { max-width: 100%; height: auto; }
  `;
  doc.head.appendChild(style);
}

/**
 * @param {Record<string, string>} raw
 * @returns {{ ok: true, payload: Record<string, string> } | { ok: false, error: string }}
 */
export function validateVendorDrop(raw) {
  const name = String(raw.name || "").trim();
  const work_email = String(raw.work_email || "").trim();
  const company = String(raw.company || "").trim();
  const share_url = String(raw.share_url || "").trim();
  const note = String(raw.note || "").trim();
  const website = String(raw.website || "").trim();
  if (website) return { ok: false, error: "" };
  if (!name || !company) {
    return {
      ok: false,
      error: "Cannot send — name and company are missing. Click Next after you fill them.",
    };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(work_email)) {
    return { ok: false, error: "Use a work email." };
  }
  if (share_url && !/^https:\/\/\S+$/.test(share_url)) {
    return { ok: false, error: "Share link must be an https URL." };
  }
  return { ok: true, payload: { name, work_email, company, share_url, note, website: "" } };
}

/**
 * @param {Document} doc
 * @param {typeof VENDOR_DROP_COPY} [copy]
 */
export function buildVendorDropSection(doc, copy = VENDOR_DROP_COPY) {
  const sec = doc.createElement("section");
  sec.className = "pl-section";
  sec.id = "vendor-drop";
  sec.dataset.role = "public-vendor-drop";

  const eye = doc.createElement("p");
  eye.className = "pl-eyebrow";
  eye.textContent = copy.eyebrow;
  const h = doc.createElement("h2");
  h.dataset.role = "public-vendor-drop-heading";
  h.textContent = copy.heading;
  const lead = doc.createElement("p");
  lead.dataset.role = "public-vendor-drop-lead";
  lead.textContent = copy.lead;
  sec.appendChild(eye);
  sec.appendChild(h);
  sec.appendChild(lead);
  if (copy.ticket && listingTicketEnabled()) {
    const ticket = doc.createElement("p");
    ticket.className = "pl-vendor-drop-ticket";
    ticket.dataset.role = "public-vendor-drop-ticket";
    ticket.textContent = copy.ticket;
    sec.appendChild(ticket);
  }

  const form = doc.createElement("form");
  form.className = "pl-vendor-drop-form";
  form.setAttribute("novalidate", "");
  form.dataset.destination = "catalog";
  for (const [name, label, type, required] of [
    ["name", "Name", "text", true],
    ["work_email", "Work email", "email", true],
    ["company", "Company", "text", true],
    ["share_url", "Share link (SharePoint / Drive / Dropbox — optional)", "url", false],
  ]) {
    const lab = doc.createElement("label");
    lab.appendChild(doc.createTextNode(label));
    const input = doc.createElement("input");
    input.name = name;
    input.type = type;
    input.required = Boolean(required);
    lab.appendChild(input);
    form.appendChild(lab);
  }
  const noteLab = doc.createElement("label");
  noteLab.appendChild(doc.createTextNode("What you sell (optional)"));
  const ta = doc.createElement("textarea");
  ta.name = "note";
  ta.rows = 3;
  ta.maxLength = 500;
  noteLab.appendChild(ta);
  form.appendChild(noteLab);

  const fileLab = doc.createElement("label");
  fileLab.appendChild(
    doc.createTextNode("One brochure / price list (optional, ≤4 MB — PDF, image, CSV/XLSX, ZIP, STEP/DXF/DWG)"),
  );
  const fileIn = doc.createElement("input");
  fileIn.name = "brochure";
  fileIn.type = "file";
  fileIn.accept = VENDOR_DROP_FILE_ACCEPT;
  fileIn.dataset.role = "public-vendor-drop-file";
  fileLab.appendChild(fileIn);
  form.appendChild(fileLab);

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
  btn.dataset.role = "public-vendor-drop-send";
  btn.textContent = copy.cta;
  form.appendChild(btn);
  const msg = doc.createElement("p");
  msg.dataset.role = "public-vendor-drop-msg";
  msg.setAttribute("role", "status");
  msg.setAttribute("aria-live", "polite");
  form.appendChild(msg);

  const _mailFallback = () => {
    const mail = doc.createElement("a");
    mail.href = "mailto:jpc@mdcc.com.ph";
    mail.textContent = "Email jpc@mdcc.com.ph";
    msg.appendChild(doc.createTextNode(" "));
    msg.appendChild(mail);
  };

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (btn.disabled) return;
    const raw = Object.fromEntries(new FormData(form).entries());
    const checked = validateVendorDrop(raw);
    if (!checked.ok) {
      if (checked.error) {
        msg.textContent = checked.error;
        msg.dataset.kind = "err";
      }
      return;
    }
    const dest = String(form.dataset.destination || "catalog");
    const inviteId = String(form.dataset.inviteId || "").trim();
    if (dest === "invalid" || dest === "pending") {
      msg.textContent = "This invitation does not open the platform catalog.";
      msg.dataset.kind = "err";
      return;
    }
    if (dest === "invitation" && !inviteId) {
      msg.textContent = "Invitation missing — not sent to the catalog.";
      msg.dataset.kind = "err";
      return;
    }
    const postUrl =
      dest === "invitation" ? VENDOR_DROP_INVITE_REPLY_URL(inviteId) : VENDOR_DROP_URL;
    const fileUrl =
      dest === "invitation" ? VENDOR_DROP_INVITE_FILE_URL(inviteId) : VENDOR_DROP_FILE_URL;
    btn.disabled = true;
    let stored = false;
    try {
      const res = await postJson(postUrl, checked.payload);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        msg.textContent =
          res.status === 429
            ? "Too many attempts — try again in a minute, or"
            : httpDetailText(data.detail, "Could not store the drop.");
        msg.dataset.kind = "err";
        if (dest !== "invitation") _mailFallback();
        return;
      }
      stored = true;
      msg.textContent =
        data.message ||
        "Drop stored. It is queued on pending review — not a bid. Someone at MDCC reviews it.";
      msg.dataset.kind = "ok";
      const file = fileIn.files && fileIn.files[0];
      if (file) {
        if (file.size > VENDOR_DROP_FILE_CAP) {
          msg.appendChild(doc.createTextNode(" File skipped: over the 4 MB cap — keep it in the share link."));
        } else {
          try {
            const buf = await file.arrayBuffer();
            let bin = "";
            const bytes = new Uint8Array(buf);
            for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
            const fres = await postJson(fileUrl, {
              ...checked.payload,
              filename: file.name,
              content_b64: btoa(bin),
            });
            const fdata = await fres.json().catch(() => ({}));
            const refused = httpDetailText(fdata.detail, "");
            msg.appendChild(
              doc.createTextNode(
                fres.ok
                  ? " File stored in quarantine, pending review."
                  : refused
                    ? ` File not stored: ${refused}.`
                    : " File not stored: no reason from the server. Email jpc@mdcc.com.ph.",
              ),
            );
          } catch {
            msg.appendChild(doc.createTextNode(" File not stored: connection failed — the drop itself is safe."));
          }
        }
      }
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
    } catch {
      msg.textContent = "Gateway not reachable.";
      msg.dataset.kind = "err";
      if (dest !== "invitation") _mailFallback();
    } finally {
      if (!stored) btn.disabled = false;
    }
  });

  sec.appendChild(form);
  return sec;
}

const LEED_KEYS = ["epd_present", "recycled_content_pct", "voc_class", "fsc", "restricted_substance_clear"];

function leedLine(leed) {
  return LEED_KEYS.map((key) => {
    const value = leed ? leed[key] : null;
    if (value === null || value === undefined || value === "") return `${key} unread`;
    return `${key} ${value}`;
  }).join(", ");
}

function citedSvg(doc, svgText) {
  const raw = String(svgText || "");
  if (!raw || /<script/i.test(raw)) return null;
  let parsed;
  try {
    parsed = new doc.defaultView.DOMParser().parseFromString(raw, "image/svg+xml");
  } catch {
    return null;
  }
  const root = parsed.documentElement;
  if (!root || String(root.nodeName || "").toLowerCase() !== "svg") return null;
  if (root.querySelector("script")) return null;
  return doc.importNode(root, true);
}

/** Brand-neutral Spec Template. Missing LEED stays the word unread. */
export function paintSpecTemplate(sec, template, doc = sec?.ownerDocument) {
  if (!sec || !doc) return;
  const form = sec.querySelector("form.pl-vendor-drop-form");
  let card = sec.querySelector("[data-spec-template]");
  if (!card) {
    card = doc.createElement("div");
    card.dataset.specTemplate = "";
    if (form) form.before(card);
    else sec.appendChild(card);
  }
  card.replaceChildren();
  const title = doc.createElement("p");
  title.textContent = "Spec Template";
  card.appendChild(title);
  const spec = template && typeof template === "object" ? template : null;
  const hasSpec = Boolean(
    spec &&
      (spec.mark || spec.quantity || spec.required_dimensions || spec.fire_rating ||
        spec.acoustic_minimum || spec.wall_thickness || spec.schematic_svg || spec.schematic_name),
  );
  if (!hasSpec) {
    const empty = doc.createElement("p");
    empty.textContent = "No Spec Template on this invitation.";
    card.appendChild(empty);
    return;
  }
  const lines = [
    ["Mark", spec.mark],
    ["Quantity", [spec.quantity, spec.uom].filter(Boolean).join(" ")],
    ["Required dimensions", spec.required_dimensions],
    ["Fire", spec.fire_rating],
    ["STC", spec.acoustic_minimum],
    ["Wall thickness", spec.wall_thickness],
    ["LEED", leedLine(spec.leed)],
  ];
  for (const [label, value] of lines) {
    const row = doc.createElement("p");
    row.dataset.specField = label;
    row.textContent = `${label}: ${value || "unread"}`;
    card.appendChild(row);
  }
  const holder = doc.createElement("div");
  holder.dataset.specSchematic = "";
  const svg = citedSvg(doc, spec.schematic_svg);
  if (svg) holder.appendChild(svg);
  else if (spec.schematic_name) {
    const name = doc.createElement("p");
    name.textContent = `Schematic: ${spec.schematic_name}`;
    holder.appendChild(name);
  }
  card.appendChild(holder);
}

function statusLine(label, cell) {
  const status = cell && cell.status ? cell.status : "unread";
  return `${label}: ${status}`;
}

/** Live preview of one drop against the Spec Template. */
export function paintSpecMatch(sec, match, doc = sec?.ownerDocument) {
  if (!sec || !doc) return;
  const form = sec.querySelector("form.pl-vendor-drop-form");
  let box = sec.querySelector("[data-spec-match]");
  if (!box) {
    box = doc.createElement("div");
    box.dataset.specMatch = "";
    const card = sec.querySelector("[data-spec-template]");
    if (card) card.after(box);
    else if (form) form.before(box);
    else sec.appendChild(box);
  }
  box.replaceChildren();
  const title = doc.createElement("p");
  title.textContent = "Spec and LEED match";
  box.appendChild(title);
  const got = match && typeof match === "object" ? match : {};
  const performance = got.performance || {};
  const leed = got.leed || {};
  const commercial = got.commercial || {};
  const rows = [
    statusLine("Dimensions", { status: got.envelope?.verdict || "envelope unread" }),
    statusLine("Fire", performance.fire_rating),
    statusLine("STC", performance.acoustic_minimum),
    statusLine("Wall thickness", performance.wall_thickness),
    statusLine("EPD", leed.epd_present),
    statusLine("Recycled content", leed.recycled_content_pct),
    statusLine("VOC", leed.voc_class),
    statusLine("FSC", leed.fsc),
    statusLine("Restricted substance", leed.restricted_substance_clear),
    statusLine("Price", commercial.unit_price),
    statusLine("Currency", commercial.currency),
    statusLine("Effective from", commercial.effective_from),
  ];
  for (const line of rows) {
    const row = doc.createElement("p");
    row.textContent = line;
    box.appendChild(row);
  }
}

function wireSpecMatchPreview(sec, invite, fetchFn) {
  const note = sec.querySelector('textarea[name="note"]');
  const fileIn = sec.querySelector('input[name="brochure"]');
  if (!note && !fileIn) return;
  const refresh = async () => {
    let bodyNote = String(note?.value || "");
    const file = fileIn?.files && fileIn.files[0];
    const filename = file?.name || "";
    if (file && /\.(csv|json|txt)$/i.test(filename)) {
      try {
        bodyNote = await file.text();
      } catch {
        bodyNote = String(note?.value || "");
      }
    }
    try {
      const res = await fetchFn(VENDOR_DROP_INVITE_MATCH_URL(invite), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: bodyNote.slice(0, 8000), filename: filename.slice(0, 240), declared: {} }),
        signal: AbortSignal.timeout(30_000),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) paintSpecMatch(sec, data.spec_match);
    } catch {
      paintSpecMatch(sec, null);
    }
  };
  note?.addEventListener("input", () => { void refresh(); });
  fileIn?.addEventListener("change", () => { void refresh(); });
}

/**
 * @param {{ document?: Document, body: HTMLElement }} opts
 */
export function appendPublicVendorDrop({ document: doc = document, body, search } = {}) {
  if (!doc || !body) return;
  ensureVendorDropStyles(doc);
  const sec = buildVendorDropSection(doc);
  body.appendChild(sec);
  const q = search ?? doc.defaultView?.location?.search ?? "";
  if (readInviteId(q)) {
    void bindInvitationDestination(sec, q);
  }
}
