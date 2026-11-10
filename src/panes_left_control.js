/**
 * Three-pane layout, Sprint 6 — Left pane Deterministic Control surface (THREE_PANE_LAYOUT.md §17).
 *
 * Lazy-loaded by `panes_left.js`. Renders the active snapshot badge (`computeRunId`), real ingested
 * source counts (`PDF · STEP · DWG · BOQ`), and `Form · Formless · Fix` modality filter pills above
 * `More` and `Help & Organization Manual`. Never grows `spine_shell.js` or `main.js`, never invents
 * zero counts when a snapshot has not been opened.
 */
import { atom } from "nanostores";
import { subscribeAuthSession } from "./credential_session.js";
import {
  normalizeFffLens,
  resetActiveFffLens,
  setActiveFffLens,
  subscribeFffLens,
} from "./fff_isolation_lens.js";
import { tr } from "./i18n.js";
import { evidenceAppliesToBid, readSnapshotEvidence } from "./snapshot_evidence.js";
import { releaseForeignSnapshot, watchForeignSnapshot } from "./stale_bid_snapshot.js";
import { bidContext } from "./state/stores.js";
import { S } from "./viewer_main_state.js";

export const PANES_LEFT_CONTROL_ATTR = "data-panes-left-control";
export const PANES_MODALITIES = Object.freeze(["all", "Form", "Formless", "Fix"]);
export const PANES_SOURCES = Object.freeze(["all", "pdf", "step", "dwg", "boq"]);

export const panesLeftScope = atom({
  modality: "all",
  source: "all",
  place: "all",
  sheet: "all",
});

const LENS_TO_PANES_MODALITY = Object.freeze({
  all: "all",
  form: "Form",
  formless: "Formless",
  fix: "Fix",
});

/** Inbound lens picks must not echo back into `setActiveFffLens`. */
let _applyingLens = false;
let _lensUnsub = () => {};

function onFffLensChanged(payload) {
  if (!payload || payload.source === "panes_left") return;
  const modality = LENS_TO_PANES_MODALITY[normalizeFffLens(payload.lens)] || "all";
  const cur = panesLeftScope.get() || { modality: "all", source: "all", place: "all", sheet: "all" };
  if (cur.modality === modality) return;
  const doc = typeof document !== "undefined" ? document : null;
  _applyingLens = true;
  try {
    setPanesLeftScope({ modality }, doc);
  } finally {
    _applyingLens = false;
  }
}

/** Re-arm after `event_bus.clear()` (tests). A live handler is replaced, not stacked. */
function bindPanesLeftLensBridge() {
  _lensUnsub();
  _lensUnsub = subscribeFffLens(onFffLensChanged);
}

export function resetPanesLeftScope(doc = typeof document !== "undefined" ? document : null) {
  bindPanesLeftLensBridge();
  panesLeftScope.set({ modality: "all", source: "all", place: "all", sheet: "all" });
  resetActiveFffLens();
  const ds = doc?.documentElement?.dataset;
  if (ds) {
    delete ds.panesModality;
    delete ds.panesSource;
    delete ds.panesPlace;
    delete ds.panesSheet;
  }
}

subscribeAuthSession((ev) => {
  if (ev?.type === "logout") resetPanesLeftScope();
});

export function setPanesLeftScope(patch = {}, doc = typeof document !== "undefined" ? document : null) {
  if (!_applyingLens) bindPanesLeftLensBridge();
  const prev = panesLeftScope.get() || { modality: "all", source: "all", place: "all", sheet: "all" };
  const modality =
    patch.modality !== undefined && PANES_MODALITIES.includes(String(patch.modality))
      ? String(patch.modality)
      : prev.modality;
  const source =
    patch.source !== undefined && PANES_SOURCES.includes(String(patch.source))
      ? String(patch.source)
      : prev.source;
  const place = _scopeId(patch.place, prev.place);
  const sheet = _scopeId(patch.sheet, prev.sheet);
  const next = { modality, source, place, sheet };
  panesLeftScope.set(next);
  const ds = doc?.documentElement?.dataset;
  if (ds) {
    for (const [k, v] of [
      ["panesModality", modality],
      ["panesSource", source],
      ["panesPlace", place],
      ["panesSheet", sheet],
    ]) {
      if (v && v !== "all") ds[k] = v;
      else delete ds[k];
    }
  }
  const win = doc?.defaultView || (typeof window !== "undefined" ? window : null);
  try {
    win?.eventBus?.publish?.("panes:scope_changed", next);
  } catch {
    /* best-effort bus notification */
  }
  if (patch.modality !== undefined && !_applyingLens) {
    setActiveFffLens(modality, { source: "panes_left" });
  }
  return next;
}

bindPanesLeftLensBridge();

function _scopeId(value, prev = "all") {
  if (value === undefined) return prev || "all";
  const s = String(value).trim();
  return s && s !== "all" ? s : "all";
}

/** Authored spatial places only. A BOQ room is not a place. */
function _authoredPlaceNodes(m) {
  const s = m?.viewer?.volumes?.nodes || m?.volumes?.nodes || m?.viewer?.places;
  return Array.isArray(s) ? s : [];
}

/** Authored drawing sheets only. A BOQ room is not a sheet. */
function _authoredSheetNodes(m) {
  const s = m?.viewer?.sheets || m?.sheets || m?.pdfReconstruction?.sheets;
  return Array.isArray(s) ? s : [];
}

function _idLabelList(nodes, idKeys) {
  const out = [];
  const seen = new Set();
  for (const node of Array.isArray(nodes) ? nodes : []) {
    let id = "";
    let label = "";
    if (typeof node === "string") {
      id = node.trim();
      label = id;
    } else if (node && typeof node === "object") {
      for (const key of idKeys) {
        const raw = node[key];
        if (raw != null && String(raw).trim()) {
          id = String(raw).trim();
          break;
        }
      }
      label = String(node.label ?? node.name ?? node.title ?? id).trim() || id;
    }
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label });
  }
  return out;
}

function _asOfOf(manifest) {
  if (!manifest || typeof manifest !== "object") return "";
  const viewer = manifest.viewer && typeof manifest.viewer === "object" ? manifest.viewer : null;
  const validation = manifest.validation && typeof manifest.validation === "object" ? manifest.validation : null;
  return String(manifest.asOf || viewer?.asOf || validation?.asOf || "").trim();
}

function _countNum(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function _dwgCountFromWarnings(warnings, validation) {
  const explicit = _countNum(validation?.dwgFileCount ?? validation?.dwgCount);
  if (explicit !== null) return explicit;
  for (const w of Array.isArray(warnings) ? warnings : []) {
    const s = String(w || "");
    if (!/dwg/i.test(s)) continue;
    const m = s.match(/\((\d+)\s*files?\)/i) || s.match(/\b(\d+)\s+dwg/i);
    if (m) return Number(m[1]);
  }
  return null;
}

/**
 * Extract the active snapshot badge (`computeRunId`) and real ingested source counts (`PDF · STEP · DWG · BOQ`)
 * from `manifest` and `ctx` without inventing zeros when no snapshot is loaded.
 */
export function readLeftControlSnapshot(manifest = S.manifestData, ctx = bidContext.get()) {
  const hasManifest = Boolean(manifest && typeof manifest === "object");
  const ev = hasManifest ? readSnapshotEvidence(manifest) : null;
  const computeRunId = String(
    ev?.identity?.computeRunId ||
      manifest?.computeRunId ||
      ctx?.computeRunId ||
      ctx?.runId ||
      "",
  ).trim();
  if (!hasManifest && !computeRunId) {
    return {
      present: false,
      computeRunId: "",
      badgeText: tr("No snapshot open"),
      sources: [],
      places: [],
      sheets: [],
      asOf: "",
      basisState: "",
      basisText: "",
    };
  }
  const v = manifest?.validation && typeof manifest.validation === "object" ? manifest.validation : null;
  const ownerFiles = Array.isArray(manifest?.viewer?.ownerGltf?.files) ? manifest.viewer.ownerGltf.files : null;
  const pdfCount =
    v && (v.documentControlRowCount != null || v.pdfPageIndexRowCount != null)
      ? _countNum(v.documentControlRowCount) || _countNum(v.pdfPageIndexRowCount)
      : ev?.hasValidation
        ? ev.documentControlRows || ev.pdfPageRows
        : null;
  const stepCount =
    ownerFiles != null
      ? ownerFiles.length
      : v && v.ifcInventoryRowCount != null
        ? _countNum(v.ifcInventoryRowCount)
        : ev?.geometryUrls?.length
          ? ev.geometryUrls.length
          : null;
  const dwgCount = _dwgCountFromWarnings(ev?.warnings || v?.warnings, v);
  const boqCount =
    v && v.boqLineCount != null
      ? _countNum(v.boqLineCount)
      : ev?.hasValidation
        ? ev.boqLines
        : null;

  const sources = [
    ["pdf", "PDF", pdfCount],
    ["step", "STEP", stepCount],
    ["dwg", "DWG", dwgCount],
    ["boq", "BOQ", boqCount],
  ]
    .filter(([, , c]) => c !== null)
    .map(([key, label, count]) => ({ key, label, count }));

  const hasBid = Boolean(ctx && (ctx.prefix || ctx.keyPrefix || ctx.spacesKeyPrefix || ctx.bid));
  const mismatch = ev && ctx && hasBid && !evidenceAppliesToBid(ev, ctx);
  const newer =
    manifest?.newerSnapshot === true ||
    manifest?.viewer?.newerSnapshot === true ||
    ctx?.newerSnapshot === true;
  const basisState = mismatch ? "mismatch" : newer ? "newer_available" : "aligned";
  const basisText = tr(
    mismatch
      ? "Snapshot belongs to another bid"
      : newer
        ? "Newer snapshot available"
        : "Basis aligned",
  );

  return {
    present: true,
    computeRunId,
    badgeText: computeRunId ? `${tr("Snapshot")} · ${computeRunId}` : tr("Snapshot loaded"),
    sources,
    places: _idLabelList(_authoredPlaceNodes(manifest), ["id", "placeId", "volumeId"]),
    sheets: _idLabelList(_authoredSheetNodes(manifest), ["id", "sheetId", "number", "code"]),
    asOf: _asOfOf(manifest),
    basisState,
    basisText,
  };
}

/**
 * Mount the Deterministic Control surface inside the left pane section above `More` and `Help`.
 * @param {HTMLElement} section
 * @param {{ document?: Document }} [opts]
 * @returns {HTMLElement|null}
 */
export function mountPanesLeftControl(section, opts = {}) {
  const doc = opts.document || section?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!section || !doc) return null;
  const existing = section.querySelector(`[${PANES_LEFT_CONTROL_ATTR}]`);
  if (existing) return existing;

  const host = doc.createElement("div");
  host.setAttribute(PANES_LEFT_CONTROL_ATTR, "");

  const badge = doc.createElement("div");
  badge.dataset.panesSnapshotBadge = "";

  const basisEl = doc.createElement("div");
  basisEl.dataset.panesBasisState = "";

  const sourcesEl = doc.createElement("div");
  sourcesEl.dataset.panesSourceCounts = "";

  const modalitiesEl = doc.createElement("div");
  modalitiesEl.dataset.panesModalityPills = "";
  modalitiesEl.setAttribute("role", "group");
  modalitiesEl.setAttribute("aria-label", tr("Modality filter"));

  const QUIET = "luxon-pathway-btn luxon-pathway-btn--quiet";
  const mkBtn = (attr, val, text, onClick) => {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = QUIET;
    b.dataset[attr] = val;
    b.textContent = text;
    b.addEventListener("click", onClick);
    return b;
  };

  for (const mod of PANES_MODALITIES) {
    modalitiesEl.appendChild(
      mkBtn("panesModalityPill", mod, mod === "all" ? tr("All FFF") : tr(mod), () => {
        const cur = panesLeftScope.get();
        setPanesLeftScope({ modality: mod === "all" || cur.modality === mod ? "all" : mod }, doc);
      }),
    );
  }

  let lastSourcesSig = "";
  let placesEl = null;
  let lastPlaceSig = "";
  let sheetsEl = null;
  let lastSheetSig = "";

  const paint = () => {
    releaseForeignSnapshot();
    const snap = readLeftControlSnapshot(S.manifestData, bidContext.get());
    const scope = panesLeftScope.get() || { modality: "all", source: "all", place: "all", sheet: "all" };
    badge.textContent = snap.badgeText;
    basisEl.dataset.panesBasisState = snap.basisState || "";
    basisEl.textContent = snap.basisText || "";
    basisEl.hidden = !snap.basisText;

    const sig = snap.present ? snap.sources.map((s) => `${s.key}:${s.count}`).join("|") : "__absent__";
    if (sig !== lastSourcesSig) {
      lastSourcesSig = sig;
      sourcesEl.replaceChildren();
      if (!snap.present || !snap.sources.length) {
        const unread = doc.createElement("span");
        unread.dataset.panesSourcesUnread = "";
        unread.textContent = snap.present ? tr("Source counts not read") : tr("Open a snapshot to read source counts");
        sourcesEl.appendChild(unread);
      } else {
        for (const s of snap.sources) {
          sourcesEl.appendChild(
            mkBtn("panesSourcePill", s.key, `${s.label} ${s.count}`, () => {
              const cur = panesLeftScope.get();
              setPanesLeftScope({ source: cur.source === s.key ? "all" : s.key }, doc);
            }),
          );
        }
      }
    }

    for (const [el, sel, attr, val] of [
      [sourcesEl, "[data-panes-source-pill]", "panesSourcePill", scope.source],
      [modalitiesEl, "[data-panes-modality-pill]", "panesModalityPill", scope.modality],
    ]) {
      for (const btn of el.querySelectorAll(sel)) {
        btn.setAttribute("aria-pressed", val === btn.dataset[attr] ? "true" : "false");
      }
    }

    const syncGroup = (items, lastSig, curEl, groupAttr, pillAttr, pillSel, ariaLabel, allLabel, field, anchor) => {
      const list = Array.isArray(items) ? items : [];
      const sigStr = list.map((p) => `${p.id}\t${p.label}`).join("|") || "__none__";
      let nextEl = curEl;
      if (sigStr !== lastSig) {
        nextEl?.remove();
        nextEl = null;
        if (list.length) {
          nextEl = doc.createElement("div");
          nextEl.dataset[groupAttr] = "";
          nextEl.setAttribute("role", "group");
          nextEl.setAttribute("aria-label", tr(ariaLabel));
          nextEl.appendChild(mkBtn(pillAttr, "all", tr(allLabel), () => setPanesLeftScope({ [field]: "all" }, doc)));
          for (const item of list) {
            nextEl.appendChild(
              mkBtn(pillAttr, item.id, item.label || item.id, () => {
                const cur = panesLeftScope.get();
                setPanesLeftScope({ [field]: cur?.[field] === item.id ? "all" : item.id }, doc);
              }),
            );
          }
          anchor.insertAdjacentElement("afterend", nextEl);
        }
      }
      if (nextEl) {
        const activeVal = scope[field] || "all";
        for (const btn of nextEl.querySelectorAll(pillSel)) {
          btn.setAttribute("aria-pressed", btn.dataset[pillAttr] === activeVal ? "true" : "false");
        }
      }
      return [sigStr, nextEl];
    };

    [lastPlaceSig, placesEl] = syncGroup(
      snap.places,
      lastPlaceSig,
      placesEl,
      "panesPlacePills",
      "panesPlacePill",
      "[data-panes-place-pill]",
      "Place filter",
      "All places",
      "place",
      modalitiesEl,
    );
    [lastSheetSig, sheetsEl] = syncGroup(
      snap.sheets,
      lastSheetSig,
      sheetsEl,
      "panesSheetPills",
      "panesSheetPill",
      "[data-panes-sheet-pill]",
      "Sheet filter",
      "All sheets",
      "sheet",
      placesEl || modalitiesEl,
    );
  };

  host.append(badge, basisEl, sourcesEl, modalitiesEl);

  const moreBtn = section.querySelector("[data-panes-more]");
  if (moreBtn) section.insertBefore(host, moreBtn);
  else section.appendChild(host);

  paint();
  bidContext.subscribe(paint);
  panesLeftScope.subscribe(paint);
  watchForeignSnapshot(paint);
  return host;
}
