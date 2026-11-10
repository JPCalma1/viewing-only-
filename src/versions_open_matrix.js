/**
 * Open-button enabled state for a mixed Versions list.
 *
 * Flat `_legacy` manifests and `_dryrun` receipts keep an Open control.
 * It is disabled only when that row is the opened bid and the canvas already
 * has its geometry. bidContext changes update the buttons in place.
 */

import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { tr } from "./i18n.js";
import { bidContext } from "./state/stores.js";
import { hasOpenGeometry } from "./viewer_geometry_state.js";
import { isOpenableViewerManifest } from "./versions_openable.js";

function clean(value) {
  return String(value || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");
}

function norm(value) {
  return clean(value).toLowerCase();
}

export function normalizeVersionRow(row) {
  const src = row && typeof row === "object" ? row : {};
  const manifestKey = clean(src.manifestKey || src.manifest_key || src.manifest_url || src.manifestUrl);
  const keyPrefix = clean(src.keyPrefix || src.key_prefix || src.prefix);
  const runId = clean(src.runId || src.run_id);
  const next = { ...src, manifestKey, keyPrefix };
  if (runId) next.runId = runId;
  if (typeof next.openable !== "boolean") {
    if (isFlatLegacyManifest(next)) next.openable = true;
    else if (!src.manifestKey && src.manifest_key) next.openable = false;
  }
  return next;
}

export function isFlatLegacyManifest(row) {
  const prefix = clean(row?.keyPrefix);
  const key = clean(row?.manifestKey);
  return Boolean(
    prefix.endsWith("/_legacy") && key.endsWith(".json") && !key.split("/").includes("_dryrun"),
  );
}

export function isDryrunReceiptRow(row) {
  const prefix = clean(row?.keyPrefix);
  const key = clean(row?.manifestKey);
  if (key.includes("/_manifests/")) return false;
  return prefix.split("/").includes("_dryrun") || key.split("/").includes("_dryrun");
}

export function activeBidFromContext(ctx, urlManifest = "") {
  const c = ctx && typeof ctx === "object" ? ctx : {};
  return {
    prefix: clean(c.keyPrefix || c.key_prefix || c.prefix || c.spacesKeyPrefix),
    manifest: clean(c.manifest || c.manifestKey || c.manifest_url || c.manifestUrl || urlManifest),
  };
}

export function versionRowIsActive(row, active) {
  const prefix = norm(row?.keyPrefix);
  const manifest = norm(row?.manifestKey);
  const activePrefix = norm(active?.prefix);
  const activeManifest = norm(active?.manifest);
  if (
    activeManifest &&
    manifest &&
    (activeManifest === manifest || activeManifest.endsWith(`/${manifest}`))
  ) {
    return true;
  }
  return Boolean(activePrefix && prefix && activePrefix === prefix);
}

export function versionsOpenControlState(row, active, { hasGeometry = false } = {}) {
  const normalized = normalizeVersionRow(row);
  const evidence = Boolean(
    isOpenableViewerManifest(normalized.manifestKey, normalized) ||
      isFlatLegacyManifest(normalized) ||
      isDryrunReceiptRow(normalized),
  );
  const activeRow = evidence && versionRowIsActive(normalized, active);
  const label = !activeRow ? tr("Open") : hasGeometry ? tr("Loaded") : tr("Opened — no 3D");
  return {
    show: evidence,
    disabled: Boolean(!evidence || (activeRow && hasGeometry)),
    active: activeRow,
    label,
  };
}

function urlManifest() {
  try {
    return new URLSearchParams(window.location.search).get("manifest") || "";
  } catch {
    return "";
  }
}

function isMatrixLabel(btn) {
  const text = (btn.textContent || "").trim();
  return (
    btn.dataset.versionsOpenMatrix === "1" ||
    text === tr("Open") ||
    text === tr("Opened — no 3D") ||
    text === tr("Loaded")
  );
}

function primaryOpenButton(trEl) {
  return [...trEl.querySelectorAll("button")].find((btn) => {
    if (btn.dataset.versionsProcess === "1" || btn.dataset.versionsPullAgain === "1") return false;
    if (btn.dataset.versionsOpenMatrix === "1" || btn.dataset.versionsCurrentOpen === "1") return true;
    if (btn.dataset.versionsOpenBid) return !/new tab/i.test(btn.textContent || "");
    return false;
  });
}

/**
 * @param {ParentNode|null|undefined} tableBody
 * @param {object[]} rows
 * @param {object|null} ctx
 */
export function syncVersionsOpenMatrix(tableBody, rows, ctx) {
  if (!tableBody || typeof tableBody.querySelectorAll !== "function") return;
  const list = (Array.isArray(rows) ? rows : []).map(normalizeVersionRow);
  const active = activeBidFromContext(ctx, urlManifest());
  const geometry = hasOpenGeometry();
  const trs = [...tableBody.querySelectorAll("tr")];
  list.forEach((row, idx) => {
    const trEl = trs[idx];
    if (!trEl) return;
    if (row.keyPrefix) trEl.dataset.versionPrefix = row.keyPrefix;
    if (row.manifestKey) trEl.dataset.versionManifest = row.manifestKey;
    const state = versionsOpenControlState(row, active, { hasGeometry: geometry });
    let btn = primaryOpenButton(trEl);
    const matrixRow = isFlatLegacyManifest(row) || isDryrunReceiptRow(row);
    if (!btn && matrixRow && state.show) {
      const doc = trEl.ownerDocument;
      btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "versions-load-btn";
      btn.dataset.versionsOpenMatrix = "1";
      btn.title = tr("Each bid opens its own version. Use Open on that row.");
      (trEl.querySelector("td:last-child") || trEl).appendChild(btn);
    }
    if (!btn || !isMatrixLabel(btn)) return;
    if (state.active) {
      btn.dataset.versionsCurrentOpen = "1";
      btn.textContent = state.label;
      btn.disabled = state.disabled;
      return;
    }
    if (btn.dataset.versionsCurrentOpen === "1") {
      delete btn.dataset.versionsCurrentOpen;
      btn.textContent = tr("Open");
      btn.disabled = false;
      return;
    }
    if (btn.dataset.versionsOpenMatrix === "1") {
      btn.textContent = tr("Open");
      btn.disabled = false;
    }
  });
}

/**
 * Keep Open buttons aligned with bidContext and canvas geometry.
 * @param {{ tableBody: ParentNode, getRows: () => object[] }} opts
 */
export function bindVersionsOpenMatrix({ tableBody, getRows }) {
  const sync = () => syncVersionsOpenMatrix(tableBody, getRows?.() || [], bidContext.get());
  const unsubCtx = bidContext.subscribe(sync);
  const unsubGeo = eventBus.subscribe(TOPICS.VIEWER_GEOMETRY_CHANGED, sync);
  return {
    sync,
    dispose() {
      unsubCtx();
      unsubGeo();
    },
  };
}
