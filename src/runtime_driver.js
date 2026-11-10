/**
 * Runtime driver — OpenClaw steers navigation; humans approve irreversible acts.
 *
 * Chrome completions only open panels/stages. Mutations (Accept / Confirm /
 * Withdraw / PO) stay inside those panels and always need an explicit click.
 * Silence means "keep steering me" for navigate-class waits — never "accept."
 */

import { TOPICS } from "./event_topics.js";
import * as eventBus from "./event_bus.js";

export const RUNTIME_DRIVER_STORAGE_KEY = "luxon.runtime.driver.auto_steer.v1";
export const DEFAULT_STEER_DELAY_MS = 700;

/** @typedef {"navigate"|"approve"} RuntimeActionClass */

/**
 * Chrome Suggested-next actuations are navigate-only. Approve stays in-panel.
 * @param {{ command?: unknown, panelId?: unknown, signal?: unknown }|null|undefined} completion
 * @returns {RuntimeActionClass}
 */
export function classifyRuntimeAction(completion) {
  void completion;
  return "navigate";
}

/**
 * Auto-steer only when the loop is waiting on something (not clean idle).
 * @param {object|null|undefined} completion
 * @returns {boolean}
 */
export function shouldAutoSteer(completion) {
  if (!completion || typeof completion !== "object") return false;
  if (classifyRuntimeAction(completion) !== "navigate") return false;
  const signal = String(completion.signal || "").trim();
  if (!signal || signal === "idle" || signal === "quiet") return false;
  return Boolean(String(completion.panelId || "").trim() || String(completion.command || "").trim());
}

/**
 * @param {Storage|null|undefined} storage
 * @returns {boolean}
 */
export function isAutoSteerEnabled(storage) {
  try {
    const raw = storage?.getItem?.(RUNTIME_DRIVER_STORAGE_KEY);
    // First-time default OFF — operators pick stages freely; Alt-click Suggested
    // next (or an explicit enable) opts into auto-steer.
    if (raw == null) return false;
    return raw !== "0" && raw !== "false" && raw !== "off";
  } catch {
    return false;
  }
}

/**
 * @param {boolean} enabled
 * @param {Storage|null|undefined} storage
 */
export function setAutoSteerEnabled(enabled, storage) {
  try {
    storage?.setItem?.(RUNTIME_DRIVER_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    /* private mode */
  }
}

/**
 * @param {Document|null|undefined} doc
 * @returns {boolean}
 */
export function canStealFocusForSteer(doc) {
  try {
    const active = doc?.activeElement;
    if (!active) return true;
    const tag = String(active.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return false;
    if (active.isContentEditable) return false;
    if (active.closest?.("[data-runtime-driver-hold]")) return false;
    return true;
  } catch {
    return true;
  }
}

/**
 * Mount the navigate auto-steer. Call `consider(completion)` from the live
 * completion renderer. Idempotent per completion id.
 *
 * @param {object} [opts]
 * @returns {{ consider(completion: object|null): void, setEnabled(on: boolean): void, isEnabled(): boolean, dispose(): void }}
 */
export function mountRuntimeDriver(opts = {}) {
  const bus = opts.eventBus || eventBus;
  const storage =
    opts.storage ||
    (typeof localStorage !== "undefined" ? localStorage : null);
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  const delayMs = Math.max(0, Number(opts.delayMs) || DEFAULT_STEER_DELAY_MS);
  const runCommand =
    typeof opts.runCommand === "function" ? opts.runCommand : null;
  const setActiveStage =
    typeof opts.setActiveStage === "function" ? opts.setActiveStage : null;
  // Scene steer (viewer_climb_steer.js): the SAME opt-in knob moves the
  // xeokit camera to the move's named objects — look-only, best-effort.
  const steerScene =
    typeof opts.steerScene === "function" ? opts.steerScene : null;

  let enabled = isAutoSteerEnabled(storage);
  let lastSteeredId = "";
  let timer = null;
  let pendingId = "";

  const clearTimer = () => {
    if (timer != null) {
      clearTimeout(timer);
      timer = null;
    }
    pendingId = "";
  };

  const steer = (completion) => {
    const id = String(completion?.id || "").trim();
    const panelId = String(completion?.panelId || "").trim();
    const command = String(completion?.command || "").trim();
    const stage = String(completion?.stage || "").trim();
    if (!id || lastSteeredId === id) return;
    if (!enabled || !canStealFocusForSteer(doc)) return;
    lastSteeredId = id;

    let opened = false;
    if (command && runCommand) {
      try {
        opened = Boolean(runCommand(command));
      } catch {
        opened = false;
      }
    }
    if (!opened && panelId) {
      bus.publish?.(TOPICS.REQUEST_OPEN_PANEL, {
        id: panelId,
        source: "runtime_driver",
      });
      opened = true;
    } else if (!opened && stage && setActiveStage) {
      try {
        setActiveStage(stage);
        opened = true;
      } catch {
        opened = false;
      }
    }
    let scene = null;
    if (steerScene) {
      try {
        scene = steerScene(completion) || null;
      } catch {
        scene = null;
      }
    }
    if (!opened && !(scene && scene.steered)) return;
    bus.publish?.(TOPICS.AUTONOMY_STEERED, {
      id,
      command: command || null,
      stage: stage || null,
      panelId: panelId || null,
      signal: completion.signal || null,
      actionClass: "navigate",
      scene: scene && scene.steered ? scene.kind : null,
    });
  };

  function consider(completion) {
    clearTimer();
    if (!shouldAutoSteer(completion) || !enabled) return;
    const id = String(completion.id || "").trim();
    if (!id || id === lastSteeredId) return;
    pendingId = id;
    timer = setTimeout(() => {
      timer = null;
      if (pendingId !== id) return;
      pendingId = "";
      steer(completion);
    }, delayMs);
  }

  function setEnabled(on) {
    enabled = Boolean(on);
    setAutoSteerEnabled(enabled, storage);
    if (!enabled) clearTimer();
    bus.publish?.(TOPICS.RUNTIME_DRIVER_SET, { enabled });
  }

  const unsubPause = bus.subscribe?.(TOPICS.RUNTIME_DRIVER_SET, (p) => {
    if (p && typeof p === "object" && "enabled" in p) {
      enabled = Boolean(p.enabled);
      setAutoSteerEnabled(enabled, storage);
      if (!enabled) clearTimer();
    }
  });

  return {
    consider,
    setEnabled,
    isEnabled: () => enabled,
    dispose: () => {
      clearTimer();
      try {
        unsubPause?.();
      } catch {
        /* idempotent */
      }
    },
  };
}
