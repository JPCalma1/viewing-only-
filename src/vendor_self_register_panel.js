/**
 * Vendor self-registration panel (Wave 4B).
 *
 * Vendor-initiated onboarding: propose a profile via POST /v1/vendors/self-register.
 * The server persists ``pending_review``; accreditation stays admin-gated.
 * Gated by OPENCLAW_VENDOR_SELF_REGISTRATION (404 = honest disabled state).
 */

import { tr } from "./i18n.js";
import { currentAuthEpoch, subscribeAuthSession } from "./credential_session.js";
import { onSettingsChange } from "./gateway_settings.js";
import { _vendorMeProbeCached } from "./vendor_catalog_client.js";
import { heldVendorMeProbe, holdVendorMeProbe } from "./vendor_me_probe.js";
import { pathwayButton } from "./pathway_button.js";
import {
  VENDOR_KINDS,
  buildVendorRegistrationPayload,
  validateVendorRegistration,
} from "./vendor_registration.js";
import { paintFault } from "./ui/fault.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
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

let _gwFn;
async function _gw(path, init = {}) {
  const fn = _gwFn || (_gwFn = (await import("./gateway/client.js")).gatewayFetch);
  return fn(path, init, { panel: "vendor_self_register" });
}

/** Probe whether self-registration is enabled (GET /v1/vendors/me, flag-gated). */
export async function _probeSelfRegistrationEnabled(opts = {}) {
  // Phase 5: share the per-session 404 cache — an unbound account was
  // already probed once this session. Explicit re-checks (opts.force)
  // bypass it so an admin bind lands without a reload.
  const cached = opts.force ? null : _vendorMeProbeCached() || heldVendorMeProbe();
  if (cached === "disabled") return { enabled: false, reason: "disabled" };
  if (cached) return { enabled: true, reason: "no_binding" };
  const r = await _gw("/v1/vendors/me");
  if (r.status === 404) {
    const detail = await r.text().catch(() => "");
    const disabled = /self-registration disabled/i.test(detail);
    holdVendorMeProbe(disabled ? "disabled" : "no_binding");
    return disabled ? { enabled: false, reason: "disabled" } : { enabled: true, reason: "no_binding" };
  }
  if (r.ok) {
    holdVendorMeProbe(""); // bound now — the climb probe may ask again
    return { enabled: true, reason: "bound", profile: await r.json().catch(() => null) };
  }
  if (r.status === 401 || r.status === 403) {
    return { enabled: true, reason: "auth" };
  }
  return { enabled: true, reason: "unknown" };
}

function _apiPayloadFromForm(form) {
  const built = buildVendorRegistrationPayload(form);
  return {
    vendor_id: built.vendor_id,
    display_name: built.display_name,
    contact: built.contact,
    kind: built.kind,
    declared_processes: built.declared_processes,
    declared_materials: built.declared_materials,
  };
}

function renderDisabled(host) {
  host.innerHTML = "";
  const doc = host.ownerDocument || document;
  const node = paintFault({
    does: tr(
      "Vendor self-registration is turned off for this site. Ask an administrator to add your company, or open the Vendor Catalog once vendors are listed.",
    ),
    basis: "feature off",
    pathway: [
      pathwayButton(tr("Open Vendors →"), { id: "vendor_catalog" }, { document: doc }),
      pathwayButton(tr("Open Chat settings →"), { id: "chat" }, { document: doc }),
    ],
    document: doc,
  });
  if (node) host.appendChild(node);
}

function renderGatewayError(host, message) {
  host.innerHTML = "";
  const doc = host.ownerDocument || document;
  const node = paintFault({
    does: message,
    basis: "unread",
    pathway: /gateway not configured/i.test(message)
      ? pathwayButton(tr("Open Chat settings →"), { id: "chat" }, { document: doc })
      : undefined,
    document: doc,
  });
  if (node) host.appendChild(node);
}

const PENDING_REG_KEY = "luxon.vendorSelfReg.pending";

/** Persist pending submission so reload does not wipe the success screen. */
export function rememberPendingRegistration(body) {
  try {
    const vid = String(body?.vendor_id || "").trim();
    if (!vid || typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(
      PENDING_REG_KEY,
      JSON.stringify({
        vendor_id: vid,
        next_steps: Array.isArray(body?.next_steps) ? body.next_steps : [],
        at: Date.now(),
        epoch: currentAuthEpoch(),
      }),
    );
  } catch {
    /* sessionStorage may be blocked */
  }
}

/** @returns {{ vendor_id: string, next_steps: string[] } | null} */
export function loadPendingRegistration() {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(PENDING_REG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const vid = String(parsed?.vendor_id || "").trim();
    if (!vid) return null;
    if (Number(parsed.epoch || 0) !== currentAuthEpoch()) {
      sessionStorage.removeItem(PENDING_REG_KEY);
      return null;
    }
    return {
      vendor_id: vid,
      next_steps: Array.isArray(parsed.next_steps) ? parsed.next_steps : [],
    };
  } catch {
    return null;
  }
}

/** Honest admin-owned steps when the API omits next_steps (never promise vendor doc upload). */
const DEFAULT_SELF_REG_NEXT_STEPS = Object.freeze([
  "An MDCC admin binds your Entra account (Vendors → this vendor → Bind account).",
  "An MDCC admin uploads accreditation documents and Approve / Provisional.",
  "After accreditation, open Register vendor again: Vendor self-service there quotes an RFQ and uploads your catalog CSV (bound + accredited).",
]);

/** Phase 38 W7: a bound vendor gets the self-service door (quote + catalog), lazily. */
function renderBoundDoor(host, profile) {
  host.innerHTML = "";
  return import("./vendor_self_service_door.js")
    .then((m) => m.mountVendorSelfServiceDoor(host, { profile }))
    .catch(() => {
      const doc = host.ownerDocument || document;
      const note = el("div", { text: tr("This section did not load (the app was updated). Reload the page.") });
      const btn = el("button", { cls: "step-dec-btn", text: tr("Reload page"), attrs: { type: "button" } });
      btn.addEventListener("click", () => doc.defaultView?.location.reload());
      note.appendChild(btn);
      host.replaceChildren(note);
    });
}

function renderSuccess(host, body, onCheckAgain) {
  host.innerHTML = "";
  const card = el("div");
  card.setAttribute("class", "vendor-self-reg-receipt");
  card.appendChild(
    el("div", {
      text: tr(
        "Your vendor profile was submitted (pending_review). An MDCC admin must bind your account and accredit you — project Approver cannot clear this.",
      ),
      cls: "step-dec-summary",
    }),
  );
  const vid = String(body?.vendor_id || "").trim();
  if (vid) {
    card.appendChild(el("div", { text: `${tr("Vendor id")}: ${vid}` }));
  }
  const steps =
    Array.isArray(body?.next_steps) && body.next_steps.length
      ? body.next_steps
      : DEFAULT_SELF_REG_NEXT_STEPS;
  const list = el("ul");
  for (const step of steps) {
    list.appendChild(el("li", { text: String(step) }));
  }
  card.appendChild(list);
  // Still unbound: the blocker is an MDCC admin binding the account, so the door re-reads
  // the binding (the self-service door paints once bound) instead of reopening this panel.
  if (onCheckAgain) {
    const again = el("button", { cls: "step-dec-btn", text: tr("Check again →"), attrs: { type: "button" } });
    again.addEventListener("click", () => void onCheckAgain());
    card.appendChild(again);
    card.appendChild(
      el("p", {
        cls: "step-dec-summary",
        text: tr("Check again re-reads your account: once an MDCC admin binds it, your quote and catalog doors open here."),
      }),
    );
  }
  card.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
  card.appendChild(
    el("p", {
      cls: "step-dec-summary",
      text: tr(
        "Factories pathways are for plant onboarding — accreditation documents stay admin-only in Vendors.",
      ),
    }),
  );
  host.appendChild(card);
}

function buildRegistrationForm(onSubmit) {
  const form = el("form", { cls: "vreg-form" });
  const fields = [
    { id: "vendor_id", label: tr("Vendor id"), placeholder: "acme-steel", type: "text" },
    { id: "display_name", label: tr("Display name"), placeholder: tr("Acme Steel Co."), type: "text" },
    { id: "email", label: tr("Contact email"), placeholder: "ops@example.com", type: "email" },
    { id: "declared_processes", label: tr("Processes (comma-separated)"), placeholder: "welding, cnc", type: "text" },
    { id: "declared_materials", label: tr("Materials (comma-separated)"), placeholder: "steel, aluminum", type: "text" },
  ];

  const inputs = {};
  for (const f of fields) {
    const row = el("label", { cls: "vreg-field" });
    row.appendChild(el("span", { text: f.label }));
    const input = el("input", {
      attrs: { type: f.type, name: f.id, id: `vreg_${f.id}`, placeholder: f.placeholder },
    });
    row.appendChild(input);
    form.appendChild(row);
    inputs[f.id] = input;
  }

  const kindRow = el("label", { cls: "vreg-field" });
  kindRow.appendChild(el("span", { text: tr("Kind") }));
  const kindSelect = el("select", { attrs: { name: "kind", id: "vreg_kind" } });
  for (const k of VENDOR_KINDS) {
    kindSelect.appendChild(
      el("option", {
        attrs: { value: k },
        text: k === "fabricator" ? tr("Factory / fabricator") : tr("Supplier"),
      }),
    );
  }
  kindRow.appendChild(kindSelect);
  form.appendChild(kindRow);
  inputs.kind = kindSelect;

  const errBox = el("div", { cls: "vreg-errors", attrs: { "aria-live": "polite" } });
  form.appendChild(errBox);

  const submitBtn = el("button", {
    cls: "step-dec-btn step-dec-btn-confirm",
    text: tr("Submit for review"),
    attrs: { type: "submit" },
  });
  form.appendChild(submitBtn);

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    errBox.textContent = "";
    const values = {
      vendor_id: inputs.vendor_id.value,
      display_name: inputs.display_name.value,
      email: inputs.email.value,
      kind: inputs.kind.value,
      declared_processes: inputs.declared_processes.value,
      declared_materials: inputs.declared_materials.value,
    };
    const { valid, errors } = validateVendorRegistration(values);
    if (!valid) {
      errBox.textContent = Object.values(errors).join(" ");
      return;
    }
    submitBtn.disabled = true;
    try {
      await onSubmit(values);
    } finally {
      submitBtn.disabled = false;
    }
  });

  return form;
}

/**
 * Mount the vendor self-registration panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLButtonElement} [opts.toggleBtn]
 * @param {() => string} [opts.getActivePrefix]
 * @returns {{ open(): void, refresh(): Promise<void> }}
 */
export function mountVendorSelfRegisterPanel(opts) {
  const { panelEl, toggleBtn } = opts;
  if (!panelEl) return { open() {}, refresh: async () => {} };
  panelEl.innerHTML = "";

  const header = el("div", { cls: "step-dec-header" });
  header.style.cssText = "display:flex;align-items:center;gap:8px";
  header.appendChild(el("h4", { text: tr("Register as vendor") }));
  const closeBtn = el("button", {
    text: "×",
    cls: "step-dec-close",
    attrs: { type: "button", "aria-label": tr("Close") },
  });
  closeBtn.style.cssText =
    "margin-left:auto;background:transparent;border:0;color:#9aa0a6;font-size:1.2rem;cursor:pointer;line-height:1";
  closeBtn.addEventListener("click", () => panelEl.classList.remove("visible"));
  header.appendChild(closeBtn);
  panelEl.appendChild(header);

  panelEl.appendChild(
    el("div", {
      cls: "step-dec-subtitle",
      text: tr(
        "Propose your company profile for administrator review. Self-registration does not grant accreditation — an admin still gates catalogue ingest and factory onboarding.",
      ),
    }),
  );

  const status = el("div", { cls: "step-dec-status" });
  panelEl.appendChild(status);
  const body = el("div", { cls: "step-dec-body" });
  panelEl.appendChild(body);

  function _setStatus(text, kind = "info") {
    status.textContent = text || "";
    status.dataset.kind = kind;
  }

  async function _submitForm(values) {
    _setStatus(tr("Submitting…"));
    const payload = _apiPayloadFromForm(values);
    const r = await _gw("/v1/vendors/self-register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (r.status === 404) {
      renderDisabled(body);
      _setStatus("");
      return;
    }
    if (r.status === 409) {
      _setStatus(tr("That vendor id is already taken — pick another id."), "error");
      return;
    }
    if (!r.ok) {
      const detail = await r.text().catch(() => "");
      _setStatus(`${tr("Submission failed:")} ${detail.slice(0, 200) || r.status}`, "error");
      if (r.status === 401) {
        status.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
      } else if (r.status === 403) {
        status.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
      }
      return;
    }
    const res = await r.json();
    rememberPendingRegistration(res);
    renderSuccess(body, res, refresh);
    _setStatus(tr("Submitted — pending review."), "ok");
  }

  async function refresh() {
    _setStatus(tr("Loading…"));
    try {
      const probe = await _probeSelfRegistrationEnabled({ force: true });
      if (!probe.enabled && probe.reason === "disabled") {
        renderDisabled(body);
        _setStatus("");
        return;
      }
      if (probe.reason === "bound") {
        dropPendingRegistration();
        await renderBoundDoor(body, probe.profile);
        _setStatus("");
        return;
      }
      // Reload must not wipe "pending review" — self-register does not bind
      // /v1/vendors/me until an admin approves, so restore from session.
      const pending = loadPendingRegistration();
      if (pending) {
        renderSuccess(body, pending, refresh);
        _setStatus(tr("Submitted — pending review."), "ok");
        return;
      }
      body.innerHTML = "";
      body.appendChild(
        buildRegistrationForm(async (values) => {
          await _submitForm(values);
        }),
      );
      _setStatus("");
    } catch (e) {
      const msg = String(e?.message || e);
      renderGatewayError(
        body,
        /gateway not configured/i.test(msg)
          ? tr("Gateway not configured — open Chat settings to connect.")
          : `${tr("Failed to load:")} ${msg}`,
      );
      _setStatus("");
    }
  }

  let didLoad = false;
  toggleBtn?.addEventListener("click", async () => {
    panelEl.classList.toggle("visible");
    if (panelEl.classList.contains("visible")) {
      didLoad = true;
      await refresh();
    }
  });

  onSettingsChange(() => {
    if (didLoad && panelEl.classList.contains("visible")) {
      void refresh();
    }
  });

  return {
    open() {
      panelEl.classList.add("visible");
      didLoad = true;
      void refresh();
    },
    refresh,
  };
}

export function dropPendingRegistration() {
  try {
    sessionStorage.removeItem(PENDING_REG_KEY);
  } catch {
    /* privacy mode */
  }
  try {
    if (typeof document === "undefined") return;
    for (const el of document.querySelectorAll(".vendor-self-reg-receipt")) {
      el.remove();
    }
  } catch {
    /* painted receipt hide is best-effort */
  }
}

subscribeAuthSession((detail) => {
  if (detail?.type !== "logout") return;
  dropPendingRegistration();
});
