/**
 * Process droplet capabilities — said before Process, never after a silent miss.
 *
 * Production 2026-09-08: GET the publish host/healthz
 * `capabilities.llm_key_present` is false while GET /readyz `llm.configured`
 * is true (the gateway chat key). RCD¹ is cue-only until a founder puts a key
 * on the droplet. Recite it on Versions and Bring-in so the miss is an
 * honest block, not a silent vacuum.
 */

export const PUBLISH_LLM_CUE_ONLY_LINE =
  "No LLM key on the publish droplet — RCD¹ runs cue-only (keyword hits, no model values). The gateway LLM key does not reach Process. Founder: put OPENCLAW_LLM_API_KEY on the droplet.";

export const PUBLISH_NO_PDF_LINE =
  "Process cannot read PDF pages — the publish venv is missing PyMuPDF. IT: pip install in the publish venv, then Re-Process.";

/**
 * @param {{ llmKeyPresent?: boolean|null, readsPdf?: boolean|null }|null|undefined} caps
 * @returns {"unknown"|"cue_only"|"no_pdf"|"ok"}
 */
export function publishCapabilityKind(caps) {
  if (!caps || caps.llmKeyPresent == null) return "unknown";
  if (caps.llmKeyPresent === false) return "cue_only";
  if (caps.readsPdf === false) return "no_pdf";
  return "ok";
}

/**
 * @param {{ llmKeyPresent?: boolean|null, readsPdf?: boolean|null }|null|undefined} caps
 * @returns {string}
 */
export function publishCapabilityText(caps) {
  const kind = publishCapabilityKind(caps);
  if (kind === "cue_only") return PUBLISH_LLM_CUE_ONLY_LINE;
  if (kind === "no_pdf") return PUBLISH_NO_PDF_LINE;
  return "";
}

/**
 * Paint or clear the honesty line on `host`. Unknown / ok stay quiet.
 * @param {HTMLElement|null|undefined} host
 * @param {{ llmKeyPresent?: boolean|null, readsPdf?: boolean|null }|null|undefined} caps
 * @param {{ document?: Document, tr?: (s: string) => string }} [opts]
 * @returns {HTMLElement|null}
 */
export function paintPublishCapabilityLine(host, caps, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  if (!doc?.createElement) return null;
  const t = typeof opts.tr === "function" ? opts.tr : (s) => s;
  const kind = publishCapabilityKind(caps);
  const prev = host.querySelector?.("[data-publish-capability]");
  if (kind === "unknown" || kind === "ok") {
    if (prev) prev.remove();
    return null;
  }
  const el = prev || doc.createElement("p");
  el.dataset.publishCapability = kind;
  el.style.cssText =
    "margin:4px 0 0;font-size:var(--lux-fs-xs, 0.8rem);color:#f5c97c;font-weight:600;line-height:1.35";
  el.textContent = t(publishCapabilityText(caps));
  if (!prev) host.appendChild(el);
  return el;
}

export default {
  PUBLISH_LLM_CUE_ONLY_LINE,
  PUBLISH_NO_PDF_LINE,
  publishCapabilityKind,
  publishCapabilityText,
  paintPublishCapabilityLine,
};
