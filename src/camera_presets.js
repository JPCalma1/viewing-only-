/**
 * S8-A2 — Camera presets + smoother controls.
 *
 * Pure pose helpers compute (eye, look, up) from a scene AABB, plus a
 * thin imperative ``applyCameraPose`` that delegates to xeokit's
 * ``cameraFlight.flyTo``. Splitting the pure side keeps the unit
 * tests trivial and makes preset behaviour reviewable.
 *
 * Why these five poses: every employee asked for "show me from the
 * top / iso / front" affordances. The five canonical poses
 * (Top / Iso / Front / Right / Fit) cover the 90% case; project-
 * specific presets can be added in S10 by reading manifest config.
 *
 * Smoother controls: ``tuneCameraControl`` sets gentle inertia values
 * on xeokit's CameraControl. Default values are tuned conservatively
 * so they don't surprise existing users; tests assert the keys we set
 * but never the precise numbers (those can drift without breaking
 * behaviour).
 */

/** Default fly duration (seconds). xeokit takes seconds, not ms. */
export const DEFAULT_FLY_DURATION_SECONDS = 0.75;

/** Return a vec3 ``add(a, b)`` */
function vAdd(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

/** Return ``scale * vec`` */
function vScale(vec, scale) {
  return [vec[0] * scale, vec[1] * scale, vec[2] * scale];
}

/** Return the AABB centre as ``[x, y, z]`` */
export function aabbCenter(aabb) {
  if (!Array.isArray(aabb) || aabb.length < 6) return [0, 0, 0];
  return [
    (Number(aabb[0]) + Number(aabb[3])) / 2,
    (Number(aabb[1]) + Number(aabb[4])) / 2,
    (Number(aabb[2]) + Number(aabb[5])) / 2,
  ];
}

/** Return the longest axis size of the AABB. */
export function aabbSize(aabb) {
  if (!Array.isArray(aabb) || aabb.length < 6) return 1;
  const dx = Math.abs(Number(aabb[3]) - Number(aabb[0]));
  const dy = Math.abs(Number(aabb[4]) - Number(aabb[1]));
  const dz = Math.abs(Number(aabb[5]) - Number(aabb[2]));
  return Math.max(dx, dy, dz, 1);
}

/** Top-down (looking down the negative Z axis) pose. */
export function cameraPoseTop(aabb) {
  const c = aabbCenter(aabb);
  const r = aabbSize(aabb) * 1.5;
  return {
    eye: vAdd(c, [0, 0, r]),
    look: c,
    up: [0, 1, 0],
  };
}

/** Isometric pose looking at the centre. */
export function cameraPoseIso(aabb) {
  const c = aabbCenter(aabb);
  const r = aabbSize(aabb);
  const offset = vScale([1, 1, 1], r * 1.2);
  return {
    eye: vAdd(c, offset),
    look: c,
    up: [0, 0, 1],
  };
}

/** Front elevation (looking along +Y towards origin). */
export function cameraPoseFront(aabb) {
  const c = aabbCenter(aabb);
  const r = aabbSize(aabb) * 1.6;
  return {
    eye: vAdd(c, [0, -r, 0]),
    look: c,
    up: [0, 0, 1],
  };
}

/** Right elevation (looking along -X towards origin). */
export function cameraPoseRight(aabb) {
  const c = aabbCenter(aabb);
  const r = aabbSize(aabb) * 1.6;
  return {
    eye: vAdd(c, [r, 0, 0]),
    look: c,
    up: [0, 0, 1],
  };
}

/**
 * "Fit scene" — xeokit's ``cameraFlight.flyTo`` accepts the scene
 * model directly and computes its own pose, so we expose a marker
 * pose with ``fitScene=true`` and the caller pipes the sceneModel
 * (or the viewer's full AABB) through.
 */
export function cameraPoseFit() {
  return { fitScene: true };
}

/** All preset poses in canonical UI order. */
export const CAMERA_PRESETS = Object.freeze([
  { id: "top", label: "Top", build: cameraPoseTop },
  { id: "iso", label: "Iso", build: cameraPoseIso },
  { id: "front", label: "Front", build: cameraPoseFront },
  { id: "right", label: "Right", build: cameraPoseRight },
  { id: "fit", label: "Fit", build: cameraPoseFit },
]);

/**
 * Apply a pose to the live viewer. Safe to call any time; a null
 * viewer or a missing cameraFlight makes this a no-op.
 *
 * For ``fitScene`` poses the caller must supply the ``sceneModel``
 * (or any object xeokit's ``flyTo`` can fit). For the rest, we pass
 * ``{ eye, look, up, duration }``.
 *
 * @param {{ cameraFlight?: { flyTo?: Function } } | null} viewer
 * @param {object} pose
 * @param {{ sceneModel?: unknown, durationSeconds?: number }} [opts]
 */
export function applyCameraPose(viewer, pose, opts = {}) {
  if (!viewer || !viewer.cameraFlight || typeof viewer.cameraFlight.flyTo !== "function") {
    return false;
  }
  const duration = Number.isFinite(opts.durationSeconds)
    ? Number(opts.durationSeconds)
    : DEFAULT_FLY_DURATION_SECONDS;
  try {
    if (pose && pose.fitScene) {
      if (opts.sceneModel) {
        viewer.cameraFlight.flyTo({ aabb: undefined, projection: undefined, duration }, () => {});
        viewer.cameraFlight.flyTo(opts.sceneModel);
      } else {
        viewer.cameraFlight.flyTo({ duration });
      }
      return true;
    }
    if (!pose || !pose.eye || !pose.look || !pose.up) return false;
    viewer.cameraFlight.flyTo({
      eye: pose.eye,
      look: pose.look,
      up: pose.up,
      duration,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Apply gentle inertia values to xeokit's CameraControl. Pure setter;
 * safe on any viewer object that exposes ``cameraControl``.
 */
export function tuneCameraControl(viewer, overrides = {}) {
  if (!viewer || !viewer.cameraControl || typeof viewer.cameraControl !== "object") {
    return false;
  }
  const defaults = {
    panInertia: 0.45,
    dollyInertia: 0.4,
    rotateInertia: 0.4,
    keyboardEnabled: true,
  };
  const merged = { ...defaults, ...overrides };
  try {
    for (const [key, value] of Object.entries(merged)) {
      if (key in viewer.cameraControl) {
        viewer.cameraControl[key] = value;
      }
    }
    return true;
  } catch {
    return false;
  }
}

/** Look up one preset by id. Returns the Iso preset as a safe default. */
export function getCameraPreset(id) {
  const wanted = String(id || "").toLowerCase().trim();
  return CAMERA_PRESETS.find((p) => p.id === wanted) || CAMERA_PRESETS[1];
}

// --- Camera projection (perspective <-> axonometric/ortho) -----------------
// xeokit's Camera defaults to "perspective" (lines converge, far shrinks). An
// engineering/DFMA review usually wants "ortho" — a true axonometric, parallel
// projection where edges stay parallel and the model reads true-to-scale. These
// helpers are imperative but viewer-shape-tolerant so they unit-test with a
// plain fake camera and never throw on a half-built viewer.

/** Camera projection modes xeokit's Camera understands here. */
export const PROJECTION_PERSPECTIVE = "perspective";
export const PROJECTION_ORTHO = "ortho";

/**
 * Read the live camera projection, defaulting to perspective (xeokit's default)
 * whenever the viewer/camera isn't ready. Never throws.
 * @param {{ camera?: { projection?: string } } | null} viewer
 * @returns {"perspective"|"ortho"}
 */
export function getCameraProjection(viewer) {
  try {
    const p = viewer && viewer.camera ? String(viewer.camera.projection || "") : "";
    return p === PROJECTION_ORTHO ? PROJECTION_ORTHO : PROJECTION_PERSPECTIVE;
  } catch {
    return PROJECTION_PERSPECTIVE;
  }
}

/**
 * Set the camera projection (`"ortho"` => axonometric). Safe no-op on a null
 * viewer/camera. Returns the applied projection, or null if it couldn't apply.
 * @param {{ camera?: { projection?: string } } | null} viewer
 * @param {string} projection
 * @returns {"perspective"|"ortho"|null}
 */
export function setCameraProjection(viewer, projection) {
  if (!viewer || !viewer.camera) return null;
  const next = projection === PROJECTION_ORTHO ? PROJECTION_ORTHO : PROJECTION_PERSPECTIVE;
  try {
    viewer.camera.projection = next;
    return next;
  } catch {
    return null;
  }
}

/**
 * Flip perspective <-> ortho and apply it. Returns the NEW projection (or the
 * unchanged current one when the viewer isn't ready).
 * @param {{ camera?: { projection?: string } } | null} viewer
 * @returns {"perspective"|"ortho"}
 */
export function toggleCameraProjection(viewer) {
  const current = getCameraProjection(viewer);
  const next = current === PROJECTION_ORTHO ? PROJECTION_PERSPECTIVE : PROJECTION_ORTHO;
  return setCameraProjection(viewer, next) || current;
}

/** Short toolbar label for a projection ("Persp" / "Ortho"). */
export function projectionLabel(projection) {
  return projection === PROJECTION_ORTHO ? "Ortho" : "Persp";
}
