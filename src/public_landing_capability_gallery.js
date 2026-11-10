/**
 * Track-record photo mosaic for the public landing.
 * Curated samples aligned with capabilityHighlights — sits beside the list.
 */

/** Matches PUBLIC_LANDING_ID — keep in sync; avoid circular import. */
const ROOT_ID = "luxon-public-landing";

export const CAPABILITY_GALLERY = Object.freeze([
  {
    src: "/brand/track-record/okada-manila.jpg",
    label: "Okada Manila",
    featured: true,
  },
  {
    src: "/brand/track-record/marriott-hotel.jpg",
    label: "Marriott Grand Ballroom",
  },
  {
    src: "/brand/track-record/salon-de-ning.jpg",
    label: "Salon de Ning",
  },
  {
    src: "/brand/track-record/shangri-la-boracay.jpg",
    label: "Shangri-La Boracay",
  },
  {
    src: "/brand/track-record/novotel-manila.jpg",
    label: "Novotel Manila",
  },
  {
    src: "/brand/track-record/winford-hotel.jpg",
    label: "Winford Casino Manila",
  },
]);

const STYLE_ID = "luxon-public-landing-cap-mosaic";

/**
 * @param {Document} doc
 * @param {string} [rootId]
 */
export function ensureCapabilityGalleryStyles(doc, rootId = ROOT_ID) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    #${rootId} .pl-section--cap {
      max-width: 72rem;
    }
    #${rootId} .pl-section--cap .pl-lead {
      max-width: 48rem;
    }
    #${rootId} .pl-cap-across {
      margin: 1.35rem 0 0;
      display: grid;
      grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
      gap: 1.15rem;
      align-items: stretch;
    }
    #${rootId} .pl-cap-across .pl-cap-list {
      margin: 0;
      grid-template-columns: 1fr;
      height: 100%;
    }
    #${rootId} .pl-cap-across .pl-cap-list li {
      border-right: none;
      padding: 0.95rem 1.15rem;
    }
    #${rootId} .pl-cap-across .pl-cap-list li:nth-last-child(-n+2) {
      border-bottom: 1px solid rgba(11, 31, 58, 0.10);
    }
    #${rootId} .pl-cap-across .pl-cap-list li:last-child {
      border-bottom: none;
    }
    #${rootId} .pl-cap-across .pl-cap-list strong {
      font-size: max(16px, 1rem);
      margin-bottom: 0.3rem;
    }
    #${rootId} .pl-cap-across .pl-cap-list span {
      font-size: max(16px, 1rem);
      line-height: 1.55;
    }
    #${rootId} .pl-cap-mosaic {
      margin: 0;
      display: grid;
      grid-template-columns: 1fr 1fr;
      grid-template-rows: 1.35fr 1fr 1fr;
      gap: 0.4rem;
      min-height: 100%;
    }
    #${rootId} .pl-cap-mosaic__cell {
      position: relative;
      margin: 0;
      overflow: hidden;
      background: #071526;
      border: 1px solid rgba(11, 31, 58, 0.10);
      min-height: 6.5rem;
    }
    #${rootId} .pl-cap-mosaic__cell--feature {
      grid-column: 1 / -1;
    }
    #${rootId} .pl-cap-mosaic__cell img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
      transform: scale(1.02);
      transition: transform 0.7s ease;
    }
    #${rootId} .pl-cap-mosaic__cell:hover img {
      transform: scale(1.06);
    }
    #${rootId} .pl-cap-mosaic__cell figcaption {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      margin: 0;
      padding: 1.35rem 0.65rem 0.45rem;
      background: linear-gradient(180deg, transparent 0%, rgba(7, 21, 38, 0.9) 70%);
      color: #f4f6f8;
      font-size: max(16px, 1rem);
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      line-height: 1.3;
    }
    @media (max-width: 960px) {
      #${rootId} .pl-cap-across {
        grid-template-columns: 1fr;
        gap: 1rem;
      }
      #${rootId} .pl-cap-mosaic {
        grid-template-rows: 11rem 8.5rem 8.5rem;
        min-height: 0;
      }
    }
    @media (max-width: 560px) {
      #${rootId} .pl-cap-mosaic {
        grid-template-rows: 10rem 7.5rem 7.5rem;
      }
      #${rootId} .pl-cap-mosaic__cell figcaption {
        font-size: max(16px, 1rem);
        padding: 1.1rem 0.5rem 0.4rem;
      }
    }
  `;
  doc.head.appendChild(style);
}

/**
 * @param {Document} doc
 * @param {ReadonlyArray<{ src: string, label: string, featured?: boolean }>} [items]
 * @returns {HTMLElement}
 */
export function buildCapabilityGallery(doc, items = CAPABILITY_GALLERY) {
  ensureCapabilityGalleryStyles(doc);
  const mosaic = doc.createElement("div");
  mosaic.className = "pl-cap-mosaic";
  mosaic.dataset.role = "public-capability-gallery";
  mosaic.setAttribute("aria-label", "Selected project photography");
  for (const shot of items) {
    const fig = doc.createElement("figure");
    fig.className = shot.featured
      ? "pl-cap-mosaic__cell pl-cap-mosaic__cell--feature"
      : "pl-cap-mosaic__cell";
    const img = doc.createElement("img");
    img.src = shot.src;
    img.alt = shot.label;
    img.loading = "lazy";
    img.decoding = "async";
    const cap = doc.createElement("figcaption");
    cap.textContent = shot.label;
    fig.appendChild(img);
    fig.appendChild(cap);
    mosaic.appendChild(fig);
  }
  return mosaic;
}
