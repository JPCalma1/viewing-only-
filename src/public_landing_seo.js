/**
 * Public landing SEO + GEO — head tags and JSON-LD graph.
 * Company entity + HQ Place are tied to mdcc.com.ph (same @id / url as Yoast
 * on the corporate site). www.mdcc.online remains the live operations
 * WebSite / WebPage / WebApplication.
 */

import { CAPABILITY_GALLERY } from "./public_landing_capability_gallery.js";

export const JSON_LD_ID = "luxon-public-jsonld";

/** One public answer set for visible text, structured data, and machine-readable summary. */
export const PUBLIC_AEP_FAQ = Object.freeze([
  { question: "How are AEP AI and MDCC connected?", answer: "AEP AI is developed by Multi-Development and Construction Corporation (MDCC), established in 1975. mdcc.com.ph is the corporate website for company information, projects, and contact. mdcc.online is the AEP AI platform website." },
  { question: "What is methodology intelligence?", answer: "Methodology intelligence develops the specifications behind quality: component behavior, engineering requirements, interfaces, production methods, and acceptance evidence. AEP AI’s ambition is a continuous engineering thread from intent to production and verified as-built outcomes." },
  { question: "What is Form · Formless · Fix?", answer: "Form means the physical object; Formless means an area or surface path; Fix means a fitting. Together they organize component relationships across architecture, engineering, and actual supply integration." },
  { question: "What can teams use today?", answer: "AEP AI is in invited beta for MDCC teams and project partners. Supported processing, component review, and handoff capabilities depend on the files, project setup, and evidence. The complete concept-to-as-built lifecycle remains a development ambition. Humans review and approve decisions." },
  { question: "Who can use the platform originally built for WFH employees?", answer: "Design firms, fabricators, and developers can request invited beta access. Vendors can submit catalogs for review. Workspaces require an authorized Microsoft account and assigned project access; SharePoint files require permission to the source library." },
  { question: "Where is MDCC based?", answer: "MDCC is based at Clipp Center, 39th Street corner 11th Avenue, Fort Bonifacio, Taguig, 1634 Metro Manila, Philippines." },
]);


/**
 * @param {{
 *   legalName: string,
 *   shortName: string,
 *   tagline: string,
 *   orgBlurb: string,
 *   metaDescription: string,
 *   metaKeywords: string,
 *   pageTitle: string,
 *   productLine: string,
 *   logoUrl: string,
 *   ogImagePath: string,
 *   geo: { latitude: number, longitude: number, region: string, placename: string },
 *   bic: { name: string, fullName: string, summary: string, imageAlt: string },
 *   nap: string,
 * }} copy
 * @param {{
 *   corpOrigin: string,
 *   portalOrigin: string,
 *   linkedInUrl: string,
 * }} origins
 */
export function buildPublicLandingSeoModel(copy, origins) {
  const c = copy;
  const { corpOrigin, portalOrigin, linkedInUrl } = origins;
  const orgId = `${corpOrigin}/#organization`;
  const corpWebsiteId = `${corpOrigin}/#website`;
  const appId = `${portalOrigin}/#webapp`;
  // HQ Place lives on the corporate entity (.ph) — same NAP as mdcc.com.ph.
  const placeId = `${corpOrigin}/#place`;
  const websiteId = `${portalOrigin}/#website`;
  const webpageId = `${portalOrigin}/#webpage`;
  const trackId = `${portalOrigin}/#track-record`;
  const faqId = `${portalOrigin}/#aep-questions`;
  const ogImage = `${portalOrigin}${c.ogImagePath}`;
  const areaServed = [
    { "@type": "Country", name: "Philippines" },
    { "@type": "AdministrativeArea", name: "National Capital Region" },
    { "@type": "AdministrativeArea", name: "Metro Manila" },
    { "@type": "City", name: "Taguig" },
    { "@type": "City", name: "Pasay" },
    { "@type": "City", name: "Makati" },
    { "@type": "AdministrativeArea", name: "Aklan" },
  ];
  const address = {
    "@type": "PostalAddress",
    streetAddress: "Clipp Center, 39th St cor 11th Avenue, Fort Bonifacio",
    addressLocality: "Taguig",
    postalCode: "1634",
    addressRegion: "Metro Manila",
    addressCountry: "PH",
  };
  const geo = {
    "@type": "GeoCoordinates",
    latitude: c.geo.latitude,
    longitude: c.geo.longitude,
  };
  const trackImages = CAPABILITY_GALLERY.map((shot) => ({
    "@type": "ImageObject",
    contentUrl: `${portalOrigin}${shot.src}`,
    url: `${portalOrigin}${shot.src}`,
    name: shot.label,
    caption: `${shot.label} — MDCC interior fit-out sample`,
    creditText: c.shortName,
    representativeOfPage: Boolean(shot.featured),
  }));

  return {
    siteName: "AEP AI by MDCC",
    title: c.pageTitle,
    description: c.metaDescription,
    keywords: c.metaKeywords,
    canonical: `${portalOrigin}/`,
    ogImage,
    ogImageAlt: c.bic.imageAlt,
    geo: c.geo,
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": ["Organization", "ProfessionalService", "HomeAndConstructionBusiness"],
          "@id": orgId,
          name: c.legalName,
          alternateName: [c.shortName, "Multi-Development and Construction Corp"],
          // Corporate home — same entity URL as Yoast on mdcc.com.ph.
          url: `${corpOrigin}/`,
          logo: `${portalOrigin}${c.logoUrl}`,
          image: [ogImage, ...trackImages.map((img) => img.contentUrl)],
          slogan: c.tagline,
          description: c.orgBlurb,
          foundingDate: "1975",
          areaServed,
          knowsAbout: [
            "Interior fit-out",
            "Interior fit-out Philippines",
            "Hospitality fit-out",
            "Gaming interiors",
            "Casino hotel interiors",
            "Executive lobbies",
            "Premium public spaces",
            "Offsite Components",
            "Pre-engineered assemblies",
            "Pre-engineered fit-out",
            "DFMA",
            "Off-site manufacture",
            "Building Integration Contracting",
            "Architectural interiors",
            "Bonifacio Global City",
            "Taguig interior construction",
            "BGC interior contractor",
          ],
          // Corporate (.ph) + live ops (.online) + LinkedIn.
          sameAs: [`${corpOrigin}/`, `${portalOrigin}/`, linkedInUrl],
          address,
          location: { "@id": placeId },
          // Company entity page is mdcc.com.ph (Yoast); ops is .online WebSite.
          mainEntityOfPage: { "@id": corpWebsiteId },
          contactPoint: [
            {
              "@type": "ContactPoint",
              contactType: "customer service",
              url: `${corpOrigin}/contact/`,
              areaServed: "PH",
              availableLanguage: ["English", "Filipino"],
            },
          ],
        },
        {
          // Corporate website — mdcc.com.ph (WordPress / Yoast).
          "@type": "WebSite",
          "@id": corpWebsiteId,
          name: "MDCC company website",
          alternateName: ["mdcc.com.ph", "MDCC corporate site", "MDCC company information"],
          url: `${corpOrigin}/`,
          description:
            "MDCC corporate website (mdcc.com.ph) — company information, project portfolio, and contact. AEP AI’s invited beta is at https://www.mdcc.online/.",
          inLanguage: "en-PH",
          publisher: { "@id": orgId },
          about: { "@id": orgId },
          relatedLink: [`${portalOrigin}/`],
        },
        {
          "@type": "Place",
          "@id": placeId,
          name: "MDCC — Clipp Center, Fort Bonifacio, Taguig",
          description:
            "MDCC head office — Clipp Center, 39th St cor 11th Avenue, Fort Bonifacio / Bonifacio Global City (BGC), Taguig, 1634 Metro Manila, Philippines (same NAP as mdcc.com.ph).",
          address,
          geo,
          containedInPlace: [
            {
              "@type": "Place",
              name: "Bonifacio Global City",
              alternateName: "BGC",
            },
            {
              "@type": "City",
              name: "Taguig",
              containedInPlace: {
                "@type": "AdministrativeArea",
                name: "Metro Manila",
              },
            },
          ],
        },
        {
          "@type": "WebSite",
          "@id": websiteId,
          name: "AEP AI by MDCC",
          alternateName: ["MDCC Ops", "MDCC assemblies", "www.mdcc.online"],
          url: `${portalOrigin}/`,
          description: c.metaDescription,
          inLanguage: "en-PH",
          publisher: { "@id": orgId },
          about: { "@id": orgId },
          relatedLink: [
            `${corpOrigin}/`,
            `${corpOrigin}/projects/`,
            `${corpOrigin}/contact/`,
            `${portalOrigin}/notes`,
          ],
        },
        {
          "@type": "WebPage",
          "@id": webpageId,
          url: `${portalOrigin}/`,
          name: c.pageTitle,
          description: c.metaDescription,
          inLanguage: "en-PH",
          isPartOf: { "@id": websiteId },
          about: [{ "@id": appId }, { "@id": orgId }],
          primaryImageOfPage: {
            "@type": "ImageObject",
            contentUrl: ogImage,
            name: c.bic.imageAlt,
          },
          significantLink: [
            `${corpOrigin}/projects/`,
            `${corpOrigin}/contact/`,
            `${portalOrigin}/notes`,
          ],
          mainEntity: [{ "@id": appId }, { "@id": trackId }, { "@id": faqId }],
          speakable: {
            "@type": "SpeakableSpecification",
            cssSelector: [".pl-brand", ".pl-product", "#aep-questions"],
          },
        },
        {
          "@type": "WebApplication",
          "@id": appId,
          name: "AEP AI",
          url: `${portalOrigin}/`,
          description: c.metaDescription,
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web",
          provider: { "@id": orgId },
          isPartOf: { "@id": websiteId },
          areaServed,
          potentialAction: {
            "@type": "ViewAction",
            name: "Explore AEP AI",
            target: `${portalOrigin}/`,
          },
        },
        {
          // Public answers shared with the visible FAQ.
          "@type": "FAQPage",
          "@id": faqId,
          url: `${portalOrigin}/`,
          inLanguage: "en-PH",
          isPartOf: { "@id": websiteId },
          about: { "@id": orgId },
          mainEntity: PUBLIC_AEP_FAQ.map(({ question, answer }) => ({
            "@type": "Question", name: question,
            acceptedAnswer: { "@type": "Answer", text: answer },
          })),
        },
        {
          "@type": "Service",
          "@id": `${portalOrigin}/#interior-fitout`,
          name: "Interior Fit-Out EPC — Philippines",
          description:
            "Interior fit-out EPC for hospitality, gaming, and mixed-use projects across the Philippines — from Clipp Center, Fort Bonifacio / BGC, Taguig, Metro Manila. Fifty years of architectural interiors since 1975.",
          provider: { "@id": orgId },
          areaServed,
          serviceType: "Interior fit-out",
          category: "Interior construction",
        },
        {
          "@type": "Service",
          "@id": `${portalOrigin}/#pre-engineered-assemblies`,
          name: "Pre-Engineered Assemblies — DFMA Fit-Out",
          description:
            "Pre-engineered assembly systems for interior construction (Form · Formless · Fix) — DFMA, off-site manufacture, and on-site integration. Not PEB warehouse shells; fit-out and building-system assemblies for Philippine projects.",
          provider: { "@id": orgId },
          areaServed,
          serviceType: "Pre-engineered fit-out assemblies",
          category: "DFMA",
        },
        {
          "@type": "Service",
          "@id": `${portalOrigin}/#bic`,
          name: `${c.bic.name} — ${c.bic.fullName}`,
          description: c.bic.summary,
          provider: { "@id": orgId },
          areaServed,
          serviceType: "Building Integration Contracting",
        },
        {
          "@type": "ItemList",
          "@id": trackId,
          name: "MDCC engineering track record — selected samples",
          description:
            "Selected Philippine interior fit-out samples (not a full portfolio): hospitality, gaming, and mixed-use commissions.",
          numberOfItems: trackImages.length,
          itemListOrder: "https://schema.org/ItemListOrderAscending",
          itemListElement: trackImages.map((img, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: img.name,
            item: img,
          })),
        },
        {
          "@type": "BreadcrumbList",
          "@id": `${portalOrigin}/#breadcrumb`,
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "AEP AI by MDCC",
              item: `${portalOrigin}/`,
            },
            {
              "@type": "ListItem",
              position: 2,
              name: "Engineering track record",
              item: `${portalOrigin}/#track-record`,
            },
          ],
        },
      ],
    },
  };
}

/**
 * @param {Document} [doc]
 * @param {object} copy
 * @param {{ corpOrigin: string, portalOrigin: string, linkedInUrl: string }} origins
 */
export function applyPublicLandingSeo(doc, copy, origins) {
  if (!doc?.head) return;
  const seo = buildPublicLandingSeoModel(copy, origins);
  try {
    doc.title = seo.title;
  } catch {
    /* ignore */
  }
  const ensureMeta = (attr, key, content) => {
    let el = doc.head.querySelector(`meta[${attr}="${key}"]`);
    if (!el) {
      el = doc.createElement("meta");
      el.setAttribute(attr, key);
      doc.head.appendChild(el);
    }
    el.setAttribute("content", content);
  };
  ensureMeta("name", "description", seo.description);
  ensureMeta("name", "keywords", seo.keywords);
  ensureMeta("name", "author", "Multi-Development and Construction Corporation");
  ensureMeta("name", "robots", "index,follow,max-image-preview:large,max-snippet:-1");
  ensureMeta("name", "googlebot", "index,follow,max-image-preview:large");
  ensureMeta("name", "geo.region", seo.geo.region);
  ensureMeta("name", "geo.placename", seo.geo.placename);
  ensureMeta("name", "geo.position", `${seo.geo.latitude};${seo.geo.longitude}`);
  ensureMeta("name", "geo.country", "PH");
  ensureMeta("name", "ICBM", `${seo.geo.latitude}, ${seo.geo.longitude}`);
  ensureMeta("name", "theme-color", "#0b1f3a");
  ensureMeta("property", "og:title", seo.title);
  ensureMeta("property", "og:description", seo.description);
  ensureMeta("property", "og:url", seo.canonical);
  ensureMeta("property", "og:type", "website");
  ensureMeta("property", "og:site_name", seo.siteName);
  ensureMeta("name", "application-name", "AEP AI");
  ensureMeta("property", "og:locale", "en_PH");
  ensureMeta("property", "og:image", seo.ogImage);
  ensureMeta("property", "og:image:alt", seo.ogImageAlt);
  ensureMeta("property", "og:image:secure_url", seo.ogImage);
  ensureMeta("name", "twitter:card", "summary_large_image");
  ensureMeta("name", "twitter:title", seo.title);
  ensureMeta("name", "twitter:description", seo.description);
  ensureMeta("name", "twitter:image", seo.ogImage);
  ensureMeta("name", "twitter:image:alt", seo.ogImageAlt);

  let canonical = doc.head.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = doc.createElement("link");
    canonical.setAttribute("rel", "canonical");
    doc.head.appendChild(canonical);
  }
  canonical.setAttribute("href", seo.canonical);

  const ensureHreflang = (lang, href) => {
    let el = doc.head.querySelector(`link[rel="alternate"][hreflang="${lang}"]`);
    if (!el) {
      el = doc.createElement("link");
      el.setAttribute("rel", "alternate");
      el.setAttribute("hreflang", lang);
      doc.head.appendChild(el);
    }
    el.setAttribute("href", href);
  };
  ensureHreflang("en-PH", seo.canonical);
  ensureHreflang("en", seo.canonical);
  ensureHreflang("x-default", seo.canonical);

  let ld = doc.getElementById(JSON_LD_ID);
  if (!ld) {
    ld = doc.createElement("script");
    ld.id = JSON_LD_ID;
    ld.type = "application/ld+json";
    doc.head.appendChild(ld);
  }
  ld.textContent = JSON.stringify(seo.jsonLd);
}
