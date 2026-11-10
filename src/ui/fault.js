/**
 * One fault chrome — TARGET_STATE P6 T2 (does / next / basis + pathway).
 * Token-safe body: never writes the E1 vacant/fault/ask census tokens.
 * Callers own copy; this module never invents a label.
 */

/**
 * @param {object} [opts]
 * @param {string} [opts.does]
 * @param {string} [opts.next]
 * @param {string} [opts.basis]
 * @param {HTMLElement|HTMLElement[]} [opts.pathway]
 * @param {Document} [opts.document]
 * @returns {HTMLElement|null}
 */
export function paintFault(opts = {}) {
  const doc =
    opts.document === undefined
      ? typeof document !== "undefined"
        ? document
        : null
      : opts.document;
  if (!doc) return null;
  const root = doc.createElement("div");
  root.setAttribute("class", "luxon-fault");
  if (opts.basis) root.setAttribute("data-fault-basis", String(opts.basis));
  if (opts.does) {
    const does = doc.createElement("div");
    does.setAttribute("data-fault-does", "");
    does.textContent = String(opts.does);
    root.appendChild(does);
  }
  if (opts.next) {
    const next = doc.createElement("div");
    next.setAttribute("class", "luxon-fault__next");
    next.setAttribute("data-fault-next", "");
    next.textContent = String(opts.next);
    root.appendChild(next);
  }
  const paths = Array.isArray(opts.pathway)
    ? opts.pathway
    : opts.pathway
      ? [opts.pathway]
      : [];
  for (const node of paths) {
    if (node) root.appendChild(node);
  }
  return root;
}
