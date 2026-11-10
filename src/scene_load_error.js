/**
 * Recoverable scene-load error card.
 *
 * Objective (operator-frustration reduction): the #1 dead-end in the
 * viewer was a `.xkt` that 404s / CORS-fails / never finishes — the
 * canvas stayed blank forever with the only signal in the browser
 * console (after S11-6 retired the visible #status line). A site
 * operator would just see "nothing happened" and give up.
 *
 * This module paints a visible, dismissable card over the canvas with:
 *   - a plain-English reason,
 *   - a **Retry** button (re-attempts the same scene),
 *   - a **Back** button (returns to the bid/landing so they aren't stuck).
 *
 * It is idempotent (one card at a time) and self-clears when a scene
 * loads successfully. DOM-only, no framework.
 */

import { overlayButton } from "./overlay_ui.js";
import { markGeometryFailed } from "./viewer_geometry_state.js";
import { pathwayButton } from "./pathway_button.js";

const CARD_ID = "luxon-scene-load-error";

/**
 * Resolve the human reason + action label from a load-failure context.
 * Pure — exported for unit testing.
 *
 * @param {object} ctx
 * @param {"network"|"http"|"timeout"|"unknown"} [ctx.kind]
 * @param {number} [ctx.status]
 * @param {string} [ctx.detail]
 * @returns {{title: string, body: string}}
 */
export function resolveSceneErrorText({ kind, status, detail } = {}) {
  if (kind === "timeout") {
    return {
      title: "This scene is taking too long",
      body:
        "The 3D model hasn't finished loading. It may be very large, or the connection may have stalled. You can retry, or go back and pick another bid.",
    };
  }
  if (kind === "network") {
    return {
      title: "Couldn't reach the 3D model",
      body:
        "The model file couldn't be downloaded — usually a dropped connection or a storage/CDN access (CORS) issue. Check your connection and retry; if it persists, tell your administrator.",
    };
  }
  if (status === 403 || status === 401) {
    return {
      title: "Model not ready to open",
      body:
        "Often the 3D model isn't published yet — open Live Bid Package, run Process, then retry. If Process already finished, ask an admin about download access for this project.",
    };
  }
  if (status === 404) {
    return {
      title: "This scene's model isn't published",
      body:
        "The 3D model file is missing for this bid. It may not have finished publishing yet. Reload later, or pick another bid.",
    };
  }
  return {
    title: "This scene couldn't load",
    body:
      detail
        ? `The 3D model did not open (${detail}). Retry, or Open Versions / Open Live Bid Package.`
        : "The 3D model did not open. Retry, or Open Versions / Open Live Bid Package.",
  };
}

/**
 * Show the recoverable error card. Replaces any existing card.
 *
 * @param {object} opts
 * @param {HTMLElement} [opts.host]    container to mount into (defaults to canvas parent / body).
 * @param {string} [opts.sceneLabel]   human scene name for the header.
 * @param {object} [opts.context]      passed to resolveSceneErrorText.
 * @param {() => void} [opts.onRetry]  retry handler (renders a Retry button when provided).
 * @param {() => void} [opts.onBack]   back handler (renders a Back button when provided).
 * @param {Document} [opts.doc]        document (test injection).
 * @returns {HTMLElement|null}
 */
export function showSceneLoadError(opts = {}) {
  const doc = opts.doc || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  clearSceneLoadError(doc);

  const host =
    opts.host ||
    doc.getElementById("xeokit_canvas")?.parentElement ||
    doc.body;
  if (!host) return null;

  const { title, body } = resolveSceneErrorText(opts.context || {});
  const sceneLabel = String(opts.sceneLabel || "").trim();

  const card = doc.createElement("div");
  card.id = CARD_ID;
  card.setAttribute("role", "alertdialog");
  card.setAttribute("aria-label", title);
  card.setAttribute(
    "style",
    [
      "position:absolute",
      "left:50%",
      "top:50%",
      "transform:translate(-50%,-50%)",
      "z-index:9",
      "max-width:460px",
      "width:calc(100vw - 48px)",
      "padding:18px 20px",
      "background:rgba(24,20,22,0.95)",
      "border:1px solid #b3543f",
      "border-radius:10px",
      "box-shadow:0 8px 28px rgba(0,0,0,0.5)",
      "color:#f0e9e7",
      "font-family:system-ui,sans-serif",
      "font-size:var(--lux-fs-xs, 0.8rem)",
      "line-height:1.5",
      "backdrop-filter:blur(8px)",
      "pointer-events:auto",
      "text-align:left",
    ].join(";"),
  );

  const h = doc.createElement("div");
  h.textContent = title;
  h.setAttribute("style", "font-size:var(--lux-fs-md, 1rem);font-weight:600;color:#fff;margin-bottom:6px");

  const p = doc.createElement("div");
  p.textContent = body;
  p.setAttribute("style", "color:#d8cfcc;margin-bottom:14px");

  const row = doc.createElement("div");
  row.setAttribute("style", "display:flex;gap:8px;flex-wrap:wrap;align-items:center");

  function button(label, primary, onClick) {
    // Retry/back both dismiss the card; the next load attempt re-shows
    // it if it fails again.
    return overlayButton(doc, label, {
      primary,
      onClick: () => {
        try {
          onClick?.();
        } finally {
          clearSceneLoadError(doc);
        }
      },
    });
  }

  if (typeof opts.onRetry === "function") {
    row.appendChild(button("Retry", true, opts.onRetry));
  }
  if (typeof opts.onBack === "function") {
    row.appendChild(button("Back to bids", false, opts.onBack));
  }
  // Pathway without relying on #toggle_versions (Feedback 4.0 empty-Loaded).
  row.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
  row.appendChild(pathwayButton("Open Live Bid Package →", { id: "bid_upload" }));
  row.appendChild(pathwayButton("Open Help →", { id: "help" }));
  // Always offer a plain dismiss so the card can never trap the canvas.
  row.appendChild(button("Dismiss", false, () => {}));
  markGeometryFailed();

  if (sceneLabel) {
    const tag = doc.createElement("div");
    tag.textContent = `Scene: ${sceneLabel}`;
    tag.setAttribute("style", "color:#9a8f8c;font-size:var(--lux-fs-xs, 0.8rem);margin-bottom:10px");
    card.appendChild(h);
    card.appendChild(tag);
  } else {
    card.appendChild(h);
  }
  card.appendChild(p);
  card.appendChild(row);
  host.appendChild(card);
  // §28 R1 — the card reports itself: Platform Command's Failures today
  // reads this feed instead of waiting for a person to write in.
  try {
    const ctx = opts.context || {};
    void import("./viewer_failures.js").then((m) =>
      m.reportViewerFailure({
        surface: "3d_model",
        reason: title,
        http: ctx.status,
        file: sceneLabel,
        bid: opts.bid,
      }),
    );
  } catch {
    /* the report never disturbs the card it reports */
  }
  return card;
}

/** Remove the error card if present. Safe to call when absent. */
export function clearSceneLoadError(doc) {
  const d = doc || (typeof document !== "undefined" ? document : null);
  if (!d) return;
  const existing = d.getElementById(CARD_ID);
  if (existing && existing.parentElement) {
    existing.parentElement.removeChild(existing);
  }
}

export default { showSceneLoadError, clearSceneLoadError, resolveSceneErrorText };
