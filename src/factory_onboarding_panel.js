/**
 * Factories panel — dedicated FO-2 onboarding surface.
 *
 * Separates factories from suppliers in the catalog and provides a structured
 * onboarding journey: invite → profile submission → document checklist → review.
 * Builds on top of the existing accreditation gate and onboarding_stage derivation
 * (cad_pipeline/intelligence/factory_onboarding.py) — no new state machine.
 *
 * Four main surfaces:
 *   1. Factories list (filtered to kind=fabricator, shows onboarding stage)
 *   2. Invite flow (admin creates an invited factory record)
 *   3. Profile edit (factory submits core data)
 *   4. Doc checklist (factory uploads accreditation documents)
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { fetchWithDeadline } from "./fetch_deadline.js";

// Re-use factory_match_ui helpers for formatting
import { stageLabel, kindLabel } from "./factory_match_ui.js";
import { appendStakeholderCircuitFace } from "./stakeholder_circuit_face.js";
import {
  appendFactoryListLead,
  createVendorListPages,
  listFactoryPage,
} from "./vendor_catalog_pages.js";

// ---------------------------------------------------------------------------
// Pure helpers (DOM-free, unit-testable)
// ---------------------------------------------------------------------------

/**
 * Ordered doc types for the factory checklist.
 * Ids must match backend ``DOC_TYPES`` in vendor_accreditation.py — unknowns
 * coerce to ``other`` and the checklist stays falsely "missing".
 */
const DOC_TYPES = [
  { id: "iso9001", label: "ISO 9001 certificate", required: true },
  { id: "business_permit", label: "Factory license", required: true },
  { id: "safety_cert", label: "Capacity or safety proof", required: true },
  { id: "insurance", label: "Insurance certificates", required: false },
  { id: "trade_license", label: "Trade license", required: false },
  { id: "other", label: "Other supporting documents", required: false },
];

/** Check which doc types are uploaded. */
export function docChecklistStatus(accreditation) {
  const docs = accreditation?.documents || [];
  const byType = new Map();
  for (const d of docs) {
    const t = String(d.doc_type || "").trim();
    if (t) byType.set(t, true);
  }
  const missing = DOC_TYPES.filter((dt) => dt.required && !byType.has(dt.id));
  const uploaded = DOC_TYPES.filter((dt) => byType.has(dt.id)).map((dt) => dt.id);
  const allRequired = missing.length === 0;
  return { uploaded, missing: missing.map((dt) => dt.id), allRequired, totalRequired: DOC_TYPES.filter((dt) => dt.required).length };
}

/**
 * Honesty pathway for accreditation: Approve lives in Vendors, not Factories.
 * Pure helper so unit tests cover non-admin / admin copy without mounting DOM.
 */
export function accreditationHonestyPathway({ canUpload } = {}) {
  return {
    who: "Who uploads and approves accreditation: MDCC admin in Vendors → Manage accreditation.",
    buttonLabel: canUpload ? "Approve in Vendors →" : "Open Vendors →",
    panelId: "vendor_catalog",
  };
}

/** Build an invite payload (minimal factory record). */
export function buildInvitePayload(values) {
  return {
    vendor_id: String(values.vendor_id || "").trim(),
    kind: "fabricator",
    display_name: String(values.display_name || "").trim(),
    contact: {
      email: String(values.email || "").trim(),
      phone: String(values.phone || "").trim(),
      name: String(values.contact_name || "").trim(),
    },
      service_regions: (() => {
        const sr = values.service_regions;
        if (Array.isArray(sr)) return sr;
        if (typeof sr === "string" && sr.trim()) {
          return sr.split(",").map((s) => s.trim()).filter(Boolean);
        }
        return [];
      })(),
    declared_envelope: {},
  };
}

// ---------------------------------------------------------------------------
// DOM helpers (re-used across the panel)
// ---------------------------------------------------------------------------

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.html) node.innerHTML = opts.html;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

// ---------------------------------------------------------------------------
// API layer (defensive, read-through)
// ---------------------------------------------------------------------------

let _gwFn;
async function _gw(path, init = {}) {
  const fn = _gwFn || (_gwFn = (await import("./gateway/client.js")).gatewayFetch);
  return fn(path, init, { panel: "factory_onboarding" });
}

async function _getFactory(vendorId) {
  const r = await _gw(`/v1/vendors/${encodeURIComponent(vendorId)}`);
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

async function _inviteFactory(payload) {
  const r = await _gw("/v1/vendors", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

async function _updateFactory(vendorId, payload) {
  const r = await _gw(`/v1/vendors/${encodeURIComponent(vendorId)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

async function _requestUploadUrl(vendorId, docType) {
  const r = await _gw(`/v1/vendors/${encodeURIComponent(vendorId)}/accreditation/documents/sign`, {
    method: "POST",
    body: JSON.stringify({
      files: [
        {
          rel_path: `${docType}.${Date.now()}.pdf`,
          size: 10485760,
          content_type: "application/pdf",
        },
      ],
    }),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  const body = await r.json();
  const upload = body.uploads?.[0];
  if (!upload?.upload_url || !upload?.object_key) {
    throw new Error("Invalid presign response");
  }
  return { upload_url: upload.upload_url, file_key: upload.object_key };
}

async function _confirmDocumentUpload(vendorId, docType, fileKey) {
  const r = await _gw(`/v1/vendors/${encodeURIComponent(vendorId)}/accreditation/documents`, {
    method: "POST",
    body: JSON.stringify({
      object_key: fileKey,
      doc_type: docType,
      verified: false,
    }),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

/** Render the factories list (filtered to kind=fabricator). */
function renderFactoriesList(host, factories, opts) {
  host.innerHTML = "";
  const purpose = el("div", {
    cls: "fact-purpose",
    text: tr(
      "Factories are the companies that make parts. Add them here, then use them in Manufacturing and purchase orders.",
    ),
  });
  purpose.setAttribute(
    "style",
    "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:0 0 10px;line-height:1.45",
  );
  host.appendChild(purpose);

  if (opts.authRequired) {
    const empty = el("div", {
      cls: "fact-empty",
      text: tr(
        "Sign in to load factories. Use Microsoft sign-in in the header, then reopen Factories.",
      ),
    });
    empty.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
    empty.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
    const retry = el("button", {
      cls: "fact-invite-btn",
      text: tr("Retry"),
      attrs: { type: "button" },
    });
    retry.addEventListener("click", () => opts.onRetry?.());
    empty.appendChild(retry);
    host.appendChild(empty);
    return;
  }
  if (opts.disabled) {
    const empty = el("div", {
      cls: "fact-empty",
      text: tr("Factories is disabled on this gateway (vendor catalog flag off)."),
    });
    empty.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
    host.appendChild(empty);
    return;
  }
  if (!factories.length) {
    const empty = el("div", {
      cls: "fact-empty",
      text: tr(
        "No factories added yet. An admin can invite a fabricator, or a vendor can register.",
      ),
    });
    host.appendChild(empty);
    if (opts.canAdmin) {
      const inviteBtn = el("button", {
        cls: "fact-invite-btn",
        text: tr("Invite factory"),
        attrs: { type: "button" },
      });
      inviteBtn.addEventListener("click", () => opts.showInvite());
      host.appendChild(inviteBtn);
    } else {
      empty.appendChild(
        pathwayButton(tr("Register as vendor →"), { id: "vendor_self_register" }),
      );
      empty.appendChild(pathwayButton(tr("Open Vendors →"), { id: "vendor_catalog" }));
    }
    empty.appendChild(pathwayButton(tr("Request reprocess / Open in Versions →"), { id: "versions" }));
    empty.appendChild(pathwayButton(tr("Open STEP library →"), { id: "components" }));
    return;
  }

  const table = el("table", { cls: "fact-table" });
  const thead = el("thead");
  const thr = el("tr");
  for (const label of [tr("ID"), tr("Name"), tr("Contact"), tr("Stage"), tr("Region"), tr("")]) {
    thr.appendChild(el("th", { text: label }));
  }
  thead.appendChild(thr);
  table.appendChild(thead);

  const tbody = el("tbody");
  for (const f of factories) {
    // Never name this `tr` — that shadows the i18n helper and minifies to
    // "u is not a function" when rendering View (prod Factories crash).
    const row = el("tr", { attrs: { "data-vendor-id": f.vendor_id } });
    row.appendChild(el("td", {}, [el("code", { text: f.vendor_id })]));
    row.appendChild(el("td", { text: f.display_name || "" }));

    const email = f.contact?.email || "";
    const phone = f.contact?.phone || "";
    row.appendChild(el("td", {}, [el("div", { text: email }), el("div", { cls: "fact-meta", text: phone })]));

    const stage = stageLabel(f.onboarding_stage);
    const stageChip = el("span", { cls: `fact-stage-chip fact-stage-${f.onboarding_stage}`, text: stage });
    row.appendChild(el("td", {}, [stageChip]));

    const regions = Array.isArray(f.service_regions) ? f.service_regions.join(", ") : "";
    row.appendChild(el("td", { text: regions || "—" }));

    const actions = el("td", { cls: "fact-actions" });
    const viewBtn = el("button", {
      cls: "fact-view-btn",
      text: tr("View"),
      attrs: { type: "button" },
    });
    viewBtn.addEventListener("click", () => opts.showDetail(f.vendor_id));
    actions.appendChild(viewBtn);
    row.appendChild(actions);

    tbody.appendChild(row);
  }
  table.appendChild(tbody);
  host.appendChild(table);
  appendFactoryListLead(host, {
    count: factories.length,
    hasMore: Boolean(opts.hasMore),
    onMore: opts.onMore,
  });
}

/** Render the invite form (admin-only). */
function renderInviteForm(host, opts) {
  host.innerHTML = "";

  const card = el("div", { cls: "fact-card" });
  card.appendChild(el("h4", { text: tr("Invite a factory") }));
  card.appendChild(
    el("p", {
      cls: "fact-subtitle",
      text: tr("Create an invited factory record. They will receive credentials to complete their profile."),
    }),
  );

  const form = el("form", { cls: "fact-form" });

  const fields = [
    { id: "vendor_id", label: tr("Factory ID"), type: "text", required: true, placeholder: "e.g. factory_mdc01" },
    { id: "display_name", label: tr("Factory name"), type: "text", required: true },
    { id: "contact_name", label: tr("Contact name"), type: "text" },
    { id: "email", label: tr("Email"), type: "email", required: true },
    { id: "phone", label: tr("Phone"), type: "tel" },
  ];

  for (const f of fields) {
    const row = el("div", { cls: "fact-form-row" });
    const label = el("label", { attrs: { for: f.id } });
    label.textContent = f.label;
    if (f.required) label.appendChild(el("span", { cls: "fact-required", text: " *" }));
    row.appendChild(label);
    const input = el("input", {
      attrs: { id: f.id, name: f.id, type: f.type },
    });
    if (f.required) input.required = true;
    if (f.placeholder) input.placeholder = f.placeholder;
    row.appendChild(input);
    form.appendChild(row);
  }

  const regionsRow = el("div", { cls: "fact-form-row" });
  regionsRow.appendChild(el("label", { attrs: { for: "service_regions" }, text: tr("Service regions") }));
  const regionsInput = el("input", {
    attrs: { id: "service_regions", name: "service_regions", type: "text", placeholder: "e.g. Manila, Cebu, Davao" },
  });
  regionsRow.appendChild(regionsInput);
  form.appendChild(regionsRow);

  const actions = el("div", { cls: "fact-form-actions" });
  const cancelBtn = el("button", {
    cls: "fact-cancel-btn",
    text: tr("Cancel"),
    attrs: { type: "button" },
  });
  cancelBtn.addEventListener("click", () => opts.cancel());
  actions.appendChild(cancelBtn);

  const submitBtn = el("button", {
    cls: "fact-submit-btn",
    text: tr("Invite"),
    attrs: { type: "submit" },
  });
  actions.appendChild(submitBtn);

  form.appendChild(actions);
  card.appendChild(form);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const values = {
      vendor_id: fd.get("vendor_id"),
      display_name: fd.get("display_name"),
      contact_name: fd.get("contact_name"),
      email: fd.get("email"),
      phone: fd.get("phone"),
      service_regions: fd
        .get("service_regions")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    try {
      const payload = buildInvitePayload(values);
      await _inviteFactory(payload);
      opts.onSuccess();
    } catch (err) {
      opts.onError(err?.message || err);
    }
  });

  host.appendChild(card);
}

/** Render factory detail + doc checklist. */
function renderFactoryDetail(host, factory, opts) {
  host.innerHTML = "";

  const card = el("div", { cls: "fact-card" });

  const header = el("div", { cls: "fact-detail-header" });
  header.appendChild(el("h4", { text: factory.display_name || factory.vendor_id }));
  header.appendChild(el("code", { cls: "fact-meta", text: factory.vendor_id }));

  const backBtn = el("button", {
    cls: "fact-back-btn",
    text: tr("← Back to list"),
    attrs: { type: "button" },
  });
  backBtn.addEventListener("click", () => opts.back());
  header.appendChild(backBtn);

  card.appendChild(header);

  // Stage badge + region + contact
  const meta = el("div", { cls: "fact-detail-meta" });
  const stage = stageLabel(factory.onboarding_stage);
  meta.appendChild(el("span", { cls: "fact-stage-chip", text: stage }));
  const regions = Array.isArray(factory.service_regions)
    ? factory.service_regions.join(", ")
    : "";
  meta.appendChild(el("span", { cls: "fact-meta", text: ` · ${regions || "—"}` }));
  if (factory.contact?.email) {
    meta.appendChild(el("span", { cls: "fact-meta", text: ` · ${factory.contact.email}` }));
  }
  card.appendChild(meta);

  // Document checklist
  const docSection = el("div", { cls: "fact-doc-section" });
  docSection.appendChild(el("h5", { text: tr("Accreditation documents") }));

  const status = docChecklistStatus(factory.accreditation);
  const statusText = status.allRequired
    ? tr("All required documents uploaded")
    : tr(`${status.missing.length} of ${status.totalRequired} required documents missing`);
  const statusChip = el("span", {
    cls: status.allRequired ? "fact-doc-ok" : "fact-doc-missing",
    text: statusText,
  });
  docSection.appendChild(statusChip);

  const docList = el("div", { cls: "fact-doc-list" });
  for (const dt of DOC_TYPES) {
    const uploaded = status.uploaded.includes(dt.id);
    const item = el("div", { cls: "fact-doc-item" });
    const label = el("div", { cls: "fact-doc-label" });
    label.appendChild(el("span", { text: dt.label }));
    if (dt.required) label.appendChild(el("span", { cls: "fact-required", text: " *" }));
    item.appendChild(label);

    if (uploaded) {
      item.appendChild(el("span", { cls: "fact-doc-status", text: tr("Uploaded") }));
    } else if (opts.canUpload) {
      const uploadBtn = el("button", {
        cls: "fact-upload-btn",
        text: tr("Upload"),
        attrs: { type: "button" },
      });
      uploadBtn.addEventListener("click", () => opts.uploadDoc(dt.id, dt.label));
      item.appendChild(uploadBtn);
    } else {
      item.appendChild(el("span", { cls: "fact-doc-status", text: tr("Pending") }));
    }
    docList.appendChild(item);
  }
  docSection.appendChild(docList);

  // Approve lives in Vendors — never a second decide form here.
  const path = accreditationHonestyPathway({ canUpload: opts.canUpload });
  const pathway = el("div", { cls: "fact-acc-pathway" });
  pathway.appendChild(el("p", { cls: "fact-meta", text: tr(path.who) }));
  pathway.appendChild(
    pathwayButton(tr(path.buttonLabel), { id: path.panelId }, { primary: !opts.canUpload }),
  );
  docSection.appendChild(pathway);
  card.appendChild(docSection);

  host.appendChild(card);
}

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

export function mountFactoryOnboardingPanel(opts) {
  const { panelEl, hasRole } = opts;
  if (!panelEl) return { open: () => {}, refresh: async () => {} };

  let currentView = "list"; // list | invite | detail
  let selectedVendorId = null;

  const canAdmin = () => (typeof hasRole === "function" ? Boolean(hasRole("admin")) : false);

  async function refresh() {
    switch (currentView) {
      case "list":
        await loadList();
        break;
      case "detail":
        if (selectedVendorId) await loadDetail(selectedVendorId);
        break;
    }
  }

  async function loadList() {
    currentView = "list";
    const body = panelEl.querySelector(".fact-body");
    if (!body) return;

    try {
      body.innerHTML = el("div", { cls: "fact-loading", text: tr("Loading factories…") }).outerHTML;
      const pages = createVendorListPages(listFactoryPage);
      const listOpts = {
        canAdmin: canAdmin(),
        onRetry: () => loadList(),
        showInvite: () => {
          currentView = "invite";
          renderInviteForm(body, {
            cancel: () => loadList(),
            onSuccess: async () => {
              await loadList();
            },
            onError: (msg) => {
                const errEl = el("div", { cls: "fact-error", text: tr("Invite failed:") + msg });
              body.prepend(errEl);
            },
          });
        },
        showDetail: (id) => {
          selectedVendorId = id;
          loadDetail(id);
        },
      };
      const paint = async (page) => {
        renderFactoriesList(body, page.vendors, {
          ...listOpts,
          disabled: Boolean(page.disabled),
          authRequired: Boolean(page.authRequired),
          hasMore: Boolean(page.has_more),
          onMore: async () => paint(await pages.more()),
        });
      };
      await paint(await pages.reset());
    } catch (e) {
      body.innerHTML = "";
      const err = el("div", {
        cls: "fact-error",
        text: `${tr("Failed to load factories:")} ${e?.message || e}`,
      });
      err.appendChild(
        el("div", {
          cls: "fact-meta",
          text: tr(
            "Fix: sign in (header) → Check connection → Retry. If still failing, vendor catalog may be off on the gateway.",
          ),
        }),
      );
      err.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
      const retry = el("button", {
        cls: "fact-invite-btn",
        text: tr("Retry"),
        attrs: { type: "button" },
      });
      retry.addEventListener("click", () => loadList());
      err.appendChild(retry);
      body.appendChild(err);
    }
  }

  async function loadDetail(vendorId) {
    currentView = "detail";
    selectedVendorId = vendorId;
    const body = panelEl.querySelector(".fact-body");
    if (!body) return;

    try {
      body.innerHTML = el("div", { cls: "fact-loading", text: tr("Loading factory…") }).outerHTML;
      const factory = await _getFactory(vendorId);
      renderFactoryDetail(body, factory, {
        back: () => loadList(),
        canUpload: canAdmin(),
        uploadDoc: async (docType, docLabel) => {
          try {
            const { upload_url, file_key } = await _requestUploadUrl(vendorId, docType);
            const input = document.createElement("input");
            input.type = "file";
            input.accept = ".pdf,.jpg,.jpeg,.png";
            input.onchange = async (ev) => {
              const file = ev.target.files[0];
              if (!file) return;
              try {
                const uploadR = await fetchWithDeadline(upload_url, {
                  method: "PUT",
                  body: file,
                });
                if (!uploadR.ok) throw new Error(`Upload failed: ${uploadR.status}`);
                await _confirmDocumentUpload(vendorId, docType, file_key);
                await loadDetail(vendorId);
              } catch (err) {
                alert(`${tr("Upload failed:")} ${err?.message || err}`);
              }
            };
            input.click();
          } catch (err) {
            alert(`${tr("Failed to start upload:")} ${err?.message || err}`);
          }
        },
      });
    } catch (e) {
      body.innerHTML = el("div", { cls: "fact-error", text: `${tr("Failed to load factory:")} ${e?.message || e}` }).outerHTML;
    }
  }

  // Initial mount
  panelEl.innerHTML = "";
  const header = el("div", { cls: "fact-header" });
  header.appendChild(el("h4", { text: tr("Factories") }));
  panelEl.appendChild(header);
  // The fabricator model — Return · Withdraw, never Decision Space.
  appendStakeholderCircuitFace(panelEl, { kind: "factory" });

  const body = el("div", { cls: "fact-body" });
  panelEl.appendChild(body);

  if (opts.toggleBtn) {
    opts.toggleBtn.addEventListener("click", () => {
      panelEl.classList.toggle("visible");
      if (panelEl.classList.contains("visible")) {
        void refresh();
      }
    });
  }

  return {
    open() {
      panelEl.classList.add("visible");
      void refresh();
    },
    refresh,
  };
}

// mountFactoryOnboardingPanel and docChecklistStatus are exported inline above.
export { DOC_TYPES };