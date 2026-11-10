/**
 * Fit #xeokit_canvas drawing buffer to its CSS box.
 *
 * ``body.has-shell #xeokit_canvas`` used ``height: auto`` with top/bottom.
 * For a replaced <canvas>, height:auto keeps the intrinsic bitmap height
 * (often 150px from first layout) — employees see a thin "glitch" strip even
 * when the STEP glTF model is fully loaded in the scene.
 */

/**
 * @param {object|null|undefined} viewer  xeokit Viewer (optional; CSS still fixed)
 * @param {{ document?: Document, window?: Window }} [opts]
 * @returns {{ cssW: number, cssH: number, attrW: number, attrH: number }}
 */
export function fitViewerCanvas(viewer, opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  const win = opts.window || (typeof window !== "undefined" ? window : null);
  const canvas =
    (viewer && viewer.scene && viewer.scene.canvas && viewer.scene.canvas.canvas) ||
    doc?.getElementById?.("xeokit_canvas") ||
    null;
  if (!canvas || !win) {
    return { cssW: 0, cssH: 0, attrW: 0, attrH: 0 };
  }
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(1, Math.round(rect.width || 0));
  const cssH = Math.max(1, Math.round(rect.height || 0));
  // If CSS still collapsed (height:auto + intrinsic 150), force a real viewport
  // height so the next attribute write has something to match.
  if (cssH <= 160) {
    try {
      canvas.style.height =
        "calc(100vh - var(--luxon-shell-dock-top, 72px) - var(--luxon-shell-bottom-h, var(--luxon-shell-strip-h, 40px)))";
    } catch {
      /* ignore */
    }
  }
  const rect2 = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect2.width || cssW));
  const h = Math.max(1, Math.round(rect2.height || cssH));
  const dpr = Math.max(1, Number(win.devicePixelRatio) || 1);
  const attrW = Math.max(1, Math.round(w * dpr));
  const attrH = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== attrW) canvas.width = attrW;
  if (canvas.height !== attrH) canvas.height = attrH;
  try {
    win.dispatchEvent(new Event("resize"));
  } catch {
    /* ignore */
  }
  return { cssW: w, cssH: h, attrW, attrH };
}
