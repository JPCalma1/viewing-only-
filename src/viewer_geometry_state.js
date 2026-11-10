/**
 * Honest viewer geometry posture for Versions / Feedback 4.0.
 *
 * URL match on a Versions row ≠ 3D on the canvas. This module is the thin
 * shared flag so panels can label Opened vs Loaded. State changes publish
 * `viewer:geometry_changed` so Versions can relabel without a full reload.
 */

import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";

/** @typedef {"unknown"|"ready"|"failed"|"empty"} GeometryState */

/** @type {GeometryState} */
let _state = "unknown";

/**
 * @param {GeometryState} next
 * @returns {GeometryState}
 */
export function setViewerGeometryState(next) {
  const s = String(next || "").trim();
  if (s === "ready" || s === "failed" || s === "empty" || s === "unknown") {
    if (_state !== s) {
      _state = s;
      try {
        eventBus.publish(TOPICS.VIEWER_GEOMETRY_CHANGED, { state: _state });
      } catch {
        /* bus optional in unit tests */
      }
      if (s === "ready" || s === "failed" || s === "empty") {
        import("./open_attempt.js")
          .then((mod) => mod.noteGeometryState(s))
          .catch(() => {
            /* observation must not block Open */
          });
      }
    }
  }
  return _state;
}

/** @returns {GeometryState} */
export function getViewerGeometryState() {
  return _state;
}

/** @returns {boolean} */
export function hasOpenGeometry() {
  return _state === "ready";
}

export function markGeometryReady() {
  return setViewerGeometryState("ready");
}

export function markGeometryFailed() {
  return setViewerGeometryState("failed");
}

export function markGeometryEmpty() {
  return setViewerGeometryState("empty");
}
