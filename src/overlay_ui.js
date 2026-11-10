/**
 * Shared overlay UI primitives.
 *
 * The recovery overlays a user meets at frustration moments
 * (scene_load_error.js, boot_error.js) previously each defined their own
 * near-identical button styling inline. This module is the single source
 * of truth so those surfaces converge to one look — no scattered, subtly
 * different buttons. DOM-only, framework-free, no behavior of its own.
 */

/**
 * Create a styled overlay action button.
 *
 * @param {Document} doc
 * @param {string} label
 * @param {object} [opts]
 * @param {boolean} [opts.primary]  primary (filled blue) vs secondary (outline).
 * @param {() => void} [opts.onClick]
 * @returns {HTMLButtonElement}
 */
export function overlayButton(doc, label, opts = {}) {
  const b = doc.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.dataset.overlayTone = opts.primary ? "primary" : "secondary";
  b.setAttribute(
    "style",
    [
      "padding:8px 15px",
      "border-radius:7px",
      "font-size:var(--lux-fs-xs, 0.8rem)",
      "font-weight:600",
      "cursor:pointer",
      opts.primary
        ? "background:#2c5fb8;border:1px solid #3a72d0;color:#fff"
        : "background:transparent;border:1px solid #6a5a57;color:#d8cfcc",
    ].join(";"),
  );
  if (typeof opts.onClick === "function") {
    b.addEventListener("click", opts.onClick);
  }
  return b;
}

export default { overlayButton };
