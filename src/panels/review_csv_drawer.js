/**
 * Review-table read through the output drawer (NS-08-b).
 *
 * The legacy sibling URL in review_csv_fallback.js stays the read when the
 * opened manifest does not set viewer.outputDrawerRead. Today's manifests
 * do not set it, so the live BOQ preview does not call here.
 *
 * When it does: GET the drawer with review_csv=1. A 404 is the flag off.
 * An empty list is an empty drawer — no invented row. A listed filename is
 * downloaded with GET drawer/file.
 */
import { gatewayFetch, gatewayJson } from "../gateway/client.js";
import { tr } from "../i18n.js";
import { pathwayButton } from "../pathway_button.js";
import { manifestUrlFromOpen, reviewCsvFileName } from "../review_csv_fallback.js";

export const REVIEW_CSV_FLAG_OFF = "Output drawer read is off for this review table.";
export const REVIEW_CSV_EMPTY = "The output drawer has no review table.";
const REVIEW_CSV_UNREAD = "The output drawer could not be read.";

/** Storage prefix, project and bid from a review manifest URL. Null when it is not one. */
export function reviewDrawerLocation(manifestUrl) {
  const raw = String(manifestUrl || "").trim();
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw, "https://local.invalid/");
  } catch {
    return null;
  }
  const marker = "/_manifests/";
  const idx = url.pathname.lastIndexOf(marker);
  if (idx < 0) return null;
  const prefix = url.pathname.slice(0, idx).replace(/^\/+|\/+$/g, "");
  const parts = prefix.split("/").filter(Boolean);
  if (parts.length < 3) return null;
  return { prefix, project: parts[1], bid: parts[2] };
}

export function paintReviewCsvDrawerState(host, read, doc = host?.ownerDocument) {
  if (!host || !doc) return;
  host.replaceChildren();
  const line = doc.createElement("p");
  line.dataset.reviewCsvDrawer = read?.state || "unread";
  line.textContent = tr(read?.line || REVIEW_CSV_UNREAD);
  host.appendChild(line);
  if (read?.state === "row") return;
  host.appendChild(pathwayButton("Re-Process", { id: "versions" }, { document: doc }));
}

export async function readReviewCsvDrawer(open = {}, deps = {}) {
  const fileName = reviewCsvFileName(open.artifactKey);
  const manifestUrl = manifestUrlFromOpen(open.rawManifest, open.pageHref);
  const loc = reviewDrawerLocation(manifestUrl);
  if (!fileName || !loc) return { state: "unread", line: REVIEW_CSV_UNREAD };
  const path = `/v1/projects/${encodeURIComponent(loc.project)}/bids/${encodeURIComponent(loc.bid)}/drawer?${new URLSearchParams({ prefix: loc.prefix, review_csv: "1" })}`;
  const json = deps.gatewayJson || gatewayJson;
  try {
    const body = await json(path, {}, { panel: "review_csv" });
    const entries = Array.isArray(body?.entries) ? body.entries : [];
    const hit = entries.filter((entry) => entry && entry.filename === fileName);
    if (!hit.length) return { state: "empty", line: REVIEW_CSV_EMPTY };
    return { state: "row", line: "", entry: hit[0], fileName, loc };
  } catch (err) {
    if (Number(err?.status) === 404) return { state: "flag_off", line: REVIEW_CSV_FLAG_OFF };
    return { state: "unread", line: REVIEW_CSV_UNREAD };
  }
}

/** Paint a non-row, or return the drawer file text. Does not build a legacy sibling URL. */
export async function takeReviewCsvDrawer(open = {}, deps = {}) {
  const read = await readReviewCsvDrawer(open, deps);
  if (read.state !== "row" || !read.entry?.s3_key || !read.loc) {
    paintReviewCsvDrawerState(open.hintEl, read.state === "row" ? { state: "unread", line: REVIEW_CSV_UNREAD } : read);
    return { stop: true, read };
  }
  const filePath = `/v1/projects/${encodeURIComponent(read.loc.project)}/bids/${encodeURIComponent(read.loc.bid)}/drawer/file?${new URLSearchParams({ key: read.entry.s3_key, prefix: read.loc.prefix })}`;
  const fetchImpl = deps.gatewayFetch || gatewayFetch;
  try {
    const response = await fetchImpl(filePath, {}, { panel: "review_csv" });
    if (!response?.ok) {
      paintReviewCsvDrawerState(open.hintEl, { state: "unread", line: REVIEW_CSV_UNREAD });
      return { stop: true, read: { state: "unread", line: REVIEW_CSV_UNREAD } };
    }
    return { stop: false, href: String(read.entry.s3_key), text: await response.text(), read };
  } catch {
    paintReviewCsvDrawerState(open.hintEl, { state: "unread", line: REVIEW_CSV_UNREAD });
    return { stop: true, read: { state: "unread", line: REVIEW_CSV_UNREAD } };
  }
}
