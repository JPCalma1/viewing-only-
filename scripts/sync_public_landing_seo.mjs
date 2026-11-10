#!/usr/bin/env node
/**
 * Sync index.html static JSON-LD + title/description from the SEO model
 * so crawlers that do not execute JS still see the same graph as runtime.
 *
 * Usage (from app/xeokit-viewer): node scripts/sync_public_landing_seo.mjs
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const seoUrl = pathToFileURL(join(root, "src/public_landing_seo.js")).href;
const landingUrl = pathToFileURL(join(root, "src/public_landing.js")).href;

const { buildPublicLandingSeoModel, PUBLIC_AEP_FAQ } = await import(seoUrl);
const {
  PUBLIC_LANDING_COPY,
  MDCC_CORP_ORIGIN,
  MDCC_PORTAL_ORIGIN,
  MDCC_LINKEDIN_URL,
} = await import(landingUrl);

const seo = buildPublicLandingSeoModel(PUBLIC_LANDING_COPY, {
  corpOrigin: MDCC_CORP_ORIGIN,
  portalOrigin: MDCC_PORTAL_ORIGIN,
  linkedInUrl: MDCC_LINKEDIN_URL,
});

const indexPath = join(root, "index.html");
let html = readFileSync(indexPath, "utf8");

const json = JSON.stringify(seo.jsonLd);
html = html.replace(
  /(<script type="application\/ld\+json" id="luxon-public-jsonld">\s*)([\s\S]*?)(\s*<\/script>)/,
  `$1${json}$3`,
);

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(seo.title)}</title>`);
html = html.replace(
  /(<meta\s+name="description"\s+content=")[^"]*(")/,
  `$1${esc(seo.description)}$2`,
);

// Sharing crawlers often read static HTML without running the landing bundle.
for (const [attribute, key, value] of [
  ["name", "keywords", seo.keywords],
  ["name", "application-name", "AEP AI"],
  ["name", "geo.region", seo.geo.region],
  ["name", "geo.placename", seo.geo.placename],
  ["name", "geo.position", `${seo.geo.latitude};${seo.geo.longitude}`],
  ["name", "ICBM", `${seo.geo.latitude}, ${seo.geo.longitude}`],
  ["property", "og:site_name", seo.siteName],
  ["property", "og:url", seo.canonical],
  ["property", "og:image", seo.ogImage],
  ["property", "og:image:secure_url", seo.ogImage],
  ["property", "og:image:alt", seo.ogImageAlt],
  ["name", "twitter:image", seo.ogImage],
  ["name", "twitter:image:alt", seo.ogImageAlt],
  ["property", "og:title", seo.title],
  ["property", "og:description", seo.description],
  ["name", "twitter:title", seo.title],
  ["name", "twitter:description", seo.description],
]) {
  const pattern = new RegExp(`(<meta\\s+${attribute}="${key}"\\s+content=")[^"]*(")`);
  if (!pattern.test(html)) throw new Error(`Missing static metadata: ${key}`);
  html = html.replace(pattern, (_, before, after) => `${before}${esc(value)}${after}`);
}

// Optional machine-readable public summary, not an indexing or citation guarantee.
const summary = ["# AEP AI by MDCC", "", `> ${seo.description}`, "",
  "## Official websites", "", `- [MDCC corporate website](${MDCC_CORP_ORIGIN}/): company, projects, and contact.`,
  `- [AEP AI platform](${seo.canonical}): methodology intelligence, invited beta, and project access.`,
  `- [Public questions and answers](${seo.canonical}#aep-questions)`, "",
  ...PUBLIC_AEP_FAQ.flatMap(({ question, answer }) => [`## ${question}`, "", answer, ""]),
  "This file describes public information only. It does not grant project access or establish production readiness.", ""].join("\n");
function writeIfChanged(path, content) {
  if (existsSync(path) && readFileSync(path, "utf8") === content) return false;
  writeFileSync(path, content);
  return true;
}
writeIfChanged(join(root, "public/llms.txt"), summary);
const changed = writeIfChanged(indexPath, html);
console.log(`[sync_public_landing_seo] ${changed ? "wrote" : "unchanged"} ${indexPath}`);
console.log(`  title: ${seo.title}`);
console.log(`  graph nodes: ${seo.jsonLd["@graph"].length}`);
