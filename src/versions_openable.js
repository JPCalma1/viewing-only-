/**
 * Openable-snapshot helpers for Versions.
 */

import { tr } from "./i18n.js";
import { pulledCheckLabel } from "./pulled_check_label.js";
import { processPrefixFromManifestKey } from "./versions_bid_helpers.js";
import { isPlatformOutcome } from "./file_outcome_label.js";

function isReviewManifestKey(manifestKey) {
  const parts = String(manifestKey || "").replace(/\\/g, "/").split("/");
  const dry = parts.indexOf("_dryrun");
  if (dry < 0 || parts[dry + 2] !== "_manifests") return false;
  const name = parts[parts.length - 1] || "";
  return name.endsWith(".json") && name !== "dry_manifest.json" && name !== "validation_report.json" && name !== "status.json";
}

export function isReviewPreviewRow(row) {
  return Boolean(
    row &&
      row.kind === "review" &&
      row.approval === "unapproved" &&
      row.reviewEligible === true &&
      isReviewManifestKey(row.manifestKey || row.key || ""),
  );
}

export function isOpenableViewerManifest(manifestKey, row = null) {
  const k = String(manifestKey || "").replace(/\\/g, "/");
  const rowKey = String(row?.manifestKey || row?.key || "").replace(/\\/g, "/");
  const reviewKey = isReviewManifestKey(k) ? k : isReviewManifestKey(rowKey) ? rowKey : "";
  if (reviewKey && isReviewPreviewRow({ ...(row || {}), manifestKey: reviewKey })) {
    return !(k && k !== reviewKey && !isReviewManifestKey(k));
  }
  if (k.split("/").includes("_dryrun") || rowKey.split("/").includes("_dryrun")) return false;
  if (row && typeof row.openable === "boolean") return row.openable;
  return Boolean(k && !k.endsWith("_bid_manifest.jsonl") && k.includes("/_manifests/") && k.endsWith(".json"));
}

function normKey(raw) {
  let s = String(raw || "").trim().split(/[?#]/)[0];
  if (!s) return "";
  try {
    s = decodeURIComponent(s);
  } catch {
    /* keep raw */
  }
  return s.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").toLowerCase();
}

export function isCurrentVersionManifest(manifestKey, currentManifestUrl) {
  const key = normKey(manifestKey);
  const url = normKey(currentManifestUrl);
  return Boolean(key && url && (url === key || url.endsWith(`/${key}`) || url.endsWith(key)));
}

export function versionRowBadge(opts = {}) {
  if (opts.openable && opts.isCurrent) return "active";
  return opts.isNewest ? "newest" : null;
}

export function pickPackageConfirmVersion(versions, currentManifestUrl) {
  const list = Array.isArray(versions) ? versions : [];
  return (
    list.find((v) => isCurrentVersionManifest(v?.manifestKey, currentManifestUrl) && isOpenableViewerManifest(v?.manifestKey, v)) ||
    list[0] ||
    null
  );
}

export function versionsOpenableSignal(versions) {
  const list = Array.isArray(versions) ? versions : [];
  const openable = list.filter((v) => isOpenableViewerManifest(v?.manifestKey, v));
  const receipts = list.filter((v) => !isOpenableViewerManifest(v?.manifestKey, v));
  return {
    openableCount: openable.length,
    receiptCount: receipts.length,
    hasOpenable: openable.length > 0,
    needsProcess: processOwed(openable, receipts),
  };
}

export function processOwed(openable, receipts) {
  if (!receipts.length) return false;
  if (!openable.length) return true;
  const ts = (v) => {
    const t = Date.parse(String(v?.lastModified || ""));
    return Number.isFinite(t) ? t : NaN;
  };
  const newestSnapshot = Math.max(...openable.map(ts).filter(Number.isFinite), -Infinity);
  const newestReceipt = Math.max(...receipts.map(ts).filter(Number.isFinite), -Infinity);
  if (!Number.isFinite(newestReceipt)) return false;
  if (!Number.isFinite(newestSnapshot)) return true;
  return newestReceipt > newestSnapshot;
}

export function openableRunIdsFromVersions(versions) {
  return (Array.isArray(versions) ? versions : [])
    .filter((v) => isOpenableViewerManifest(v?.manifestKey, v))
    .map((v) => String(v.runId || "").trim())
    .filter(Boolean);
}

export function bidSlugFromVersionRow(v) {
  const runId = String(v?.runId || "").trim();
  if (runId.includes("/") && !/^luxon-/i.test(runId)) {
    const parts = runId.split("/").filter(Boolean);
    return parts[parts.length - 1] || "";
  }
  const kp = String(v?.keyPrefix || "").trim().replace(/\/+$/, "");
  const mk = String(v?.manifestKey || "").trim();
  const fromManifest = mk.includes("/_manifests/") ? mk.split("/_manifests/")[0] : mk.replace(/\/?_bid_manifest\.jsonl$/i, "");
  const segs = (kp || fromManifest).replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
  return segs.length >= 3 ? segs[2] : "";
}

function formatUnreadFileBadge(name, details) {
  const clean = String(name || "").trim();
  if (isPlatformOutcome({ name: clean })) return "";
  if (!clean || !Array.isArray(details)) return clean;
  const m = details.find((d) => String(d?.name || "").trim() === clean);
  if (isPlatformOutcome(m)) return "";
  const prog = String(m?.reason || "").match(/\(\d+(?:\/\d+)?\s+pages?(?:\s+read)?\)/i);
  return prog ? `${clean} ${prog[0]}` : clean;
}

export function partialRecoveryHint(v) {
  if (!v || v.partial !== true) return "";
  const unreadFiles = Array.isArray(v.unreadFiles) ? v.unreadFiles : [];
  const rawDetails = Array.isArray(v.unreadDetails) ? v.unreadDetails : [];
  const visibleUnreadFiles = unreadFiles
    .map((name) => formatUnreadFileBadge(name, rawDetails))
    .filter(Boolean);
  const details = rawDetails.filter((detail) => !isPlatformOutcome(detail));
  const hasUnreadRows = unreadFiles.length > 0 || rawDetails.length > 0;
  if (hasUnreadRows && !visibleUnreadFiles.length && !details.length) return "";
  if (v.retryablePartial === true || details.some((d) => d?.retryable === true)) {
    return tr("Partial checkpoint saved — reprocess resumes remaining pages.");
  }
  if (details.some((d) => d?.outcome === "unsupported")) {
    return tr("Unsupported file format in package — export .xls, .skp, or .asm files to read them.");
  }
  return tr("Some files were not extracted — inspect Files for per-file status.");
}

function readFailedLine(v) {
  const rows = Array.isArray(v?.read_failed) ? v.read_failed : [];
  const parts = rows
    .filter((row) => row && typeof row.part === "string" && row.part)
    .map((row) => `${tr(row.part)} (${String(row.code || "unread")})`);
  if (!parts.length) return "";
  return tr("Read failed: {parts}.").replace("{parts}", parts.join(", "));
}

export function versionDisplayLabel(v) {
  const runId = String(v?.runId || "").trim();
  const bid = bidSlugFromVersionRow(v);
  if (isReviewPreviewRow(v)) {
    const details = Array.isArray(v?.unreadDetails) ? v.unreadDetails : [];
    const unreadFiles = Array.isArray(v?.unreadFiles) ? v.unreadFiles : [];
    const visibleUnreadFiles = unreadFiles
      .map((n) => formatUnreadFileBadge(n, details))
      .filter(Boolean);
    const names = visibleUnreadFiles.slice(0, 3);
    const hasUnreadRows = unreadFiles.length > 0 || details.length > 0;
    const hasNonPlatformRows =
      visibleUnreadFiles.length > 0 || details.some((detail) => !isPlatformOutcome(detail));
    const partial =
      v?.partial === true && (!hasUnreadRows || hasNonPlatformRows)
        ? ` · partial${names.length ? ` · ${names.join(", ")}` : ""}`
        : "";
    const base = `Unapproved review · ${bid || runId || "review"}${v?.olderBasis ? " · older basis" : ""}${partial}`;
    const line = String(v?.extractionLine || "").trim();
    const failed = readFailedLine(v);
    const withLine = line ? `${base} · ${line}` : base;
    return failed ? `${withLine} · ${failed}` : withLine;
  }
  if (v?.kind === "pulled") {
    const name = bid || "this bid";
    if (v.checkFinished === true) {
      const base = tr("Check finished · {bid}. The runtime publishes this version itself.").replace("{bid}", name);
      const line = String(v.extractionLine || "").trim();
      const withLine = line ? `${base} ${line}` : base;
      const failed = readFailedLine(v);
      return failed ? `${withLine} · ${failed}` : withLine;
    }
    const failed = readFailedLine(v);
    if (failed) return `${tr("Pulled · {bid}").replace("{bid}", name)} · ${failed}`;
    const check = pulledCheckLabel(v, name);
    if (check) return check;
    return `${tr("Pulled · {bid}").replace("{bid}", name)} · ${tr("Reading check status…")}`;
  }
  if (!isOpenableViewerManifest(v?.manifestKey, v)) return bid ? `Upload · ${bid}` : runId || "Upload receipt";
  return bid && runId ? `${bid} · ${runId}` : runId || bid || "Snapshot";
}

export function versionRowPrefix(row) {
  const explicit = String(row?.keyPrefix || "").trim().replace(/^\/+|\/+$/g, "");
  if (explicit) return processPrefixFromManifestKey(explicit, explicit);
  const key = String(row?.manifestKey || "");
  return key.includes("/_manifests/") || key.includes("/_dryrun/") || /_bid_manifest\.jsonl$/i.test(key)
    ? processPrefixFromManifestKey(key, "")
    : "";
}

export function sameBidFinishedLabel(versions, row) {
  const mine = versionRowPrefix(row);
  if (!mine) return "";
  let best = null;
  let bestTs = -Infinity;
  for (const item of Array.isArray(versions) ? versions : []) {
    if (!isOpenableViewerManifest(item?.manifestKey, item) || versionRowPrefix(item) !== mine) continue;
    const ts = Date.parse(String(item?.lastModified || "")) || 0;
    if (!best || ts >= bestTs) {
      best = item;
      bestTs = ts;
    }
  }
  return best ? versionDisplayLabel(best) : "";
}
