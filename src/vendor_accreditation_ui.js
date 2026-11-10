/**
 * Vendor accreditation + product-media UI helpers (Vendors panel).
 *
 * Split out of ``vendor_catalog_panel.js`` to keep that file within the line
 * budget while it grows the image-peg cards, the accreditation tier badge +
 * expiry warnings, and the admin upload / approval-gate controls. No new panel
 * is registered (the surface budget is unchanged) — these are pure render +
 * gateway-client helpers the Vendors panel composes.
 *
 * Gateway surface (see ``app/openclaw/vendor_accreditation_api.py`` +
 * ``VENDOR_CATALOG_INGEST.md`` §11):
 *   * product media: ``…/products/{sku}/media/sign`` → presigned POST → ``…/media``
 *   * accreditation: ``…/accreditation/documents/sign`` → POST → ``…/documents``,
 *     ``…/accreditation/decision`` (the human gate), ``PATCH …/accreditation``.
 *
 * Object keys are stored; URLs are resolved server-side at read time and arrive
 * pre-resolved on the enriched ``GET /v1/vendors/{id}`` payload.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { pegThumb } from "./vendor_peg_thumb.js";
import { fetchWithDeadline } from "./fetch_deadline.js";

const enc = (s) => encodeURIComponent(String(s || ""));

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

async function _gw(path, init = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error("Gateway not configured.");
  const url = auth.gatewayUrl.replace(/\/+$/, "") + path;
  const r = await fetchWithDeadline(url, {
    mode: "cors",
    cache: "no-store",
    ...init,
    headers: {
      Authorization: auth.authorization,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

async function _uploadToPresignedPost(presigned, file) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(presigned?.fields || {})) fd.append(k, v);
  fd.append("Content-Type", file.type || "application/octet-stream");
  fd.append("file", file, file.name);
  const r = await fetchWithDeadline(presigned.url, { method: "POST", mode: "cors", body: fd });
  if (!r.ok && r.status !== 201 && r.status !== 204) {
    throw new Error(`upload failed: HTTP ${r.status}`);
  }
}

// --- gateway clients --------------------------------------------------------

export async function uploadAndAttachMedia(vendorId, sku, file, { caption = "", kind = "image" } = {}) {
  const sign = await _gw(`/v1/vendors/${enc(vendorId)}/products/${enc(sku)}/media/sign`, {
    method: "POST",
    body: JSON.stringify({
      files: [{ rel_path: file.name, content_type: file.type || "application/octet-stream", size: file.size }],
    }),
  });
  const up = sign?.uploads?.[0];
  if (!up) throw new Error("no presigned upload returned");
  await _uploadToPresignedPost(up.presigned_post, file);
  return _gw(`/v1/vendors/${enc(vendorId)}/products/${enc(sku)}/media`, {
    method: "POST",
    body: JSON.stringify({ object_key: up.key, kind, caption, content_type: file.type || "" }),
  });
}

export async function removeMedia(vendorId, sku, objectKey) {
  return _gw(
    `/v1/vendors/${enc(vendorId)}/products/${enc(sku)}/media?object_key=${enc(objectKey)}`,
    { method: "DELETE" },
  );
}

export async function uploadAndAttachDoc(vendorId, file, { docType = "other", expiryAt = "" } = {}) {
  const sign = await _gw(`/v1/vendors/${enc(vendorId)}/accreditation/documents/sign`, {
    method: "POST",
    body: JSON.stringify({
      files: [{ rel_path: file.name, content_type: file.type || "application/pdf", size: file.size }],
    }),
  });
  const up = sign?.uploads?.[0];
  if (!up) throw new Error("no presigned upload returned");
  await _uploadToPresignedPost(up.presigned_post, file);
  return _gw(`/v1/vendors/${enc(vendorId)}/accreditation/documents`, {
    method: "POST",
    body: JSON.stringify({ object_key: up.key, doc_type: docType, expiry_at: expiryAt }),
  });
}

export async function decideAccreditation(vendorId, action, { validUntil = "", notes = "" } = {}) {
  return _gw(`/v1/vendors/${enc(vendorId)}/accreditation/decision`, {
    method: "POST",
    body: JSON.stringify({ action, valid_until: validUntil, notes }),
  });
}

export async function patchAccreditation(vendorId, { validUntil, notes } = {}) {
  const body = {};
  if (validUntil != null) body.valid_until = validUntil;
  if (notes != null) body.review_notes = notes;
  return _gw(`/v1/vendors/${enc(vendorId)}/accreditation`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

/** Admin: bind an Entra subject (UPN/email) so the vendor can use /v1/vendors/me. */
export async function bindVendorAccount(vendorId, subject) {
  const sub = String(subject || "").trim();
  if (!sub) throw new Error("Subject (Entra UPN / email) is required.");
  return _gw(`/v1/vendors/${enc(vendorId)}/bindings`, {
    method: "POST",
    body: JSON.stringify({ subject: sub }),
  });
}

/**
 * Admin bind control — required after self-register before /me catalog works.
 * @param {object} detail
 * @param {{ canAdmin?: boolean, vendorId?: string, run?: Function }} ctx
 */
export function accountBindSection(detail, ctx) {
  if (!ctx?.canAdmin || typeof ctx.run !== "function") return null;
  const vendorId = String(ctx.vendorId || detail?.vendor_id || "").trim();
  if (!vendorId) return null;
  const form = el("details", { cls: "vcat-form" }, [
    el("summary", { text: "Bind account (admin)" }),
  ]);
  form.appendChild(
    el("p", {
      cls: "vcat-acc-who",
      text: "Link an Entra UPN/email so this vendor can open Vendor self-service (Register vendor) and, after accreditation, quote RFQs and upload a catalog. Self-register alone does not bind.",
    }),
  );
  const subjectIn = el("input", {
    cls: "vcat-input",
    attrs: {
      type: "email",
      placeholder: "ops@vendor.com / Entra UPN",
      "aria-label": "Subject to bind",
    },
  });
  const btn = el("button", {
    cls: "step-dec-btn step-dec-btn-approve",
    text: "Bind account",
    attrs: { type: "button" },
  });
  btn.addEventListener("click", () =>
    ctx.run(
      () => bindVendorAccount(vendorId, subjectIn.value),
      "Account bound — vendor can use /me after sign-in.",
    ),
  );
  const row = el("div", { cls: "vcat-vendor-actions" });
  row.append(subjectIn, btn);
  form.appendChild(row);
  return form;
}

// --- render helpers ---------------------------------------------------------

const _TIER_LABELS = {
  accredited_proven: ["★ Accredited (proven)", "ok"],
  accredited: ["✓ Accredited", "ok"],
  provisional: ["Provisional", "warn"],
  suspended: ["Suspended", "bad"],
  expired: ["Expired", "bad"],
  unaccredited: ["Unaccredited", "muted"],
};

/** A small tier badge fed by a list summary (accreditation_tier/status) or the
 * enriched accreditation view (tier/effective_status). */
export function accreditationBadge(src) {
  const tier = String(
    src?.accreditation_tier || src?.tier || src?.accreditation_status || src?.effective_status || "",
  )
    .trim()
    .toLowerCase();
  const t = tier || "unaccredited";
  const [label, kind] = _TIER_LABELS[t] || [t, "muted"];
  return el("span", {
    cls: "luxon-pill",
    text: label,
    title: `Accreditation tier: ${t}`,
    attrs: { "data-vacc": "", "data-tier": t, "data-kind": kind },
  });
}

/** A price-validity chip for a product (``data-kind`` ok|bad), or null when the
 * product declares no validity date. */
export function priceStatusChip(p) {
  const until = String(p?.price_valid_until || "").trim();
  if (!until) return null;
  const d = new Date(`${until.slice(0, 10)}T00:00:00Z`);
  const expired = Number.isFinite(d.getTime()) && d.getTime() < Date.now();
  return el("span", {
    cls: "luxon-pill",
    text: expired ? `price expired ${until}` : `valid → ${until}`,
    attrs: { "data-vcat": "", "data-kind": expired ? "bad" : "ok" },
  });
}

/** Image-peg + STEP-model cell for a product row: thumbnail(s), a "part file"
 * badge when a CAD/STEP model is attached (§7.7), and (admin) add/remove
 * controls for both. */
export function productMediaCell(p, ctx) {
  const cell = el("div", { cls: "vcat-media-cell" });
  const media = Array.isArray(p?.media) ? p.media : [];
  const imgs = media.filter((m) => m && (m.kind === "image" || !m.kind) && m.url);
  if (imgs.length) {
    for (const m of imgs.slice(0, 4)) {
      const fig = el("span", { cls: "vcat-media-fig", style: "position:relative;display:inline-block;margin:0 4px 4px 0" });
      // Shared decision-face peg (lazy + click-to-open); admin × still overlays.
      fig.appendChild(
        pegThumb(m.url, {
          alt: m.caption || String(p.sku || ""),
          title: m.caption || p.sku || "",
        }),
      );
      if (ctx.canAdmin) {
        const del = el("button", {
          cls: "vcat-unlink-btn",
          text: "×",
          title: "Remove image",
          style: "position:absolute;top:-6px;right:-6px",
          attrs: { type: "button" },
        });
        del.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          ctx.run(() => removeMedia(ctx.vendorId, p.sku, m.object_key), "Image removed.");
        });
        fig.appendChild(del);
      }
      cell.appendChild(fig);
    }
  } else {
    cell.appendChild(el("span", { cls: "vcat-unlinked", text: "— no image" }));
  }
  cell.appendChild(stepModelBadge(p, ctx));
  if (ctx.canAdmin) {
    cell.appendChild(_imageUpload(p, ctx));
    cell.appendChild(_stepModelUpload(p, ctx));
  }
  return cell;
}

function _imageUpload(p, ctx) {
  const label = el("label", { cls: "vcat-media-add", title: "Upload a product image (peg)" });
  const input = el("input", { attrs: { type: "file", accept: "image/*" }, style: "display:none" });
  const btn = el("button", { cls: "vcat-linkbtn", text: "+ image", attrs: { type: "button" } });
  btn.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    const file = input.files && input.files[0];
    if (!file) return;
    ctx.run(() => uploadAndAttachMedia(ctx.vendorId, p.sku, file, {}), "Image uploaded.");
  });
  label.append(btn, input);
  return label;
}

/** Envelope caption ("1200×300×150mm", "step_geometry" / "pdf_text" sourced),
 * or "" when nothing was derived (the file is still stored either way). */
function _envelopeCaption(m) {
  const env = m?.envelope_mm;
  if (!env) return "";
  const round = (v) => Math.round(Number(v) || 0);
  const src = m.dimension_source === "pdf_text" ? " (from cut-sheet text)" : "";
  return `${round(env.length_mm)}×${round(env.width_mm)}×${round(env.height_mm)}mm${src}`;
}

/** Part-file badge (§7.7): a servable-STEP link when the vendor attached a
 * native CAD model, plus (admin) remove. Silent — renders nothing — when the
 * product has no ``step_model`` media, so a catalogue with no CAD files looks
 * exactly as it did before this feature shipped. */
export function stepModelBadge(p, ctx) {
  const wrap = el("span", { cls: "vcat-step-cell" });
  const media = Array.isArray(p?.media) ? p.media : [];
  const models = media.filter((m) => m && m.kind === "step_model" && m.object_key);
  for (const m of models) {
    const fig = el("span", { cls: "vcat-step-fig", style: "position:relative;display:inline-block;margin:0 4px 4px 0" });
    const caption = _envelopeCaption(m);
    fig.appendChild(
      m.url
        ? el("a", {
            cls: "luxon-pill vcat-step-link",
            text: "⬇ STEP model",
            title: caption || "Part-file model attached; envelope not yet derived",
            attrs: { href: m.url, target: "_blank", rel: "noopener", "data-vcat": "" },
          })
        : el("span", { cls: "luxon-pill", text: "STEP model (uploading…)", attrs: { "data-vcat": "" } }),
    );
    if (caption) fig.appendChild(el("span", { cls: "vcat-step-envelope", text: ` ${caption}` }));
    if (ctx.canAdmin) {
      const del = el("button", {
        cls: "vcat-unlink-btn",
        text: "×",
        title: "Remove STEP model",
        attrs: { type: "button" },
      });
      del.addEventListener("click", () =>
        ctx.run(() => removeMedia(ctx.vendorId, p.sku, m.object_key), "STEP model removed."),
      );
      fig.appendChild(del);
    }
    wrap.appendChild(fig);
  }
  return wrap;
}

function _stepModelUpload(p, ctx) {
  const label = el("label", { cls: "vcat-media-add", title: "Upload a native CAD/STEP file for this SKU (§7.7)" });
  const input = el("input", { attrs: { type: "file", accept: ".step,.stp,.stpz" }, style: "display:none" });
  const btn = el("button", { cls: "vcat-linkbtn", text: "+ STEP", attrs: { type: "button" } });
  btn.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    const file = input.files && input.files[0];
    if (!file) return;
    ctx.run(
      () => uploadAndAttachMedia(ctx.vendorId, p.sku, file, { kind: "step_model" }),
      "STEP model uploaded — deriving envelope…",
    );
  });
  label.append(btn, input);
  return label;
}

/** The accreditation block under a vendor's detail: tier, validity, documents
 * (with expiry warnings), and — for admins — the upload + approval-gate controls. */
export function accreditationSection(detail, ctx) {
  const acc = (detail && detail.accreditation) || {};
  const wrap = el("div", { cls: "vcat-accreditation" });
  const head = el("div", { cls: "vcat-acc-head" }, [el("strong", { text: "Accreditation: " })]);
  head.appendChild(accreditationBadge(acc));
  if (acc.valid_until) head.appendChild(el("span", { cls: "luxon-pill", text: `valid until ${acc.valid_until}`, attrs: { "data-vcat": "" } }));
  wrap.appendChild(head);

  const docs = Array.isArray(acc.documents) ? acc.documents : [];
  if (docs.length) {
    const list = el("div", { cls: "vcat-acc-docs" });
    for (const d of docs) {
      const row = el("div", { cls: "vcat-acc-doc" });
      row.appendChild(
        d.url
          ? el("a", { cls: "vcat-acc-doclink", text: d.doc_type || "doc", attrs: { href: d.url, target: "_blank", rel: "noopener" } })
          : el("span", { text: d.doc_type || "doc" }),
      );
      if (d.expiry_at) {
        const es = String(d.expiry_status || "");
        const txt = es === "expired" ? `EXPIRED ${d.expiry_at}` : es === "expiring_soon" ? `expiring ${d.expiry_at}` : `exp ${d.expiry_at}`;
        row.appendChild(el("span", { cls: "luxon-pill", text: txt, attrs: { "data-vcat": "", "data-kind": es === "current" ? "ok" : es } }));
      }
      if (d.verified) row.appendChild(el("span", { cls: "luxon-pill", text: "verified", attrs: { "data-vcat": "", "data-kind": "ok" } }));
      list.appendChild(row);
    }
    wrap.appendChild(list);
  }
  if (ctx.canAdmin) {
    wrap.appendChild(_accreditationAdmin(acc, ctx));
  } else {
    // UAT July 27: "who will approve?" — operators/self-reg see Pending forever without this.
    wrap.appendChild(
      el("p", {
        cls: "vcat-acc-who",
        text: "Who approves: an MDCC admin opens Vendors → this vendor → Manage accreditation (admin) → Approve. Operators cannot clear Pending Review / Unaccredited.",
      }),
    );
  }
  return wrap;
}

const _DOC_TYPES = ["iso9001", "insurance", "business_permit", "trade_license", "safety_cert", "other"];
const _DECISIONS = [
  ["approve", "Approve", "approve"],
  ["provision", "Provisional", "waive"],
  ["suspend", "Suspend", "waive"],
  ["expire", "Expire", "waive"],
  ["reinstate", "Reinstate", "approve"],
];

function _accreditationAdmin(acc, ctx) {
  const form = el("details", { cls: "vcat-form" }, [el("summary", { text: "Manage accreditation (admin)" })]);
  const validIn = el("input", { cls: "vcat-input", attrs: { type: "date", title: "valid until" } });
  if (acc.valid_until) validIn.value = String(acc.valid_until).slice(0, 10);
  const notesIn = el("input", { cls: "vcat-input", attrs: { type: "text", placeholder: "Review notes (optional)" } });
  form.append(validIn, notesIn);

  const gate = el("div", { cls: "vcat-vendor-actions" });
  for (const [action, label, variant] of _DECISIONS) {
    const b = el("button", { cls: `step-dec-btn step-dec-btn-${variant}`, text: label, attrs: { type: "button" } });
    b.addEventListener("click", () =>
      ctx.run(
        () => decideAccreditation(ctx.vendorId, action, { validUntil: validIn.value.trim(), notes: notesIn.value.trim() }),
        `Accreditation: ${action}.`,
      ),
    );
    gate.appendChild(b);
  }
  const patchBtn = el("button", { cls: "step-dec-btn", text: "Save validity/notes", attrs: { type: "button" } });
  patchBtn.addEventListener("click", () =>
    ctx.run(
      () => patchAccreditation(ctx.vendorId, { validUntil: validIn.value.trim(), notes: notesIn.value.trim() }),
      "Accreditation updated.",
    ),
  );
  gate.appendChild(patchBtn);
  form.appendChild(gate);

  // Supporting-document upload.
  const docRow = el("div", { cls: "vcat-acc-docadd" });
  const typeSel = el("select", { cls: "vcat-input" });
  for (const t of _DOC_TYPES) typeSel.appendChild(el("option", { text: t, attrs: { value: t } }));
  const expIn = el("input", { cls: "vcat-input", attrs: { type: "date", title: "document expiry" } });
  const fileIn = el("input", { attrs: { type: "file", accept: ".pdf,image/*" }, style: "display:none" });
  const pickBtn = el("button", { cls: "vcat-linkbtn", text: "Upload document", attrs: { type: "button" } });
  pickBtn.addEventListener("click", () => fileIn.click());
  fileIn.addEventListener("change", () => {
    const file = fileIn.files && fileIn.files[0];
    if (!file) return;
    ctx.run(
      () => uploadAndAttachDoc(ctx.vendorId, file, { docType: typeSel.value, expiryAt: expIn.value.trim() }),
      "Document attached.",
    );
  });
  docRow.append(typeSel, expIn, pickBtn, fileIn);
  form.appendChild(docRow);
  return form;
}
