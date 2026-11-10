/**
 * NS-226 (20 §9.2): WebGL probe and no-3D list-view fallback.
 */

import * as eventBus from "../event_bus.js";
import { tr } from "../i18n.js";
import { paintBidSummary } from "../model_less_summary.js";
import { getOpenManifest } from "../open_manifest_bridge.js";

export const NO_WEBGL_CODE = "no_webgl";
export const STARTUP_FAILED_CODE = "startup_failed";
export const NO_WEBGL_SIGNAL = "scene:no_webgl";
export const STARTUP_FAILED_SIGNAL = "scene:startup_failed";

let _fallbackCount = 0;
let _unsubBid = () => {};

export function probeWebgl(doc = typeof document !== "undefined" ? document : null) {
  if (!doc || typeof doc.createElement !== "function") return { ok: false, reason: NO_WEBGL_CODE };
  try {
    const c = doc.createElement("canvas");
    if (!c || typeof c.getContext !== "function") return { ok: false, reason: NO_WEBGL_CODE };
    for (const id of ["webgl2", "webgl", "experimental-webgl"]) {
      try {
        if (c.getContext(id)) return { ok: true, reason: "", contextId: id };
      } catch {}
    }
  } catch {}
  return { ok: false, reason: NO_WEBGL_CODE };
}

function _appendReloadButton(panel, doc, onReload) {
  if (!panel || !doc || typeof doc.createElement !== "function") return null;
  const host = panel.querySelector(".luxon-model-less-details") || panel;
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.setAttribute("data-scene-reload", "1");
  btn.textContent = tr("Reload page");
  btn.addEventListener("click", () => {
    try {
      if (typeof onReload === "function") onReload();
      else if (typeof window !== "undefined") window.location?.reload?.();
    } catch {}
  });
  host.appendChild(btn);
  return btn;
}

export function openWithoutWebgl({ manifestData = null, bid = "", reason = NO_WEBGL_CODE, doc, onReload } = {}) {
  const targetDoc = doc === undefined ? (typeof document !== "undefined" ? document : null) : doc;
  const probe = probeWebgl(targetDoc);
  const failureCode = probe.ok ? STARTUP_FAILED_CODE : NO_WEBGL_CODE;
  const signal = probe.ok ? STARTUP_FAILED_SIGNAL : NO_WEBGL_SIGNAL;
  _fallbackCount += 1;
  _unsubBid();
  const b = String(bid || "").trim();
  const m = manifestData || getOpenManifest();
  try {
    eventBus.publish(signal, {
      signal,
      failureCode,
      bid: b,
      reason: String(reason?.message || reason || failureCode),
      count: _fallbackCount,
    });
  } catch {}
  const paint = (manifest, bidSlug) => {
    const p = paintBidSummary(manifest, { bid: bidSlug, failureCode });
    if (failureCode === STARTUP_FAILED_CODE) _appendReloadButton(p, targetDoc, onReload);
    return p;
  };
  const panel = paint(m, b);
  if (!m) {
    _unsubBid = eventBus.subscribe("bid:context_changed", (p) => {
      _unsubBid();
      paint(getOpenManifest(), String(p?.bid || b).trim());
    });
  }
  return { ok: true, failureCode, signal, count: _fallbackCount, panel };
}

export function getWebglFallbackCount() {
  return _fallbackCount;
}

export function resetWebglSupportForTests() {
  _unsubBid();
  _fallbackCount = 0;
}
