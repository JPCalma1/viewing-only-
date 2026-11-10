import { publish, subscribe } from "./event_bus.js";
import { readFffFace } from "./fff_face_read.js";
import { resolveFamilyModality } from "./formed_formless.js";
import { MODALITY_COLORS, modalityFromRuntimeRow } from "./step_modality_color.js";

export const FFF_ISOLATION_LENS_ORDER = ["all", "form", "formless", "fix"];
export const FFF_LENS_TOPIC = "fff:lens_changed";
export const FFF_TOLERANCE_GAP_NOTE =
  "Forms present without a Formless kit — promote Formless to absorb site slack.";

export const FFF_ISOLATION_LENSES = Object.fromEntries(
  [
    [
      "all",
      "All",
      "All modalities",
      "Synthesis & interfaces",
      "Form, Formless, and Fix assemblies with their interfaces.",
      "Where do Form, Formless, and Fix meet?",
    ],
    [
      "form",
      "Form",
      "Fabricator",
      "Off-site object production",
      "Pre-engineered STEP assemblies built off-site to shop tolerances.",
      "What objects go to the fabricator?",
    ],
    [
      "formless",
      "Formless",
      "Field wrapper & path",
      "Area, path & tolerance absorber",
      "Area/path kits that wrap around Forms and absorb site slack.",
      "What wraps Forms and absorbs tolerance?",
    ],
    [
      "fix",
      "Fix",
      "Point placement",
      "Fittings & datum lock (RCD²)",
      "Fittings locked by datum, host, and interface (RCD²).",
      "What Fix items need a datum and host?",
    ],
  ].map(([id, label, actor, role, summary, question]) => [
    id,
    { id, label, actor, role, summary, question },
  ]),
);

let _activeLens = "all";

export function normalizeFffLens(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "form" || s === "formed") return "form";
  if (s === "formless") return "formless";
  if (s === "fix" || s === "fitting" || s === "fittings") return "fix";
  return "all";
}

export function getFffLensSpec(lens) {
  return FFF_ISOLATION_LENSES[normalizeFffLens(lens)];
}

export function getActiveFffLens() {
  return _activeLens;
}

export function setActiveFffLens(lens, opts = {}) {
  const next = normalizeFffLens(lens);
  _activeLens = next;
  const spec = FFF_ISOLATION_LENSES[next];
  const payload = {
    lens: next,
    actor: spec.actor,
    role: spec.role,
    source: String(opts?.source || "ui"),
    bidId: opts?.bidId ? String(opts.bidId) : "",
  };
  publish(FFF_LENS_TOPIC, payload);
  return payload;
}

export function resetActiveFffLens() {
  _activeLens = "all";
}

export function subscribeFffLens(fn) {
  return subscribe(FFF_LENS_TOPIC, fn);
}

export function resolveItemFffModality(item) {
  if (!item || typeof item !== "object") return { modality: "", source: "unread" };
  const face = readFffFace(item);
  if (face.f) return { modality: face.f, source: face.source };
  const fam = resolveFamilyModality(item);
  if (fam.modality === "form" || fam.modality === "formless") {
    return { modality: fam.modality, source: fam.source === "authored" ? "authored" : "geometry" };
  }
  const runtimeMod = modalityFromRuntimeRow(item);
  if (runtimeMod) return { modality: runtimeMod, source: "runtime" };
  const id = String(item.id || item.want || "").trim().toLowerCase();
  if (id.startsWith("fff:")) {
    if (id.includes("fix_absent") || id.includes("fix_unready")) return { modality: "fix", source: "want" };
    if (id.includes("formless") || id.includes("pattern")) return { modality: "formless", source: "want" };
    if (id.includes("library") || id.includes("unclassified") || id.includes("fix_affine")) {
      return { modality: "form", source: "want" };
    }
  }
  return { modality: "", source: "unread" };
}

export function filterRowsByFffLens(rows, lens) {
  const list = Array.isArray(rows) ? rows : [];
  const target = normalizeFffLens(lens);
  return target === "all" ? list.slice() : list.filter((x) => resolveItemFffModality(x).modality === target);
}

export function summarizeRowsByFffLens(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const c = { total: list.length, form: 0, formless: 0, fix: 0, unread: 0 };
  for (const item of list) {
    const { modality } = resolveItemFffModality(item);
    c[modality || "unread"] += 1;
  }
  const hasToleranceGap = c.form > 0 && c.formless === 0;
  return { ...c, hasToleranceGap, toleranceNote: hasToleranceGap ? FFF_TOLERANCE_GAP_NOTE : "" };
}

export function computeSceneIsolationPlan(objects, lens, opts = {}) {
  const list = Array.isArray(objects) ? objects : [];
  const target = normalizeFffLens(lens);
  const hide = Boolean(opts.hideNonMatching);
  const green = opts.patternGreen !== false;
  return list.map((obj, idx) => {
    const id = String(obj?.id ?? obj?.entityId ?? idx);
    const src = obj?.meta && typeof obj.meta === "object" ? { ...obj, ...obj.meta } : obj;
    const { modality, source } = resolveItemFffModality(src);
    if (target === "all") {
      return { id, modality, source, isolated: false, visible: true, ghosted: false, color: green && modality ? MODALITY_COLORS[modality] || null : null };
    }
    const hit = modality === target;
    return { id, modality, source, isolated: hit, visible: hit || !hide, ghosted: !hit && !hide, color: hit ? MODALITY_COLORS[target] || null : null };
  });
}

export const FFF_LENS_GHOST_OPACITY = 0.18;

function explicitLensModality(raw) {
  const m = normalizeFffLens(raw);
  return m === "all" ? "" : m;
}

function rowObjectId(row) {
  if (!row || typeof row !== "object") return "";
  if (typeof row.getAttribute === "function") {
    return String(row.getAttribute("data-object-id") || row.getAttribute("data-entity-id") || "").trim();
  }
  return String(row.id || row.entityId || "").trim();
}

function rowModality(row) {
  if (!row || typeof row !== "object") return "";
  if (typeof row.getAttribute === "function") {
    return explicitLensModality(
      row.getAttribute("data-dfma-modality") || row.getAttribute("data-modality") || "",
    );
  }
  return resolveItemFffModality(row).modality || "";
}

function sceneEntries(scene) {
  const objects = scene?.objects;
  if (!objects) return [];
  if (Array.isArray(objects)) {
    return objects.map((obj, idx) => ({ id: String(obj?.id ?? obj?.entityId ?? idx), obj }));
  }
  return Object.entries(objects).map(([key, obj]) => ({
    id: String(obj?.id || obj?.entityId || key),
    obj,
  }));
}

/**
 * Ghost non-matching 3D modalities at 0.18 opacity. Look-only: never resizes
 * `#xeokit_canvas` and never writes committed records.
 * @param {object|null} viewer
 * @param {Array|NodeList} rows
 * @param {string} targetModality
 */
function ghostSceneByFffLens(viewer, rows, targetModality) {
  const scene = viewer?.scene;
  if (!scene) return { solid: [], ghost: [], opacity: FFF_LENS_GHOST_OPACITY, target: "all" };
  const target = normalizeFffLens(targetModality);
  const list = Array.isArray(rows) ? rows : rows && typeof rows.length === "number" ? Array.from(rows) : [];
  const entries = sceneEntries(scene);
  const modalityById = new Map();
  for (const { id, obj } of entries) {
    const src = obj?.meta && typeof obj.meta === "object" ? { ...obj, ...obj.meta } : obj;
    const modality = resolveItemFffModality(src).modality;
    if (modality) modalityById.set(id, modality);
  }
  for (const row of list) {
    const id = rowObjectId(row);
    const modality = rowModality(row);
    if (id && modality) modalityById.set(id, modality);
  }
  const ids = new Set(entries.map((entry) => entry.id));
  for (const row of list) {
    const id = rowObjectId(row);
    if (id) ids.add(id);
  }
  const solid = [];
  const ghost = [];
  for (const id of ids) {
    const modality = modalityById.get(id) || "";
    const ghosted = target !== "all" && Boolean(modality) && modality !== target;
    (ghosted ? ghost : solid).push(id);
  }
  const byId = new Map(entries.map((entry) => [entry.id, entry.obj]));
  for (const [arr, op] of [
    [solid, 1],
    [ghost, FFF_LENS_GHOST_OPACITY],
  ]) {
    for (const id of arr) {
      const obj = byId.get(id);
      if (obj && typeof obj === "object") obj.opacity = op;
    }
    if (arr.length && typeof scene.setObjectsOpacity === "function") scene.setObjectsOpacity(arr, op);
  }
  return { solid, ghost, opacity: FFF_LENS_GHOST_OPACITY, target };
}

export function applyFffLensToScene(lensOrViewer, optsOrRows = {}, targetModality) {
  const viewerCall =
    typeof lensOrViewer === "object" &&
    lensOrViewer !== null &&
    (targetModality !== undefined || Boolean(lensOrViewer.scene));
  if (viewerCall) return ghostSceneByFffLens(lensOrViewer, optsOrRows, targetModality);
  const lens = lensOrViewer;
  const opts = optsOrRows && typeof optsOrRows === "object" ? optsOrRows : {};
  const plan = computeSceneIsolationPlan(opts.objects, lens, opts);
  for (const s of plan) {
    opts.setVisible?.(s.id, s.visible);
    opts.setGhosted?.(s.id, s.ghosted);
    opts.setColor?.(s.id, s.color);
  }
  return plan;
}
