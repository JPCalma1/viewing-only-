/**
 * AEP landing methodology / quality disclaimer — off the entry graph.
 *
 * import() from the public disclaimer so employee first paint does not
 * pay for this paragraph. Humans still approve. Type is a spec note
 * under the AEP lead — not a second motto, not a second .pl-lead.
 */

const ROOT_ID = "luxon-public-landing";
const STYLE_ID = "luxon-public-landing-quality-method";

export const QUALITY_METHOD_COPY = Object.freeze({
  title: "Quality is an intelligent effort",
  lead:
    "Methodology intelligence develops the specifications behind quality: what a component must do, how it connects, how it can be produced, and what evidence meets its acceptance criteria. Our ambition is to make that method computable and continuously improvable. AI helps develop descriptions and expose uncertainties; calculations, source evidence, and human review must establish what can be trusted. Verified project outcomes should become reusable engineering knowledge.",
});

/**
 * @param {Document} doc
 */
export function ensureQualityMethodStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    #${ROOT_ID} .pl-section p[data-role="public-quality-method"] {
      font-family: var(--mdcc-serif);
      font-size: max(16px, 1.05rem);
      font-weight: 600;
      font-style: normal;
      letter-spacing: -0.012em;
      line-height: 1.35;
      color: var(--mdcc-navy);
      margin: 1.15rem 0 0.4rem;
      padding: 0.95rem 0 0;
      border-top: 1px solid rgba(184, 149, 44, 0.38);
      max-width: 36rem;
    }
    #${ROOT_ID} .pl-section p[data-role="public-quality-method-lead"] {
      font-family: var(--mdcc-sans);
      font-size: max(16px, 1rem);
      font-weight: 400;
      line-height: 1.65;
      letter-spacing: 0.006em;
      color: var(--mdcc-muted);
      margin: 0 0 1.25rem;
      max-width: 36rem;
    }
    @media (max-width: 719px) {
      #${ROOT_ID} .pl-section p[data-role="public-quality-method"] { font-size: max(16px, 1rem); }
      #${ROOT_ID} .pl-section p[data-role="public-quality-method-lead"] { font-size: max(16px, 1rem); line-height: 1.6; }
    }
  `;
  doc.head.appendChild(style);
}

/**
 * Stamp the methodology paragraph after the AEP arrive lead.
 * @param {HTMLElement|null} wrap
 * @param {typeof QUALITY_METHOD_COPY} [copy]
 */
export function insertQualityMethod(wrap, copy = QUALITY_METHOD_COPY) {
  if (!wrap || wrap.querySelector('[data-role="public-quality-method"]')) return wrap;
  const doc = wrap.ownerDocument;
  if (!doc) return wrap;
  ensureQualityMethodStyles(doc);
  const methodH = doc.createElement("p");
  methodH.dataset.role = "public-quality-method";
  methodH.textContent = copy.title;
  const method = doc.createElement("p");
  method.dataset.role = "public-quality-method-lead";
  method.textContent = copy.lead;
  const purpose = wrap.querySelector("h2")?.nextElementSibling;
  const after = purpose?.classList.contains("pl-lead") ? purpose : wrap.querySelector(".pl-lead");
  if (after && after.parentNode === wrap) {
    after.after(methodH);
    methodH.after(method);
  } else {
    wrap.insertBefore(methodH, wrap.firstChild);
    methodH.after(method);
  }
  return wrap;
}
