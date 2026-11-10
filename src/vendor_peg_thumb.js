/**
 * Fast visual peg — low-latency vendor image thumbnail for decision rows.
 *
 * Reuses the Vendors panel peg look (``.vcat-media-thumb``). Expects a
 * server-resolved HTTPS URL (``primary_image_url``); does not fetch profiles
 * or route through Image Bank / workspace cache.
 */

/**
 * @param {unknown} url
 * @param {{ alt?: string, title?: string }} [opts]
 * @returns {HTMLElement}
 */
export function pegThumb(url, opts = {}) {
  const src = String(url || "").trim();
  const alt = String(opts.alt || "").trim() || "peg";
  const title = String(opts.title || opts.alt || "").trim();

  if (!src) {
    const empty = document.createElement("span");
    empty.className = "vcat-peg-empty";
    empty.setAttribute("aria-hidden", "true");
    empty.textContent = "—";
    return empty;
  }

  const img = document.createElement("img");
  img.className = "vcat-media-thumb";
  img.src = src;
  img.alt = alt;
  if (title) img.title = title;
  // setAttribute so jsdom/tests see loading/decoding (property-only can be opaque).
  img.setAttribute("loading", "lazy");
  img.setAttribute("decoding", "async");
  img.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    try {
      window.open(src, "_blank", "noopener,noreferrer");
    } catch {
      /* open is best-effort */
    }
  });
  img.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      img.click();
    }
  });
  img.setAttribute("role", "link");
  img.tabIndex = 0;
  return img;
}
