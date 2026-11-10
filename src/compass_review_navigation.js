/** Exact tool links read a named run; arrival never starts Process or Open. */
import { compassLinkTarget } from "./compass_arrival.js";
import { pinnedReviewContext } from "./review_preview_face.js";
import { buildSnapshotNavUrl } from "./navigate_snapshot.js";
import { tr } from "./i18n.js";

export function paintPinnedReviewBanner(panelEl) {
  const slot = panelEl.querySelector("[data-review-banner]");
  const pinned = pinnedReviewContext(typeof location !== "undefined" ? location.href : "");
  if (!slot) return;
  slot.hidden = !pinned;
  if (!pinned) return;
  slot.dataset.pinnedManifest = pinned.manifest;
  slot.textContent = tr("Unapproved review. Inspect this check. Approval, issue, and Return stay closed.");
}

export function pinnedIntentContext(href = typeof location !== "undefined" ? location.href : "") {
  const url = new URL(href, "https://www.mdcc.online");
  const review = pinnedReviewContext(href);
  const hit = compassLinkTarget(url.search);
  if (hit?.panel === "versions" && hit.run) return { ...hit, manifest: url.searchParams.get("manifest") || "" };
  return review;
}

export function evidenceSnapshotNavUrl(manifestUrl, row, href = typeof location !== "undefined" ? location.href : "") {
  const url = new URL(buildSnapshotNavUrl(manifestUrl, href));
  const pin = pinnedIntentContext(href);
  if (pin?.prefix === row?.keyPrefix && pin?.run === row?.runId && pin?.panel === "versions") {
    for (const key of ["panel", "prefix", "run", "instance_id", "case_id", "invocation_id"]) {
      if (pin[key]) url.searchParams.set(key, pin[key]);
    }
  }
  return url.toString();
}
