/**
 * NS-213. A run with no source sha, beside a pinned run, names the gap.
 * No version list leaves the open path unchanged.
 */

import { tr } from "../i18n.js";
import { pathwayButton } from "../pathway_button.js";

const SCENE_PIN_NOTICE = "overwritten before pinning";

function manifestPinsScene(manifest) {
  const arts = manifest?.luxonXeokitViewer?.artifacts;
  return Array.isArray(arts) && arts.some((row) => String(row?.sourceSha || "").trim());
}

function scenePinNotice(manifests, current) {
  const list = Array.isArray(manifests) ? manifests : [];
  if (!list.some(manifestPinsScene)) return "";
  if (manifestPinsScene(current)) return "";
  return SCENE_PIN_NOTICE;
}

export function paintScenePinNotice(host, manifests, current, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  const existing = host.querySelector("[data-scene-pin-notice]");
  const text = scenePinNotice(manifests, current);
  if (!text) {
    existing?.remove();
    return null;
  }
  const el = existing || doc.createElement("div");
  el.setAttribute("data-scene-pin-notice", "1");
  el.replaceChildren();
  const words = doc.createElement("span");
  words.textContent = tr(text);
  el.appendChild(words);
  el.appendChild(pathwayButton(tr("Re-Process"), { id: "versions" }, { document: doc }));
  if (!el.parentNode) host.appendChild(el);
  return el;
}
