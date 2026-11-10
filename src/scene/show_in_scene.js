/**
 * One door for scene steer — showInScene(subjects, { fit, source }) (20 §4.2–§4.4).
 *
 * Rules:
 * 1. Subjects follow the grammar `component:<key>`, `connection:<key>`, `fit:<object_key>`,
 *    `place:<id>`, `sheet:<id>` (or exact scene entity IDs). Never fuzzy text.
 * 2. Resolves subject -> entity IDs through the scene's entity map (exact match only).
 * 3. Look-only: camera + steer highlight layer only (never clears another layer's highlight
 *    and never alters lens opacity).
 * 4. A person's click (`source: "user"`) with no match returns and paints the §4.3 refusal
 *    with its fix button (never a silent no-op).
 * 5. Machine-initiated steers (`source: "machine"`) with no match stay silent and increment
 *    `scene:steer_unmatched`.
 */

import { tr } from "../i18n.js";
import { pickBindingEnabled } from "../state/address.js";
import { markSteerSettled } from "./scene_load_timing.js";

/** Same exact transform as entity_map.js's stripSceneModelPrefix (kept local so
 *  the entry chunk never pulls entity_map in; NS-11 round 1, 11-09 audit B5). */
function _stripModelPrefix(id) {
  return String(id || "").replace(/^[^#]*#/, "").trim();
}

const SUBJECT_KINDS = new Set(["component", "connection", "fit", "place", "sheet", "entity"]);

let _steerUnmatchedCount = 0;

export function getSteerUnmatchedCount() {
  return _steerUnmatchedCount;
}

export function resetSteerUnmatchedCountForTests() {
  _steerUnmatchedCount = 0;
}

/**
 * Parse a subject string or object into `{ kind, key, raw }`.
 */
export function parseSceneSubject(input) {
  if (!input) return null;
  if (typeof input === "object") {
    if (input.subject) return parseSceneSubject(input.subject);
    if (input.component_key || input.componentKey) {
      const k = String(input.component_key || input.componentKey).trim();
      return k ? { kind: "component", key: k, raw: `component:${k}` } : null;
    }
    if (input.connection_key || input.connectionKey) {
      const k = String(input.connection_key || input.connectionKey).trim();
      return k ? { kind: "connection", key: k, raw: `connection:${k}` } : null;
    }
    if (input.fit_key || input.fitKey) {
      const k = String(input.fit_key || input.fitKey).trim();
      return k ? { kind: "fit", key: k, raw: `fit:${k}` } : null;
    }
    if (input.entityId || input.objectId) {
      const k = String(input.entityId || input.objectId).trim();
      return k ? { kind: "entity", key: k, raw: k } : null;
    }
    return null;
  }
  const s = String(input).trim();
  if (!s) return null;
  const idx = s.indexOf(":");
  if (idx > 0) {
    const prefix = s.slice(0, idx).trim().toLowerCase();
    const rest = s.slice(idx + 1).trim();
    if (SUBJECT_KINDS.has(prefix) && rest) {
      return { kind: prefix, key: rest, raw: `${prefix}:${rest}` };
    }
  }
  return { kind: "entity", key: s, raw: s };
}

function _lookupEntityMap(entityMap, parsed, sceneObjects, pickIndex = null, strippedSceneIds = null) {
  const out = [];
  const map = entityMap && typeof entityMap === "object" ? entityMap : {};
  const candidates = [parsed.raw, parsed.key];
  for (const cand of candidates) {
    const mapped = map[cand];
    if (Array.isArray(mapped)) {
      out.push(...mapped.map(String));
    } else if (typeof mapped === "string" && mapped.trim()) {
      out.push(mapped.trim());
    }
  }
  // NS-11 round 1 (11-09 audit B5): with the pick-binding opt-in on, a component
  // subject also resolves through the open snapshot's identity map bySubject
  // (entity_map.js buildEntityIndex), exact id or model#-stripped match only.
  if (parsed.kind === "component" && pickIndex?.ok && pickIndex.bySubject) {
    const seen = new Set(out);
    for (const cand of candidates) {
      const ids = pickIndex.bySubject[cand];
      if (!Array.isArray(ids)) continue;
      for (const rawId of ids) {
        const id = String(rawId);
        if (sceneObjects && sceneObjects[id]) {
          if (!seen.has(id)) { seen.add(id); out.push(id); }
          continue;
        }
        if (sceneObjects && strippedSceneIds) {
          const oid = strippedSceneIds.get(_stripModelPrefix(id));
          if (oid && !seen.has(oid)) { seen.add(oid); out.push(oid); }
        }
      }
    }
  }
  if (parsed.kind === "entity" && sceneObjects && Object.prototype.hasOwnProperty.call(sceneObjects, parsed.key)) {
    out.push(parsed.key);
  }
  if (sceneObjects && (parsed.kind === "place" || parsed.kind === "sheet")) {
    for (const [id, obj] of Object.entries(sceneObjects)) {
      const meta = obj?.meta && typeof obj.meta === "object" ? obj.meta : {};
      if (parsed.kind === "place" && (meta.place === parsed.key || meta.volume === parsed.key)) {
        out.push(id);
      } else if (parsed.kind === "sheet" && meta.sheet === parsed.key) {
        out.push(id);
      }
    }
  }
  return [...new Set(out)].filter((id) => Boolean(sceneObjects && sceneObjects[id]));
}

/**
 * Paint a §4.3 refusal into `host` with its fix buttons.
 */
export function paintShowInSceneRefusal(host, refusal, opts = {}) {
  if (!host || !refusal) return null;
  const doc = host.ownerDocument || document;
  host.innerHTML = "";
  const wrap = doc.createElement("div");
  wrap.className = "lux-scene-refusal";
  wrap.setAttribute("role", "status");
  wrap.setAttribute("data-refusal-cause", refusal.cause);

  const msg = doc.createElement("span");
  msg.className = "lux-scene-refusal__msg";
  msg.textContent = refusal.message;
  wrap.appendChild(msg);

  for (const btnSpec of refusal.buttons || []) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "lux-btn lux-btn--ghost lux-scene-refusal__btn";
    btn.setAttribute("data-refusal-action", btnSpec.id);
    btn.textContent = btnSpec.label;
    btn.addEventListener("click", () => {
      if (btnSpec.id === "open_versions") opts.onOpenVersions?.(refusal);
      else if (btnSpec.id === "re_process") opts.onReProcess?.(refusal);
      else if (btnSpec.id === "open_run_with_subject") opts.onOpenRunWithSubject?.(refusal);
      else if (btnSpec.id === "open_row") opts.onOpenRow?.(refusal);
      else if (btnSpec.id === "where_from") opts.onWhereFrom?.(refusal);
      else if (btnSpec.id === "clear_lens") opts.onClearLens?.(refusal);
    });
    wrap.appendChild(btn);
  }
  host.appendChild(wrap);
  return wrap;
}

function _buildRefusal(cause, ctx = {}) {
  const key = ctx.key || "subject";
  if (cause === "no_scene") {
    return {
      cause,
      message: tr("No 3D for this run"),
      buttons: [
        { id: "open_versions", label: tr("Open Versions") },
        { id: "re_process", label: tr("Re-Process") },
      ],
    };
  }
  if (cause === "scene_loading") {
    return {
      cause,
      message: tr("3D loading — will show when ready"),
      buttons: [],
    };
  }
  if (cause === "not_in_run") {
    const runShort = ctx.runShort || "current";
    return {
      cause,
      message: tr("{key} is not in run {run}").replace("{key}", key).replace("{run}", runShort),
      buttons: [
        {
          id: "open_run_with_subject",
          label: tr("Open the run that has it"),
        },
      ],
    };
  }
  if (cause === "hidden_by_lens") {
    const lensName = ctx.activeLens || "active";
    return {
      cause,
      message: tr("Hidden by the {lens} lens").replace("{lens}", lensName),
      buttons: [{ id: "clear_lens", label: tr("Clear lens") }],
    };
  }
  const bound = Number.isFinite(ctx.boundCount) ? ctx.boundCount : 0;
  const total = Number.isFinite(ctx.totalCount) ? ctx.totalCount : bound;
  return {
    cause: "unbound_entity",
    message: tr("{key} has no drawn object in this scene (entity map {n} of {m})")
      .replace("{key}", key)
      .replace("{n}", String(bound))
      .replace("{m}", String(total)),
    buttons: [
      { id: "open_row", label: tr("Open its row") },
      { id: "where_from", label: tr("Where from") },
    ],
  };
}

/**
 * The one door for scene steer (20 §4.4).
 */
export function showInScene(viewer, subjects, opts = {}) {
  const source = opts.source === "machine" ? "machine" : "user";
  const rawList = Array.isArray(subjects) ? subjects : subjects != null ? [subjects] : [];
  const parsedList = rawList.map(parseSceneSubject).filter(Boolean);
  const firstKey = parsedList[0]?.key || String(rawList[0] || "subject");

  if (opts.sceneLoading === true || viewer?._luxSceneLoading === true) {
    if (viewer && typeof viewer === "object") {
      viewer._luxPendingShowInScene = parsedList.map((p) => p.raw);
    }
    const refusal = source === "user" ? _buildRefusal("scene_loading", { key: firstKey }) : null;
    if (refusal && opts.host) paintShowInSceneRefusal(opts.host, refusal, opts);
    return { steered: false, targets: [], refusal };
  }

  const scene = viewer?.scene;
  const sceneObjects = scene?.objects || {};
  const sceneIds = Object.keys(sceneObjects);
  if (!scene || sceneIds.length === 0) {
    if (source === "machine") {
      _steerUnmatchedCount += 1;
      return { steered: false, targets: [], refusal: null };
    }
    const refusal = _buildRefusal("no_scene", { key: firstKey });
    if (opts.host) paintShowInSceneRefusal(opts.host, refusal, opts);
    return { steered: false, targets: [], refusal };
  }

  const entityMap = opts.entityMap || viewer?._luxEntityMap || {};
  const boundCount = Object.keys(entityMap).length;
  const totalCount = Number.isFinite(opts.entityMapTotal) ? opts.entityMapTotal : boundCount;

  // NS-11 round 1 (11-09 audit B5, R12): the primed pick entity index (lazy chunk,
  // opt-in on only) lets component subjects resolve through bySubject. Off: null,
  // and the lookup below is byte-for-byte the origin/main path.
  const pickIndex = pickBindingEnabled() ? viewer?._luxPickEntityIndex || null : null;
  let strippedSceneIds = null;
  if (pickIndex?.ok && pickIndex.bySubject) {
    const counts = new Map();
    for (const oid of sceneIds) {
      const stripped = _stripModelPrefix(oid);
      if (stripped) counts.set(stripped, (counts.get(stripped) || 0) + 1);
    }
    strippedSceneIds = new Map();
    for (const oid of sceneIds) {
      const stripped = _stripModelPrefix(oid);
      // unique stripped match only — never guess across models
      if (stripped && counts.get(stripped) === 1) strippedSceneIds.set(stripped, oid);
    }
  }

  if (opts.knownSubjectsInRun instanceof Set && parsedList.length > 0) {
    const missingFromRun = parsedList.find(
      (p) => !opts.knownSubjectsInRun.has(p.raw) && !opts.knownSubjectsInRun.has(p.key),
    );
    if (missingFromRun) {
      if (source === "machine") {
        _steerUnmatchedCount += 1;
        return { steered: false, targets: [], refusal: null };
      }
      const refusal = _buildRefusal("not_in_run", {
        key: missingFromRun.key,
        runShort: opts.runShort || "current",
      });
      if (opts.host) paintShowInSceneRefusal(opts.host, refusal, opts);
      return { steered: false, targets: [], refusal };
    }
  }

  const resolvedIds = [];
  for (const parsed of parsedList) {
    for (const id of _lookupEntityMap(entityMap, parsed, sceneObjects, pickIndex, strippedSceneIds)) {
      if (!resolvedIds.includes(id)) resolvedIds.push(id);
    }
  }

  if (resolvedIds.length === 0) {
    if (source === "machine") {
      _steerUnmatchedCount += 1;
      return { steered: false, targets: [], refusal: null };
    }
    const refusal = _buildRefusal("unbound_entity", { key: firstKey, boundCount, totalCount });
    if (opts.host) paintShowInSceneRefusal(opts.host, refusal, opts);
    return { steered: false, targets: [], refusal };
  }

  const allHiddenByLens =
    Boolean(opts.activeLens && opts.activeLens !== "all" && opts.activeLens !== "All") &&
    resolvedIds.every((id) => {
      const obj = sceneObjects[id];
      return obj && (obj.visible === false || (typeof obj.opacity === "number" && obj.opacity < 1));
    });

  if (allHiddenByLens) {
    if (source === "machine") {
      _steerUnmatchedCount += 1;
      return { steered: false, targets: [], refusal: null };
    }
    const refusal = _buildRefusal("hidden_by_lens", {
      key: firstKey,
      activeLens: opts.activeLens,
    });
    if (opts.host) paintShowInSceneRefusal(opts.host, refusal, opts);
    return { steered: false, targets: [], refusal };
  }

  // Own ONLY the steer highlight layer (`viewer._luxSteerLayerIds`):
  // never clear highlights set by another layer and never touch lens opacity.
  const prevSteerIds = Array.isArray(viewer._luxSteerLayerIds) ? viewer._luxSteerLayerIds : [];
  if (prevSteerIds.length) {
    scene.setObjectsHighlighted?.(prevSteerIds, false);
  }
  scene.setObjectsHighlighted?.(resolvedIds, true);
  viewer._luxSteerLayerIds = [...resolvedIds];

  // NS-225 B39: steer → camera settled, measured from the highlight paint to
  // the flight's arrival callback. No flight (fly:false / no aabb) = no mark.
  if (opts.fly !== false) {
    const aabb = scene.getAABB?.(resolvedIds);
    if (aabb && viewer.cameraFlight?.flyTo) {
      const _steerT0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      viewer.cameraFlight.flyTo({ aabb, duration: 0.75 }, () => {
        try {
          const _now = typeof performance !== "undefined" ? performance.now() : Date.now();
          markSteerSettled(firstKey, _now - _steerT0);
        } catch {
          /* timing is best-effort */
        }
      });
    }
  }

  return { steered: true, targets: resolvedIds, refusal: null };
}

/** Door 1: any row with a component_key, connection, fit, place, or sheet. */
export function showRowInScene(viewer, row, opts = {}) {
  return showInScene(viewer, [row], { source: "user", ...opts });
}

/** Door 2: a notice whose subject is a component/connection/fit. */
export function showNoticeInScene(viewer, notice, opts = {}) {
  const subj = notice?.subject || notice?.component_key || notice;
  return showInScene(viewer, [subj], { source: "user", ...opts });
}

/** Door 3: a change ticket with keys or subjects. */
export function showTicketInScene(viewer, ticket, opts = {}) {
  const rawKeys = Array.isArray(ticket?.subjects)
    ? ticket.subjects
    : Array.isArray(ticket?.keys)
      ? ticket.keys.map((k) => (String(k).includes(":") ? String(k) : `component:${k}`))
      : [];
  return showInScene(viewer, rawKeys, { source: "user", ...opts });
}

/** Door 4: deep link `?prefix=&run=&entity=<subject>`. */
export function resolveEntityDeepLink(urlOrSearch, viewer, opts = {}) {
  const str = String(urlOrSearch || "");
  const qIdx = str.indexOf("?");
  const query = qIdx >= 0 ? str.slice(qIdx + 1) : str.replace(/^\?/, "");
  const params = new URLSearchParams(query);
  const entity = params.get("entity");
  if (!entity) return { steered: false, targets: [], refusal: null };
  return showInScene(viewer, [entity], { source: "user", fly: true, ...opts });
}

/**
 * Door 5: MCP answer (`state_get` / `provenance_trace`).
 * Carries the subject's address which a person opens; never moves a person's camera automatically (20 §11).
 */
export function buildMcpSubjectDoor(answer, viewer, opts = {}) {
  const parsed = parseSceneSubject(answer);
  const subject = parsed ? parsed.raw : null;
  return {
    subject,
    open(overrideOpts = {}) {
      if (!subject) return { steered: false, targets: [], refusal: null };
      return showInScene(viewer, [subject], { source: "user", ...opts, ...overrideOpts });
    },
  };
}
