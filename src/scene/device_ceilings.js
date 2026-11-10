/**
 * NS-226 (20 §9.2): device class ceilings for the canvas.
 *
 * Desktop takes the full federated load; tablet one model + lenses; phone the
 * coarsest first and the canvas on request (the See/Work toggle itself is the
 * shell's, 03 §2.5/§2.6). Over a ceiling the canvas says which models stay
 * unloaded and offers them one by one — never a silent cut. Until the T-20
 * storey/region split (NS-76, open) the coarsest available unit is the
 * smallest scene by xktBytes, the same pick NS-76's scene_open makes.
 *
 * Off unless the page opts in: ?device_ceilings=1, localStorage
 * luxon.device_ceilings = "1", or window.__LUXON_DEVICE_CEILINGS.
 */

import { formatBytes } from "../scene_badge.js";
import { tr } from "../i18n.js";
import { SCENE_ASK_BYTES } from "./scene_open.js";

const CEILING_ON = new Set(["1", "true", "yes", "on"]);
const CEILING_STORAGE_KEY = "luxon.device_ceilings";

export const DEVICE_PHONE = "phone";
export const DEVICE_TABLET = "tablet";
export const DEVICE_DESKTOP = "desktop";

/** One model auto-loads on phone and tablet; desktop is uncapped here. */
const DEVICE_MAX_AUTO_SCENES = Object.freeze({
  [DEVICE_PHONE]: 1,
  [DEVICE_TABLET]: 1,
  [DEVICE_DESKTOP]: Number.POSITIVE_INFINITY,
});

function flagOn(raw) {
  return CEILING_ON.has(String(raw ?? "").trim().toLowerCase());
}

export function deviceCeilingsEnabled(search) {
  try {
    if (typeof window !== "undefined" && flagOn(window.__LUXON_DEVICE_CEILINGS)) return true;
    const params = new URLSearchParams(
      search != null ? String(search) : (typeof window !== "undefined" ? window.location?.search || "" : ""),
    );
    if (flagOn(params.get("device_ceilings"))) return true;
    if (typeof window !== "undefined") {
      return flagOn(window.localStorage?.getItem(CEILING_STORAGE_KEY));
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * 03 §2.6: phone < 720 px, tablet 720–1279, desktop ≥ 1280.
 * @returns {"phone"|"tablet"|"desktop"}
 */
export function detectDeviceClass(win = typeof window !== "undefined" ? window : null) {
  const doc = win && win.document;
  const mm = doc && typeof doc.defaultView?.matchMedia === "function"
    ? doc.defaultView.matchMedia.bind(doc.defaultView)
    : null;
  const phone = mm ? mm("(max-width: 719px)").matches : false;
  const tablet = !phone && mm ? mm("(max-width: 1279px)").matches : false;
  if (phone) return DEVICE_PHONE;
  if (tablet) return DEVICE_TABLET;
  return DEVICE_DESKTOP;
}

function sceneBytes(scene) {
  const n = Number(scene && scene.xktBytes);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function sceneList(scenes) {
  return (Array.isArray(scenes) ? scenes : []).filter((s) => s && s.xktUrl);
}

/** Smallest known xktBytes; ties and missing sizes keep manifest order. */
export function coarsestScene(scenes) {
  const list = sceneList(scenes);
  let best = null;
  let bestBytes = Infinity;
  for (const scene of list) {
    const bytes = sceneBytes(scene);
    if (bytes > 0 && bytes < bestBytes) {
      best = scene;
      bestBytes = bytes;
    }
  }
  return best || list[0] || null;
}

/**
 * Which scenes auto-load under the device ceiling.
 * Flag off, desktop, or a single scene: the opening pick, nothing deferred.
 * Phone/tablet: the requested scene when one was asked for, else the coarsest;
 * every other scene is deferred — named, never silently cut.
 * @returns {{ deviceClass: string, autoScene: object|null, deferred: object[] }}
 */
export function planDeviceCeiling({ scenes, openingScene = null, requestedUrl = "", search } = {}) {
  const list = sceneList(scenes);
  const deviceClass = detectDeviceClass();
  const base = { deviceClass, autoScene: openingScene || list[0] || null, deferred: [] };
  if (!deviceCeilingsEnabled(search) || list.length <= 1) return base;
  const cap = DEVICE_MAX_AUTO_SCENES[deviceClass] ?? Number.POSITIVE_INFINITY;
  if (cap === Number.POSITIVE_INFINITY) return base;
  const requested = requestedUrl ? list.find((s) => s.xktUrl === requestedUrl) : null;
  const autoScene = requested || coarsestScene(list) || base.autoScene;
  const deferred = list.filter((s) => s !== autoScene);
  return { deviceClass, autoScene, deferred: deferred.slice(0, Math.max(0, list.length - cap)) };
}

/**
 * One call for the open flow: today's pick untouched unless the ceiling defers
 * scenes; then the auto scene (with its own >50 MiB ask) and the named deferred.
 */
export function applyDeviceCeiling({ scenes, opening = null, requestedUrl = "", search } = {}) {
  const plan = planDeviceCeiling({ scenes, openingScene: opening?.scene || null, requestedUrl, search });
  if (!plan.deferred.length) {
    return { scene: opening?.scene || plan.autoScene, ask: Boolean(opening?.ask), deferred: [], deviceClass: plan.deviceClass };
  }
  const scene = plan.autoScene;
  return { scene, ask: sceneBytes(scene) > SCENE_ASK_BYTES, deferred: plan.deferred, deviceClass: plan.deviceClass };
}

/**
 * The over-ceiling notice: names the models that stay unloaded and offers
 * each one on its own Load button (20 §9.2 — never a silent cut).
 * @param {object} opts
 * @param {object[]} opts.deferred scenes not auto-loaded under the ceiling
 * @param {string} [opts.deviceClass]
 * @param {(scene: object) => void} opts.onLoad
 * @param {Document} [opts.doc]
 */
export function mountOverCeilingNotice({ deferred, deviceClass = "", onLoad, doc } = {}) {
  const documentRef = doc || (typeof document !== "undefined" ? document : null);
  const list = sceneList(deferred);
  if (!documentRef || !list.length || typeof onLoad !== "function") return null;
  const existing = documentRef.getElementById("scene_ceiling_notice");
  if (existing) existing.remove();
  const box = documentRef.createElement("div");
  box.id = "scene_ceiling_notice";
  box.className = "scene-ceiling-notice";
  const names = list.map((s) => s.sceneLabel || s.sceneId).join(", ");
  const text = documentRef.createElement("p");
  const sizeNote = list
    .map((s) => {
      const b = sceneBytes(s);
      return b > 0 ? `${s.sceneLabel || s.sceneId} (${formatBytes(s.xktBytes)})` : (s.sceneLabel || s.sceneId);
    })
    .join(", ");
  text.textContent = tr(
    "Device ceiling ({device}): these models stay unloaded — {names}. Load one at a time.",
  )
    .replace("{device}", deviceClass || detectDeviceClass())
    .replace("{names}", names);
  text.title = sizeNote;
  box.appendChild(text);
  for (const scene of list) {
    const button = documentRef.createElement("button");
    button.type = "button";
    button.className = "scene-ceiling-load";
    const b = sceneBytes(scene);
    button.textContent = b > 0
      ? tr("Load {name} ({size})").replace("{name}", scene.sceneLabel || scene.sceneId).replace("{size}", formatBytes(scene.xktBytes))
      : tr("Load {name}").replace("{name}", scene.sceneLabel || scene.sceneId);
    button.addEventListener("click", () => {
      try {
        onLoad(scene);
      } catch {
        /* the loader reports its own failure */
      }
    });
    box.appendChild(button);
  }
  const host = documentRef.getElementById("scene_picker") || documentRef.body;
  if (host) host.appendChild(box);
  return box;
}
