/**
 * One Team sign-in highlight + polite Arrive result.
 * Shared by public-door sections. Never a second .pl-cta-primary.
 */

/**
 * @param {Document} doc
 * @param {{ signInCta: string, seeResult: string }} copy
 * @param {string} role
 * @returns {[HTMLButtonElement, HTMLParagraphElement]}
 */
export function appendArriveSignIn(doc, copy, role) {
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.dataset.luxonHighlight = "1";
  btn.dataset.role = role;
  btn.textContent = copy.signInCta;
  const result = doc.createElement("p");
  result.dataset.role = `${role}-result`;
  result.setAttribute("aria-live", "polite");
  result.hidden = true;
  btn.addEventListener("click", () => {
    result.hidden = false;
    result.textContent = copy.seeResult;
    const target = doc.querySelector('[data-role="public-sign-in"]');
    target?.focus?.({ preventScroll: true });
    target?.scrollIntoView?.({ block: "center" });
  });
  return [btn, result];
}
