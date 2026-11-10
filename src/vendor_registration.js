/**
 * Vendor self-registration — pure validation + payload logic (Phase 3).
 *
 * The substance of vendor self-service onboarding: the rules that decide whether
 * a vendor-submitted profile is well-formed, and the shaping of that form into
 * the gateway's vendor-create contract (`CreateVendorRequest` in
 * `app/openclaw/vendor_catalog.py`). Kept DOM-free and import-free so it is
 * unit-tested without jsdom and can back any UI (panel, modal, wizard).
 *
 * Self-registration is vendor-initiated and lands in a `pending_review` state:
 * the server remains the authority and an admin still gates accreditation
 * (VENDOR_CATALOG_INGEST.md). This module never talks to the network.
 */

/** The two vendor archetypes (mirrors VendorProfile.kind on the backend). */
export const VENDOR_KINDS = Object.freeze(["supplier", "fabricator"]);

/** Lifecycle of a self-registration request (UI-side; server is authority). */
export const REGISTRATION_STATUS = Object.freeze({
  PENDING: "pending_review",
  APPROVED: "approved",
  REJECTED: "rejected",
});

/**
 * Vendor id slug: starts alphanumeric, then alphanumeric/`-`/`_`, 2–128 chars.
 * Mirrors the shape the gateway's `validate_vendor_id` accepts.
 */
export const VENDOR_ID_RE = /^[a-z0-9][a-z0-9_-]{1,127}$/;

/** Pragmatic email shape (one @, dotted domain, no whitespace). */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Trim + lowercase a raw string. @param {unknown} s @returns {string} */
function str(s) {
  return String(s == null ? "" : s).trim();
}

/**
 * Normalize a candidate vendor id to the accepted slug shape: lowercase,
 * spaces and runs of invalid characters collapsed to a single `-`, leading and
 * trailing separators stripped.
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeVendorId(raw) {
  return str(raw)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "");
}

/**
 * Suggest a vendor id slug from a display name (best-effort convenience).
 * @param {unknown} displayName
 * @returns {string}
 */
export function slugifyVendorId(displayName) {
  return normalizeVendorId(displayName);
}

/**
 * Split a comma/newline list (or pass through an array) into trimmed,
 * de-duplicated, non-empty tokens.
 * @param {unknown} value
 * @returns {string[]}
 */
export function toList(value) {
  const parts = Array.isArray(value)
    ? value
    : String(value == null ? "" : value).split(/[,\n]/);
  const seen = new Set();
  const out = [];
  for (const p of parts) {
    const t = String(p).trim();
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

/**
 * Parse an envelope object/record into finite positive numbers only.
 * Non-numeric or non-positive dimensions are dropped (treated as unconstrained).
 * @param {Record<string, unknown>} envelope
 * @returns {Record<string, number>}
 */
export function normalizeEnvelope(envelope) {
  const out = {};
  if (!envelope || typeof envelope !== "object") return out;
  for (const [k, v] of Object.entries(envelope)) {
    const n = parseFloat(String(v));
    if (Number.isFinite(n) && n > 0) out[k] = n;
  }
  return out;
}

/**
 * Validate a vendor self-registration form.
 *
 * @param {{
 *   vendor_id?: string,
 *   display_name?: string,
 *   email?: string,
 *   contact?: { email?: string },
 *   kind?: string,
 *   declared_processes?: string[]|string,
 *   declared_materials?: string[]|string,
 *   declared_envelope?: Record<string, unknown>,
 * }} form
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateVendorRegistration(form = {}) {
  const errors = {};

  const vendorId = normalizeVendorId(form.vendor_id);
  if (!vendorId) {
    errors.vendor_id = "A vendor id is required.";
  } else if (!VENDOR_ID_RE.test(vendorId)) {
    errors.vendor_id = "Vendor id must be 2–128 characters: lowercase letters, numbers, - or _.";
  }

  if (!str(form.display_name)) {
    errors.display_name = "A company / display name is required.";
  }

  const email = str(form.email || form.contact?.email).toLowerCase();
  if (!email) {
    errors.email = "A contact email is required.";
  } else if (!EMAIL_RE.test(email)) {
    errors.email = "Enter a valid contact email.";
  }

  const kind = str(form.kind) || "supplier";
  if (!VENDOR_KINDS.includes(kind)) {
    errors.kind = `Kind must be one of: ${VENDOR_KINDS.join(", ")}.`;
  }

  // A fabricator must declare at least one process so it can be matched to work.
  if (kind === "fabricator" && toList(form.declared_processes).length === 0) {
    errors.declared_processes = "A factory must declare at least one fabrication process.";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Shape a validated form into the gateway vendor-create contract, plus the
 * self-registration markers (`self_registered`, `status`, `submitted_at`).
 *
 * Callers should run {@link validateVendorRegistration} first; this function
 * normalizes defensively but does not enforce required fields.
 *
 * @param {object} form
 * @param {{ now?: () => Date }} [opts] - injectable clock for tests
 * @returns {object}
 */
export function buildVendorRegistrationPayload(form = {}, opts = {}) {
  const now = typeof opts.now === "function" ? opts.now : () => new Date();
  const kind = str(form.kind) || "supplier";
  const email = str(form.email || form.contact?.email).toLowerCase();

  const contact = { ...(form.contact && typeof form.contact === "object" ? form.contact : {}) };
  if (email) contact.email = email;

  const leadTimeRaw = parseInt(String(form.lead_time_days_default), 10);
  const leadTime = Number.isFinite(leadTimeRaw) && leadTimeRaw > 0 ? leadTimeRaw : null;

  return {
    vendor_id: normalizeVendorId(form.vendor_id),
    display_name: str(form.display_name),
    contact,
    declared_processes: toList(form.declared_processes),
    declared_materials: toList(form.declared_materials),
    declared_envelope: normalizeEnvelope(form.declared_envelope),
    kind,
    service_regions: toList(form.service_regions),
    capacity_tag: str(form.capacity_tag),
    lead_time_days_default: leadTime,
    certifications: toList(form.certifications),
    self_registered: true,
    status: REGISTRATION_STATUS.PENDING,
    submitted_at: now().toISOString(),
  };
}

/**
 * One-line human summary of a registration payload (for confirmation UI / logs).
 * @param {object} payload - output of {@link buildVendorRegistrationPayload}
 * @returns {string}
 */
export function summarizeRegistration(payload = {}) {
  const kindLabel = payload.kind === "fabricator" ? "Factory" : "Supplier";
  const caps = payload.declared_processes?.length
    ? ` · ${payload.declared_processes.length} process(es)`
    : "";
  return `${payload.display_name || payload.vendor_id} (${kindLabel})${caps} — ${payload.status}`;
}
