/**
 * A Return pack read outside Luxon still lists what was approved and what
 * was withdrawn or left unresolved.
 */

import { tr } from "./i18n.js";
import { installSeamStatusStyles } from "./seam_status_styles.js";

function text(value) {
  return String(value == null ? "" : value).trim();
}

function approvedItem(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const sku = text(src.vendor_sku || src.vendorSku || src.sku);
  return {
    place: text(src.place),
    mark: text(src.mark),
    source_file: text(src.source_file || src.sourceFile),
    revision_sha: text(src.revision_sha || src.revisionSha || src.sha256),
    qty: text(src.qty),
    unit: text(src.unit),
    vendor_sku: sku || "none",
  };
}

function exceptionItem(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const status = text(src.status).toLowerCase();
  return {
    place: text(src.place),
    mark: text(src.mark),
    source_file: text(src.source_file || src.sourceFile),
    reason: text(src.reason),
    status: status === "withdrawn" ? "withdrawn" : "unresolved",
  };
}

export function returnPackManifest(pack) {
  const src = pack && typeof pack === "object" ? pack : {};
  const approved = (Array.isArray(src.approved_items) ? src.approved_items : []).map(approvedItem);
  const unresolved = (Array.isArray(src.unresolved_exceptions) ? src.unresolved_exceptions : []).map(exceptionItem);
  return { approved, unresolved_exceptions: unresolved };
}

function lineOf(item) {
  return [item.place, item.mark, item.source_file, item.revision_sha, [item.qty, item.unit].filter(Boolean).join(" "), item.vendor_sku === "none" ? tr("none") : item.vendor_sku]
    .filter((bit) => bit !== "")
    .join(" · ");
}

export function paintReturnPackManifest(host, pack, doc = host?.ownerDocument || document) {
  if (!host || !doc) return null;
  installSeamStatusStyles(doc);
  const manifest = returnPackManifest(pack);
  host.replaceChildren();
  host.dataset.returnPackManifest = "1";
  host.dataset.returnPackApproved = String(manifest.approved.length);
  host.dataset.returnPackUnresolved = String(manifest.unresolved_exceptions.length);
  if (!manifest.approved.length && !manifest.unresolved_exceptions.length) return host;
  const approvedTitle = doc.createElement("p");
  approvedTitle.dataset.returnPackApprovedTitle = "1";
  approvedTitle.textContent = tr("Approved in this Return pack");
  host.appendChild(approvedTitle);
  for (const item of manifest.approved) {
    const row = doc.createElement("div");
    row.dataset.returnPackApprovedItem = "1";
    row.dataset.returnPackMark = item.mark;
    row.dataset.returnPackSku = item.vendor_sku;
    row.textContent = lineOf(item);
    host.appendChild(row);
  }
  const openTitle = doc.createElement("p");
  openTitle.dataset.returnPackUnresolvedTitle = "1";
  openTitle.textContent = tr("Unresolved or withdrawn");
  host.appendChild(openTitle);
  for (const item of manifest.unresolved_exceptions) {
    const row = doc.createElement("div");
    row.dataset.returnPackUnresolvedItem = "1";
    row.dataset.returnPackStatus = item.status;
    row.textContent = [item.place, item.mark, item.reason, item.status].filter(Boolean).join(" · ");
    host.appendChild(row);
  }
  return host;
}
