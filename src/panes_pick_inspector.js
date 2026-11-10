/**
 * Phase 14 / Phase 24 S3 — six-layer reading of one picked xeokit object.
 *
 * Look-only. The middle strip names FFF and place, the sheet and the mark's
 * plan-tag box, the BOQ line, the component family and its vendor fit, the
 * decision state, and the next door. It never approves and never invents a
 * quantity; a layer the bid does not carry reads honest-empty.
 */
import { fetchWithDeadline } from "./fetch_deadline.js";
import { normalizeFffLens } from "./fff_isolation_lens.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { pinToGlmCopilot } from "./panes_glm_context.js";
import { tr } from "./i18n.js";
import { readPickIdentity, pickDecisionReading, paintPickDecisions } from "./panes_pick_identity.js";
import { paintIfcProperties } from "./pick_ifc_properties.js";
import { pathwayButton } from "./pathway_button.js";
import { loadWhereFrom, paintWhereFrom, whereFromEnabled } from "./scene/where_from_chain.js";
import { vendorRequirementComparison } from "./vendor_requirement_comparison.js";

/**
 * NS-12-b. The static viewer does not read LUXON_PICK_CITE_GAP.
 * The citation line is off unless the page opts in: ?cite_gap=1,
 * localStorage luxon.pick_cite_gap = "1", or window.__LUXON_PICK_CITE_GAP.
 * Off keeps the pick face this file painted before the line existed.
 */
const CITE_ON = new Set(["1", "true", "yes", "on"]);
export const PICK_CITE_GAP_STORAGE_KEY = "luxon.pick_cite_gap";
const CITE_FILE = ["source_file", "source_workbook", "file", "rel_path", "workbook"];
const CITE_SHEET = ["source_sheet", "sheet_name", "sheet", "sheetId"];
const CITE_PAGE = ["page", "page_number", "pageNumber", "pdfPage"];

function citeFlagOn(raw) {
  return CITE_ON.has(String(raw ?? "").trim().toLowerCase());
}

function pickCiteGapEnabled() {
  try {
    if (typeof window === "undefined") return false;
    if (citeFlagOn(window.__LUXON_PICK_CITE_GAP)) return true;
    const params = new URLSearchParams(window.location?.search || "");
    if (citeFlagOn(params.get("cite_gap"))) return true;
    return citeFlagOn(window.localStorage?.getItem(PICK_CITE_GAP_STORAGE_KEY));
  } catch {
    return false;
  }
}

function citeText(row, keys) {
  if (!row || typeof row !== "object") return "";
  for (const key of keys) {
    const raw = row[key];
    if (raw == null || raw === "") continue;
    const text = String(raw).trim();
    if (text && text !== "0") return text;
  }
  return "";
}

/** File and page already on the value or its payload. A BOQ id is not a source. */
function pickValueCite(value) {
  const bags = [];
  if (value && typeof value === "object") {
    bags.push(value);
    if (value.payload && typeof value.payload === "object") bags.push(value.payload);
  }
  let file = "";
  let sheet = "";
  let page = "";
  for (const bag of bags) {
    if (!file) file = citeText(bag, CITE_FILE);
    if (!sheet) sheet = citeText(bag, CITE_SHEET);
    if (!page) page = citeText(bag, CITE_PAGE);
  }
  return { file, sheet, page, cited: Boolean(file && page) };
}

function citeLine(doc, cite) {
  const el = doc.createElement("div");
  el.setAttribute("data-pick-cite", cite?.cited ? "cited" : "none");
  if (cite?.cited) {
    el.textContent = [cite.file, cite.sheet, cite.page].filter(Boolean).join(" · ");
    return el;
  }
  const name = doc.createElement("span");
  name.textContent = tr("no source cited");
  el.append(name, pathwayButton("Re-Process", { id: "versions" }, { quiet: true, document: doc }));
  return el;
}

const ID_KEYS = [
  "entityId",
  "entity_id",
  "objectId",
  "object_id",
  "ifc_global_id",
  "ifcGlobalId",
  "globalId",
  "GlobalId",
  "mark",
  "id",
];

function clean(value) {
  return String(value ?? "").trim();
}

function pickId(pickOrId) {
  if (typeof pickOrId === "string" || typeof pickOrId === "number") return clean(pickOrId);
  if (!pickOrId || typeof pickOrId !== "object") return "";
  for (const key of ID_KEYS) {
    const token = clean(pickOrId[key]);
    if (token) return token;
  }
  return "";
}

function idsOf(row) {
  if (!row || typeof row !== "object") return [];
  const out = [];
  for (const key of ID_KEYS.filter((key) => key !== "mark")) {
    const token = clean(row[key]);
    if (token && !out.includes(token)) out.push(token);
  }
  for (const key of ["objectIds", "entityIds", "ifcGlobalIds"]) {
    if (!Array.isArray(row[key])) continue;
    for (const id of row[key]) {
      const token = clean(id);
      if (token && !out.includes(token)) out.push(token);
    }
  }
  return out;
}

function modalityLabel(row) {
  const raw = row?.modality || row?.dfma_modality || row?.dfmaModality || row?.fff || "";
  const lens = normalizeFffLens(raw);
  if (lens === "form") return "Form";
  if (lens === "formless") return "Formless";
  if (lens === "fix") return "Fix";
  return "";
}

function recordBuckets(manifest, dfma, rcd) {
  const viewer = manifest?.viewer && typeof manifest.viewer === "object" ? manifest.viewer : {};
  return [
    ["rows", dfma?.masterlist?.rows],
    ["rows", dfma?.rows],
    ["rows", viewer.masterlist?.rows],
    ["rows", viewer.components],
    ["rows", viewer.assemblies],
    ["rows", viewer.boq],
    ["rows", viewer.boqLines],
    ["rows", manifest?.boq],
    ["rows", rcd?.rows],
    ["rows", viewer.rcd?.rows],
    ["rows", dfma?.fixUnready],
    ["rows", dfma?.bankedAssemblies],
    ["rows", dfma?.vendorWants],
    ["rows", dfma?.osmItems],
    ["rows", dfma?.deliverables],
    ["revision_stale", dfma?.revisionStale],
    ["revision_stale", viewer.revisionStale],
    ["revision_stale", manifest?.revisionStale],
    ["revision_stale", rcd?.revisionStale],
  ];
}

function findRecord(entityId, manifest, dfma, rcd) {
  if (!entityId) return { row: null, bucket: "" };
  const candidates = new Map();
  for (const [bucket, list] of recordBuckets(manifest, dfma, rcd)) {
    if (!Array.isArray(list)) continue;
    for (const row of list) {
      if (row && typeof row === "object" && idsOf(row).includes(entityId)) candidates.set(row, bucket);
    }
  }
  if (candidates.size !== 1) return { row: null, bucket: "" };
  const [[row, bucket]] = candidates;
  return { row, bucket };
}

function authoredPlace(manifest, entityId) {
  const viewer = manifest?.viewer && typeof manifest.viewer === "object" ? manifest.viewer : {};
  const nodes = [];
  if (Array.isArray(viewer.volumes?.nodes)) nodes.push(...viewer.volumes.nodes);
  if (Array.isArray(manifest?.volumes?.nodes)) nodes.push(...manifest.volumes.nodes);
  if (Array.isArray(viewer.places)) nodes.push(...viewer.places);
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    if (!idsOf(node).includes(entityId)) continue;
    return clean(node.id ?? node.placeId ?? node.volumeId ?? node.label ?? node.name);
  }
  return "";
}

function authoredSheet(manifest, entityId) {
  const viewer = manifest?.viewer && typeof manifest.viewer === "object" ? manifest.viewer : {};
  const sheets = Array.isArray(viewer.sheets)
    ? viewer.sheets
    : Array.isArray(manifest?.sheets)
      ? manifest.sheets
      : Array.isArray(manifest?.pdfReconstruction?.sheets)
        ? manifest.pdfReconstruction.sheets
        : [];
  for (const node of sheets) {
    if (!node || typeof node !== "object" || !idsOf(node).includes(entityId)) continue;
    return {
      sheet: clean(node.id ?? node.sheetId ?? node.label ?? node.name),
      page: clean(node.page ?? node.pageNumber),
    };
  }
  return { sheet: "", page: "" };
}

const FAMILY_STATES = new Set(["draft", "approved"]);

/** Lowercased family key — mirrors openclaw component_family_contract KEY_FIELDS. */
function rowFamilyKey(row) {
  const modality = normalizeFffLens(
    row?.modality || row?.dfma_modality || row?.dfmaModality || row?.fff,
  );
  const spec = row?.spec_template ?? row?.specTemplate;
  const template =
    spec && typeof spec === "object"
      ? clean(spec.pattern_id || spec.template || spec.description_template || spec.name)
      : clean(spec);
  return [
    modality === "all" ? "" : modality,
    clean(row?.pattern_id || row?.patternId),
    clean(row?.section_profile || row?.sectionProfile || row?.section),
    template,
  ]
    .map((part) => part.toLowerCase())
    .join("|");
}

function findFamily(row, families) {
  const refId = clean(
    row?.family_ref?.family_id || row?.familyRef?.family_id || row?.family_id,
  );
  const list = Array.isArray(families) ? families : [];
  if (refId) {
    const hit = list.find((record) => clean(record?.family_id) === refId);
    return hit || { family_id: refId, state: "", label: "", vendor_fit: null };
  }
  const key = rowFamilyKey(row);
  if (!key.replaceAll("|", "")) return null;
  return (
    list.find(
      (record) =>
        Array.isArray(record?.key) &&
        record.key.map((part) => clean(part).toLowerCase()).join("|") === key,
    ) || null
  );
}

function markBoxLayer(tagPlace) {
  const status = clean(tagPlace?.status).toLowerCase();
  if (status === "located") {
    const placement = tagPlace?.placement && typeof tagPlace.placement === "object" ? tagPlace.placement : {};
    return {
      status: "located",
      box: clean(placement.box),
      sheetNumber: clean(placement.sheetNumber),
      imageUrl: clean(placement.sheetImageUrl),
    };
  }
  if (status === "ambiguous") {
    return { status: "ambiguous", count: Number(tagPlace?.count) || 0 };
  }
  if (status === "unplaced") return { status: "unplaced" };
  return { status: "unread" };
}

/**
 * @param {string|object|null} pickOrId
 * @param {{ manifest?: object|null, dfma?: object|null, rcd?: object|null }} [sources]
 */
export function reconcilePickedEntity(pickOrId, sources = {}) {
  const manifest = sources?.manifest && typeof sources.manifest === "object" ? sources.manifest : null;
  const dfma = sources?.dfma && typeof sources.dfma === "object" ? sources.dfma : null;
  const rcd = sources?.rcd && typeof sources.rcd === "object" ? sources.rcd : null;
  const entityId = pickId(pickOrId);
  const identity = sources?.detail?.identity;
  const match = findRecord(entityId, manifest, dfma, rcd);
  const row = identity && identity.status !== "resolved" ? null : match.row;
  const mark = clean(identity?.component?.mark || row?.mark || (pickOrId && typeof pickOrId === "object" ? pickOrId.mark : ""));
  const place = clean(row?.place || row?.volume || row?.volumeId) || (row ? authoredPlace(manifest, entityId) : "");
  const sheetNode = row ? authoredSheet(manifest, entityId) : { sheet: "", page: "" };
  const sheet = clean(row?.sheet || row?.sheetId) || sheetNode.sheet;
  const page = clean(row?.page ?? row?.pageNumber ?? row?.pdfPage) || sheetNode.page;
  const boqLineId = clean(row?.boq_line_id || row?.boqLineId);
  const boq = { boq_line_id: boqLineId, unjoined: !boqLineId };
  if (boqLineId) {
    if (row?.qty != null && row.qty !== "") boq.qty = Number(row.qty);
    if (clean(row?.unit)) boq.unit = clean(row.unit);
    const rate = row?.unit_rate ?? row?.unitRate;
    if (rate != null && rate !== "") boq.unit_rate = Number(rate);
  }
  const comparison = row ? vendorRequirementComparison(row) : null;
  const detail = sources?.detail && typeof sources.detail === "object" ? sources.detail : null;
  // NS-11 round 1 (11-09 audit B5): the pick's component binding from the open
  // snapshot's identity map (fetchPickedEntityDetail). Null when the opt-in is off
  // or the snapshot carries no identity map — the inspector then paints no row.
  const binding = detail?.pickBinding && typeof detail.pickBinding === "object" ? detail.pickBinding : null;
  const component = binding
    ? { key: clean(binding.component_key), bound: !binding.unmapped, reason: clean(binding.reason) }
    : null;
  const family = row ? findFamily(row, detail?.families) : null;
  const refFit = row?.family_ref?.fit && typeof row.family_ref.fit === "object" ? row.family_ref.fit : null;
  const readings = Array.isArray(family?.vendor_fit?.readings) ? family.vendor_fit.readings : [];
  const sheetBox = {
    sheet,
    page,
    unread: !sheet && !page,
    markBox: markBoxLayer(identity ? null : detail?.tagPlace),
  };
  const familyId = clean(family?.family_id);
  const state = FAMILY_STATES.has(clean(family?.state).toLowerCase())
    ? clean(family.state).toLowerCase()
    : "";
  const verdict = comparison?.verdict || refFit?.verdict || "";
  const found = Boolean(row) || identity?.status === "resolved";
  const out = {
    ifc: pickOrId && typeof pickOrId === "object" && Array.isArray(pickOrId.ifcProperties) ? pickOrId.ifcProperties : null, // J10
    found,
    entityId,
    mark,
    layers: {
      component,
      fff: { modality: modalityLabel(identity?.component?.modality ? identity.component : row), place, volume: clean(row?.volume) || place },
      sheetBox,
      drawing: sheetBox,
      boq,
      familyVendor: {
        familyId,
        state,
        label: clean(family?.label),
        vendorFitCount: familyId ? readings.length : null,
        verdict: verdict || "envelope unread",
        unread: !familyId && !verdict,
      },
      vendor: { verdict: comparison?.verdict || refFit?.verdict || "envelope unread" },
      decision: pickDecisionReading(detail?.identity),
      next: found
        ? {
            panelId: "decision_space",
            label: "Decision Space",
            reason: familyId && state === "draft" ? "promote family" : "",
            unread: false,
          }
        : { panelId: "", label: "", reason: "", unread: true },
    },
  };
  if (pickCiteGapEnabled()) out.cite = pickValueCite(row);
  return out;
}

const _familyReads = new Map();

async function _familiesForPrefix(prefix, ctx) {
  if (_familyReads.has(prefix)) return _familyReads.get(prefix);
  const job = (async () => {
    try {
      const url = ctx.urlFor(`/v1/component-families/${encodeURIComponent(prefix)}`);
      if (!url) return [];
      const res = await ctx.fetchImpl(url, {
        mode: "cors",
        cache: "no-store",
        headers: { Authorization: ctx.auth.authorization },
      });
      if (!res?.ok) return [];
      const body = await res.json();
      return Array.isArray(body?.families) ? body.families : [];
    } catch {
      return [];
    }
  })();
  _familyReads.set(prefix, job);
  return job;
}

/** Tests clear the per-prefix family cache so one file does not leak into the next. */
export function resetPickedEntityDetailForTests() {
  _familyReads.clear();
}

/** NS-11: bind a pick to its component through the run's identity map (loaded lazily). */
export async function resolvePickComponentKey(pickOrId, manifest, sceneObjectIds = []) {
  const { buildEntityIndex, keyForPick } = await import("./scene/entity_map.js");
  return keyForPick(buildEntityIndex(manifest, sceneObjectIds), pickOrId);
}

/**
 * One-shot detail read for a pick: the mark's plan-tag place and the bid's
 * component families. Never polls; failures read honest-empty.
 * @param {{ prefix?: string, mark?: string }} req
 * @param {object} [opts] injected seams for tests
 */
export async function fetchPickedEntityDetail(req = {}, opts = {}) {
  const out = { tagPlace: null, families: [] };
  if (req?.manifest?.component_identity) {
    out.pickBinding = await resolvePickComponentKey(req, req.manifest, req.sceneObjectIds);
  }
  const prefix = clean(req?.prefix);
  let mark = clean(req?.mark);
  if (!prefix) return out;
  const resolveAuth = opts.resolveGatewayAuth || resolveGatewayAuth;
  const fetchImpl = opts.fetchWithDeadline || fetchWithDeadline;
  const urlFor = opts.gatewayUrl || gatewayUrl;
  const auth = await resolveAuth();
  if (!auth?.authorization) return out;
  const ctx = { fetchImpl, urlFor, auth };
  out.identity = await readPickIdentity(req, ctx);
  const hasPick = ID_KEYS.filter((key) => key !== "mark").some((key) => clean(req[key]));
  // drawing-intel is latest-prefix/mark-only; it cannot prove this pick's run or instance.
  if (hasPick) mark = "";
  if (mark) {
    try {
      const url = urlFor(
        `/v1/drawing-intel?prefix=${encodeURIComponent(prefix)}&mark=${encodeURIComponent(mark)}`,
      );
      if (url) {
        const res = await fetchImpl(url, {
          mode: "cors",
          cache: "no-store",
          headers: { Authorization: auth.authorization },
        });
        if (res?.ok) {
          const body = await res.json();
          if (body?.tagPlace && typeof body.tagPlace === "object") out.tagPlace = body.tagPlace;
        }
      }
    } catch {
      /* a failed read stays honest-empty */
    }
  }
  out.families = await _familiesForPrefix(prefix, ctx);
  return out;
}

function layerEl(doc, id, title, value) {
  const el = doc.createElement("div");
  el.setAttribute("data-panes-pick-layer", id);
  const name = doc.createElement("span");
  name.dataset.panesPickLayerTitle = id;
  name.textContent = title;
  const body = doc.createElement("span");
  body.dataset.panesPickLayerValue = id;
  body.textContent = value;
  el.append(name, doc.createTextNode(" "), body);
  return el;
}

function fffText(layer) {
  const modality = clean(layer?.modality);
  const place = clean(layer?.place);
  if (!modality && !place) return tr("unread");
  return [modality ? tr(modality) : "", place].filter(Boolean).join(" · ");
}

function boqText(layer) {
  if (!layer || layer.unjoined) return tr("unjoined");
  const bits = [layer.boq_line_id];
  if (layer.qty != null && layer.qty !== "") bits.push(`${layer.qty}${layer.unit ? ` ${layer.unit}` : ""}`);
  if (layer.unit_rate != null && layer.unit_rate !== "") bits.push(String(layer.unit_rate));
  return bits.filter(Boolean).join(" · ");
}

function sheetBoxText(layer) {
  if (!layer) return tr("unread");
  const bits = [layer.sheet, layer.page].filter(Boolean);
  const box = layer.markBox || {};
  if (box.status === "located") {
    if (box.sheetNumber && box.sheetNumber !== layer.sheet) bits.push(box.sheetNumber);
    if (box.box) bits.push(`${tr("tag box")} ${box.box}`);
    else bits.push(tr("located"));
  } else if (box.status === "ambiguous") {
    bits.push(`${tr("ambiguous")}${box.count ? ` (${box.count})` : ""}`);
  } else if (box.status === "unplaced") {
    bits.push(tr("unplaced"));
  }
  return bits.length ? bits.join(" · ") : tr("unread");
}

function familyVendorText(layer) {
  if (!layer || layer.unread) return tr("not on this bid");
  const bits = [layer.familyId];
  if (layer.state) bits.push(tr(layer.state));
  bits.push(tr(layer.verdict || "envelope unread"));
  if (layer.vendorFitCount != null) bits.push(`${layer.vendorFitCount} ${tr("vendor fit")}`);
  return bits.filter(Boolean).join(" · ");
}

function nextText(layer) {
  if (!layer || layer.unread || !layer.panelId) return tr("unread");
  const bits = [tr(layer.label || "Decision Space")];
  if (layer.reason) bits.push(tr(layer.reason));
  return bits.join(" · ");
}

function componentText(layer) {
  if (!layer) return "";
  if (layer.bound && layer.key) return layer.key;
  return tr("not bound");
}

/**
 * @param {HTMLElement} host
 * @param {object|null} reconciled
 * @param {Document} [doc]
 * @param {{ onClear?: () => void }} [opts]
 */
export function paintPickedEntityInspector(host, reconciled, doc = document, opts = {}) {
  if (!host || !doc) return null;
  const root = doc.createElement("div");
  root.setAttribute("data-panes-pick-inspector", "1");
  const layers = reconciled?.layers || {};
  root.append(
    // NS-11 round 1: the component row paints only when the pick carried a binding
    // (opt-in on + identity map read); flag off the inspector is byte-for-byte main.
    ...(layers.component
      ? [layerEl(doc, "component", tr("Component"), componentText(layers.component))]
      : []),
    layerEl(doc, "fff", tr("Modality & place"), fffText(layers.fff)),
    layerEl(doc, "sheetBox", tr("Sheet & mark box"), sheetBoxText(layers.sheetBox || layers.drawing)),
    layerEl(doc, "boq", tr("BOQ & rate"), boqText(layers.boq)),
    layerEl(doc, "familyVendor", tr("Family & vendor fit"), familyVendorText(layers.familyVendor)),
    layerEl(doc, "decision", tr("Decision status"), tr(layers.decision?.state || "unread")),
    layerEl(doc, "next", tr("Next"), nextText(layers.next)),
  );
  paintPickDecisions(root, layers.decision, doc);
  paintIfcProperties(root, reconciled?.ifc, doc);
  if (reconciled?.cite && typeof reconciled.cite === "object") root.append(citeLine(doc, reconciled.cite));
  // NS-219 audit 11-09 (B6): the face never judges the pick by itself. "Unbound
  // pick" comes only from the where-from route's answer. Until loadWhereFrom
  // returns, the face says "not read"; without the pick's real project, bid,
  // mark and field it stays "not read" and no request is made.
  if (whereFromEnabled()) {
    const wfProject = clean(opts.project);
    const wfBid = clean(opts.bid);
    const wfMark = clean(reconciled?.mark);
    const wfField = clean(reconciled?.field);
    paintWhereFrom(root, { sentence: tr("not read"), modelCalls: 0 }, { document: doc });
    if (wfProject && wfBid && wfMark && wfField) {
      const host = root;
      void loadWhereFrom(wfProject, wfBid, wfMark, wfField, { fetch: opts.whereFromFetch })
        .then((chain) => {
          if (chain) paintWhereFrom(host, chain, { document: doc });
        })
        .catch(() => {});
    }
  }
  const clear = doc.createElement("button");
  clear.type = "button";
  clear.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
  clear.setAttribute("data-panes-pick-clear", "1");
  clear.textContent = tr("Clear pick");
  clear.addEventListener("click", () => {
    if (typeof opts.onClear === "function") opts.onClear();
  });
  const ask = doc.createElement("button");
  ask.type = "button";
  ask.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
  ask.setAttribute("data-panes-ask-copilot", "pick");
  ask.textContent = tr("Ask Co-Pilot about this object →");
  ask.addEventListener("click", () => {
    pinToGlmCopilot({ pickedEntity: reconciled }, doc);
  });
  root.append(ask, clear);
  host.appendChild(root);
  return root;
}
