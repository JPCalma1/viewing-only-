/**
 * Fit camera near/far (+ flight) for owner STEP→glTF models.
 *
 * mm-scale bathroom/hotel STEP AABBs are often 10k–100k units across.
 * xeokit defaults (near=0.1, far=10000) put the camera outside the far
 * plane after flyTo — status says "Loaded — STEP on canvas" but the
 * viewport is pure black (employee WhatsApp video 2026-08-03).
 */

/**
 * @param {number[]|Float32Array|{0:number,1:number,2:number,3:number,4:number,5:number}|null|undefined} aabb
 * @returns {number}
 */
export function aabbDiagonal(aabb) {
  if (!aabb) return 0;
  const x0 = Number(aabb[0]);
  const y0 = Number(aabb[1]);
  const z0 = Number(aabb[2]);
  const x1 = Number(aabb[3]);
  const y1 = Number(aabb[4]);
  const z1 = Number(aabb[5]);
  if (![x0, y0, z0, x1, y1, z1].every(Number.isFinite)) return 0;
  return Math.hypot(x1 - x0, y1 - y0, z1 - z0);
}

/**
 * Expand perspective near/far so ``diag``-sized models stay in frustum.
 * @param {object|null|undefined} viewer
 * @param {number} diag
 */
export function expandPerspectiveForDiagonal(viewer, diag) {
  const d = Number(diag) || 0;
  if (!viewer?.camera?.perspective || d <= 0) return;
  const near = Math.min(Math.max(d / 10000, 0.01), d / 100);
  const far = Math.max(d * 100, 1e7);
  try {
    viewer.camera.perspective.near = near;
    viewer.camera.perspective.far = far;
  } catch {
    /* ignore */
  }
}

/**
 * Fit camera to a loaded glTF model (or its aabb) with mm-scale clip planes.
 * @param {object} viewer
 * @param {object|null|undefined} model
 * @returns {{ diag: number, fitted: boolean }}
 */
export function fitGltfModelInView(viewer, model) {
  if (!viewer) return { diag: 0, fitted: false };
  let aabb = null;
  try {
    aabb = model?.aabb || null;
  } catch {
    aabb = null;
  }
  if (!aabb) {
    try {
      aabb = viewer.scene?.getAABB?.(model?.id ? [model.id] : undefined);
    } catch {
      aabb = null;
    }
  }
  const diag = aabbDiagonal(aabb);
  expandPerspectiveForDiagonal(viewer, diag);
  // Opaque dark clear so transparent canvas doesn't read as "empty black".
  try {
    if (viewer.scene?.canvas) {
      viewer.scene.canvas.transparent = false;
      viewer.scene.canvas.backgroundColor = [0.06, 0.07, 0.09];
    }
  } catch {
    /* ignore */
  }
  let fitted = false;
  try {
    if (model && viewer.cameraFlight?.flyTo) {
      viewer.cameraFlight.flyTo(model);
      fitted = true;
    } else if (aabb && viewer.cameraFlight?.flyTo) {
      viewer.cameraFlight.flyTo({ aabb });
      fitted = true;
    }
  } catch {
    fitted = false;
  }
  return { diag, fitted };
}
