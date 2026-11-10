/**
 * Generated event catalog (07_EVENTS.md §2.2a, §2.15; 20_3D_VIEWING_ARCHITECTURE.md §10.2 · NS-59).
 *
 * Combines:
 *   1. Server event catalogue rows from 07 §2.2a (logical name -> kind, journey, states, retention).
 *   2. Typed 20 §10.2 canvas bus topics.
 *   3. Canonical browser bus TOPICS and TOPIC_REGISTRY from ../event_topics.js.
 */

import { TOPICS, TOPIC_REGISTRY, ALL_TOPICS, isKnownTopic } from "../event_topics.js";

export const SERVER_EVENT_CATALOG = Object.freeze({
  "process.published": { kind: "transition", journey: "process", states: ["queued", "running", "published", "failed"], retention: "ops" },
  "snapshot.published": { kind: "transition", journey: "snapshot", states: ["published", "superseded"], retention: "ops" },
  "procurement.confirmed": { kind: "transition", journey: "po", states: ["confirmed"], retention: "audit", pivot: "po_confirmed" },
  "procurement.received": { kind: "transition", journey: "po", states: ["received"], retention: "ops" },
  "quote.landed": { kind: "transition", journey: "po", states: ["landed", "open"], retention: "audit" },
  "quote.accepted": { kind: "transition", journey: "po", states: ["accepted", "closed"], retention: "audit" },
  "gate.opened": { kind: "transition", journey: "gate", states: ["opened", "reminded", "escalated", "decided", "lapsed", "superseded", "override"], retention: "audit" },
  "window.opened": { kind: "veto_window", journey: "window", states: ["opened", "elapsed", "flagged", "escalated"], retention: "audit" },
  "preset.applied": { kind: "decision", journey: "recon.decision", states: ["preset", "lifted"], retention: "audit" },
  "decision.reconciled": { kind: "transition", journey: "recon.decision", states: ["reconciled"], retention: "audit" },
  "fit.reading": { kind: "truth", journey: "fit", states: ["read", "preset", "lifted", "conflict"], retention: "ops" },
  "rcd.drafted": { kind: "transition", journey: "rcd", states: ["drafted", "baselined", "superseded"], retention: "audit" },
  "stl.produced": { kind: "transition", journey: "stl", states: ["produced"], retention: "ops" },
  "connection.typed": { kind: "transition", journey: "connection", states: ["typed", "detailed", "validated", "released", "refired"], retention: "audit" },
  "recon.sharepoint.resynced": { kind: "transition", journey: "recon.c1", states: ["resynced", "tagged"], retention: "ops" },
  "org_memory.sweep": { kind: "transition", journey: "orgmem.sweep", states: ["landed", "classified", "extracted", "excluded", "purged", "read"], retention: "org" },
  "delivery.state": { kind: "transition", journey: "delivery", states: ["pushed", "promoting", "deploying", "following", "verifying", "healthy", "rolled_back", "bar_pending"], retention: "ops" },
  "scene.job": { kind: "transition", journey: "scene", states: ["queued", "converting", "ready", "failed", "expired"], retention: "ops" },
  "incident.opened": { kind: "transition", journey: "incident", states: ["opened", "mitigated", "closed"], retention: "audit" },
  "coach.walked": { kind: "transition", journey: "coach", states: ["walked"], retention: "audit" },
});

export const CANVAS_TOPIC_CATALOG = Object.freeze({
  LENS_CHANGED: "fff:lens_changed",
  READING_CHANGED: "scene:reading_changed",
  STEER_DONE: "scene:steer_done",
  STEER_UNMATCHED: "scene:steer_unmatched",
  PICK: "scene:pick",
  TOOL_CHANGED: "scene:tool_changed",
  SCENE_READY: "scene:ready",
  SCENE_FAILED: "scene:failed",
  SCALE_SAMPLE: TOPICS.SCENE_SCALE_SAMPLE,
  PROJECTION_CHANGED: TOPICS.VIEW_PROJECTION_CHANGED,
});

export const CANVAS_TOPIC_SET = Object.freeze(new Set(Object.values(CANVAS_TOPIC_CATALOG)));

export const BROWSER_TOPIC_CATALOG = Object.freeze({
  ...TOPICS,
  SERVER_EVENT: "server:event",
  ...CANVAS_TOPIC_CATALOG,
});

export const EVENT_CATALOG = Object.freeze({
  server: SERVER_EVENT_CATALOG,
  canvas: CANVAS_TOPIC_CATALOG,
  topics: BROWSER_TOPIC_CATALOG,
  registry: TOPIC_REGISTRY,
});

export function isCatalogEvent(name) {
  const key = String(name || "").trim();
  if (!key) return false;
  return (
    isKnownTopic(key) ||
    key === "server:event" ||
    CANVAS_TOPIC_SET.has(key) ||
    Object.prototype.hasOwnProperty.call(SERVER_EVENT_CATALOG, key)
  );
}

export { TOPICS, TOPIC_REGISTRY, ALL_TOPICS, isKnownTopic };
export default EVENT_CATALOG;
