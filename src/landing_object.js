/**
 * landing_object.js -- procedural xeokit scene shown when the viewer opens
 * without a `?xkt=` or `?manifest=` URL param.
 *
 * Goal: when a user lands on https://www.mdcc.online with no bid loaded, the
 * canvas is NOT empty. They see a small, abstract architectural object that
 * conveys "this is a CAD pipeline, structure is being assembled here" without
 * pretending to be a specific building.
 *
 * Composition (read top-down):
 *   * 4 corner columns + 2 interior columns -- thin vertical cylinders
 *   * 3 horizontal floor plates at staggered Y, each smaller than the one
 *     below it (suggests a setback tower / staged distillation)
 *   * 1 accent block hovering above the topmost plate (the "signal" the
 *     pipeline extracts from the input)
 *   * Wireframe edges enabled everywhere for the CAD-drawing feel
 *
 * A slow camera orbit (~36 s per revolution) keeps the object alive without
 * being distracting. The orbit pauses when the tab is hidden.
 *
 * Returns a `dismiss()` function the caller invokes when a real bid loads,
 * so the landing geometry does not pollute the user's actual scene.
 */
import {
  Mesh,
  ReadableGeometry,
  PhongMaterial,
  EdgeMaterial,
  buildBoxGeometry,
  buildCylinderGeometry,
} from "@xeokit/xeokit-sdk";

import {
  LANDING_DEMO_HEADING,
  LANDING_DEMO_SUB,
} from "./product_chrome.js";

/** Caption element id — shared with calm-landing CSS / unit tests. */
export const LANDING_CAPTION_ID = "landing_caption";

/**
 * Pure caption copy for the cold landing. Heading + one subtitle only —
 * no CTAs, meta chips, or competing links (UAT calm-landing contract).
 * @returns {{ heading: string, sub: string }}
 */
export function landingCaptionCopy() {
  return {
    heading: LANDING_DEMO_HEADING,
    sub: LANDING_DEMO_SUB,
  };
}

/**
 * Build the abstract architectural object and start the orbit.
 * Idempotent: calling twice is a no-op (second call returns the first dismiss).
 *
 * @param {import("@xeokit/xeokit-sdk").Viewer} viewer
 * @returns {{ dismiss: () => void }}
 */
export function mountLandingObject(viewer) {
  if (viewer.__luxonLanding) {
    return viewer.__luxonLanding;
  }

  const scene = viewer.scene;
  const created = [];

  // ----- materials -------------------------------------------------------
  // Warm-white columns, neutral-grey plates, deep blue accent so the eye
  // lands on the apex. Glossiness kept low; we want CAD-print feel, not
  // marketing-render shine.
  const mPlinth = new PhongMaterial(scene, {
    id: "landingMatPlinth",
    diffuse: [0.30, 0.33, 0.38],
    specular: [0.05, 0.05, 0.06],
    shininess: 16,
    alpha: 1.0,
  });
  const mColumn = new PhongMaterial(scene, {
    id: "landingMatColumn",
    diffuse: [0.88, 0.90, 0.93],
    specular: [0.20, 0.22, 0.25],
    shininess: 24,
    alpha: 1.0,
  });
  const mPlateLow = new PhongMaterial(scene, {
    id: "landingMatPlateLow",
    diffuse: [0.55, 0.58, 0.63],
    specular: [0.10, 0.10, 0.12],
    shininess: 20,
    alpha: 1.0,
  });
  const mPlateMid = new PhongMaterial(scene, {
    id: "landingMatPlateMid",
    diffuse: [0.65, 0.68, 0.74],
    specular: [0.12, 0.12, 0.14],
    shininess: 20,
    alpha: 1.0,
  });
  const mPlateHigh = new PhongMaterial(scene, {
    id: "landingMatPlateHigh",
    diffuse: [0.75, 0.79, 0.86],
    specular: [0.14, 0.14, 0.16],
    shininess: 20,
    alpha: 1.0,
  });
  // Signature accent matches the "Send" / "Upload" button in the toolbar
  // (#2c5fb8) so the landing object reads as part of the same product, not
  // a decorative oddity.
  const mAccent = new PhongMaterial(scene, {
    id: "landingMatAccent",
    diffuse: [0.17, 0.37, 0.72],
    emissive: [0.05, 0.10, 0.20],
    specular: [0.30, 0.34, 0.42],
    shininess: 64,
    alpha: 1.0,
  });
  const edges = new EdgeMaterial(scene, {
    id: "landingEdges",
    edgeColor: [0.10, 0.12, 0.16],
    edgeAlpha: 0.85,
    edgeWidth: 1,
  });

  // ----- geometry helpers ------------------------------------------------
  function box(id, xSize, ySize, zSize) {
    return new ReadableGeometry(
      scene,
      buildBoxGeometry({ id, center: [0, 0, 0], xSize, ySize, zSize }),
    );
  }
  function cylinder(id, radius, height) {
    return new ReadableGeometry(
      scene,
      buildCylinderGeometry({
        id,
        radiusTop: radius,
        radiusBottom: radius,
        height,
        radialSegments: 24,
        heightSegments: 1,
        openEnded: false,
      }),
    );
  }

  // ----- the object ------------------------------------------------------
  // Coordinate convention: Y-up. Origin at the centre of the plinth's top
  // face. All meshes inherit edges + their per-element material.
  function add(opts) {
    const mesh = new Mesh(scene, {
      ...opts,
      edges: true,
      edgeMaterial: edges,
    });
    created.push(mesh);
  }

  // 1. Plinth -- the foundation the whole assembly sits on.
  const plinthThickness = 0.20;
  add({
    id: "landingPlinth",
    geometry: box("landingGeomPlinth", 6.0, plinthThickness, 6.0),
    material: mPlinth,
    position: [0, -plinthThickness / 2, 0],
  });

  // 2. Six columns -- four corners + two interior -- 2.0 units tall.
  const colH = 2.0;
  const colR = 0.10;
  const colGeom = cylinder("landingGeomColumn", colR, colH);
  const colPositions = [
    [-2.0, colH / 2, -2.0],
    [+2.0, colH / 2, -2.0],
    [-2.0, colH / 2, +2.0],
    [+2.0, colH / 2, +2.0],
    [-0.7, colH / 2, +0.0],
    [+0.7, colH / 2, +0.0],
  ];
  for (let i = 0; i < colPositions.length; i++) {
    add({
      id: `landingCol${i}`,
      geometry: colGeom,
      material: mColumn,
      position: colPositions[i],
    });
  }

  // 3. Three staggered floor plates -- each smaller, offset slightly, to
  //    suggest "setback" / "data distilling upward".
  const plateThickness = 0.10;
  // (xSize, zSize, yCentre, material, xOffset, zOffset, yawDeg)
  const plates = [
    [5.4, 5.4, 0.70, mPlateLow,  +0.00, +0.00,  0],
    [3.8, 3.8, 1.30, mPlateMid,  +0.10, -0.10, 12],
    [2.2, 2.2, 1.85, mPlateHigh, -0.10, +0.10, 24],
  ];
  for (let i = 0; i < plates.length; i++) {
    const [xs, zs, yc, mat, xo, zo, yaw] = plates[i];
    add({
      id: `landingPlate${i}`,
      geometry: box(`landingGeomPlate${i}`, xs, plateThickness, zs),
      material: mat,
      position: [xo, yc, zo],
      rotation: [0, yaw, 0],
    });
  }

  // 4. The accent block hovering above the top plate. Smaller than every
  //    other element so the eye reads it as "the answer extracted from the
  //    structure below".
  const accentSize = 0.55;
  add({
    id: "landingAccent",
    geometry: box("landingGeomAccent", accentSize, accentSize, accentSize),
    material: mAccent,
    position: [-0.10, 2.35, +0.10],
    rotation: [0, 30, 0],
  });

  // ----- camera & orbit --------------------------------------------------
  const camera = scene.camera;
  // Tuned empirically against a 16:9 canvas at common laptop widths so the
  // full assembly (plinth -> accent block) fits with margin, and the angle
  // is a 3/4 perspective rather than top-down (top-down hides the columns).
  const ORBIT_RADIUS = 13.0;
  const EYE_Y = 5.5;
  const LOOK = [0, 1.1, 0];
  camera.eye = [ORBIT_RADIUS, EYE_Y, ORBIT_RADIUS];
  camera.look = LOOK;
  camera.up = [0, 1, 0];
  // Slightly narrower FOV so the object reads tall instead of squat at the
  // chosen eye distance. xeokit defaults to 60 deg.
  camera.perspective.fov = 42;

  // 36 seconds per revolution -- noticeable motion, not dizzying. Pauses
  // when the tab is hidden (cheap power saving + Safari throttles hidden
  // rAF anyway, but this keeps the angle from "jumping" on resume).
  let angle = Math.PI / 4;
  let last = performance.now();
  let raf = 0;
  const RADIANS_PER_MS = (2 * Math.PI) / 36000;

  function tick(now) {
    if (!viewer.__luxonLanding) {
      return; // dismissed; bail
    }
    if (!document.hidden) {
      const dt = now - last;
      angle += dt * RADIANS_PER_MS;
      camera.eye = [
        Math.cos(angle) * ORBIT_RADIUS,
        EYE_Y,
        Math.sin(angle) * ORBIT_RADIUS,
      ];
      camera.look = LOOK;
    }
    last = now;
    raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);

  // ----- subtitle overlay ------------------------------------------------
  // A single thin caption underneath. Plain DOM so it scales with the page,
  // not the WebGL canvas. Designed to feel like a CAD title-block strip.
  // No buttons / meta CTAs — the welcome card owns the only primary action.
  const copy = landingCaptionCopy();
  const caption = document.createElement("div");
  caption.id = LANDING_CAPTION_ID;
  caption.setAttribute("aria-hidden", "true");
  const titleLine = document.createElement("div");
  titleLine.className = "landing-caption-line landing-caption-title";
  titleLine.textContent = copy.heading;
  const subLine = document.createElement("div");
  subLine.className = "landing-caption-line landing-caption-sub";
  subLine.textContent = copy.sub;
  caption.appendChild(titleLine);
  caption.appendChild(subLine);
  document.body.appendChild(caption);

  // ----- dismiss handle --------------------------------------------------
  function dismiss() {
    if (!viewer.__luxonLanding) {
      return;
    }
    viewer.__luxonLanding = null;
    cancelAnimationFrame(raf);
    for (const m of created) {
      try {
        m.destroy();
      } catch {
        /* mesh may be already torn down */
      }
    }
    if (caption.parentNode) {
      caption.parentNode.removeChild(caption);
    }
  }

  viewer.__luxonLanding = { dismiss };
  return viewer.__luxonLanding;
}
