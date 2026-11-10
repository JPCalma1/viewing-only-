/**
 * Pill-system census — TARGET_STATE P6 T1.
 *
 * A system is a CSS class family whose selector contains pill|chip|badge
 * and is defined in src or index.html. Containers (*chips, *chip-row, …)
 * and the blessed `luxon-pill` are not legacy systems.
 * Before count is locked; T1 ends when scanLegacyPillSystems() === [].
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export const BLESSED_PILL = "luxon-pill";

const SEL = /\.([A-Za-z][A-Za-z0-9_-]*(?:pill|chip|badge)[A-Za-z0-9_-]*)\s*\{/gi;
const CONTAINER =
  /(chips|badges|pills|chip-row|chip-label|chip-remove|chip-slot|chip-host|params-chip-slot|filter-chips)$/i;
const MERGE = Object.freeze({
  "id-header-chip": "id-header-pill",
  "velocity-badge": "status-badge",
  "doc-lineage-badge": "doc-badge",
  "llm-box-params-chip": "llm-box-chip",
});

/** Style-defined families on main at the T1 census (P6 hop 13). */
export const PILL_SYSTEMS_BEFORE = Object.freeze([
  "asm-masterlist__chip",
  "boq-badge",
  "components-funnel-pill",
  "components-img-badge",
  "components-stage-badge",
  "cp-chip",
  "decision-strip-pill",
  "dfma-badge",
  "doc-badge",
  "doc-pill",
  "ea-layer-pill",
  "ea-ops-badge",
  "ea-pill",
  "ea-status-badge",
  "fff-depth__chip",
  "id-header-pill",
  "ingest-pill",
  "llm-box-chip",
  "luxon-back-chip",
  "luxon-wsp-chip",
  "notif-chip",
  "notif-pill",
  "outputs-summary-chip",
  "owner-step-lib__badge",
  "pp-chip",
  "rcd-fab-chip",
  "reuse-class-pill",
  "scene-box-pill",
  "sos-metrics-chip",
  "sos-upstream-chip",
  "spine-posture-pill",
  "spine-rcd-chip",
  "spine-waiting-chip",
  "status-badge",
  "step-dec-pill",
  "vacc-badge",
  "vcat-chip",
  "vcat-part-chip",
]);

export const PILL_SYSTEMS_BEFORE_COUNT = 38;

/**
 * T1 family leftover is gone (hop 86 retired `boq-badge`; R9 retired
 * `scene-tab-badge` → `scene-tab-size`). Official className sites are **0**.
 * Not a §7 Decided: line.
 */
export const T1_SAY_BLOCKED_FAMILY = "";
/** Official T1 className leftover file after the boq-badge retire. */
export const T1_SAY_BLOCKED_CLASSNAME_FILE = "";
export const T1_OFFICIAL_SITES = 0;
export const PILL_SYSTEMS_RETIRED = Object.freeze([
  "boq-badge",
  "decision-strip-pill",
  "reuse-class-pill",
  "fff-depth__chip",
  "rcd-fab-chip",
  "asm-masterlist__chip",
  "pp-chip",
  "cp-chip",
  "components-img-badge",
  "components-stage-badge",
  "components-funnel-pill",
  "doc-pill",
  "doc-badge",
  "ea-layer-pill",
  "ea-ops-badge",
  "luxon-wsp-chip",
  "sos-upstream-chip",
  "luxon-back-chip",
  "notif-chip",
  "notif-pill",
  "scene-box-pill",
  "status-badge",
  "llm-box-chip",
  "dfma-badge",
  "sos-metrics-chip",
  "vcat-part-chip",
  "vcat-chip",
  "vacc-badge",
  "ingest-pill",
  "step-dec-pill",
  "spine-waiting-chip",
  "id-header-pill",
  "spine-posture-pill",
  "ea-pill",
  "ea-status-badge",
  "outputs-summary-chip",
  "owner-step-lib__badge",
  "spine-rcd-chip",
]);

export function currentLegacyPillSystems() {
  return PILL_SYSTEMS_BEFORE.filter((id) => !PILL_SYSTEMS_RETIRED.includes(id));
}

function stem(cls) {
  const t = String(cls || "").toLowerCase().replace(/--[a-z0-9-]+$/, "");
  const m = t.match(/^(.*?(?:pill|chip|badge))/);
  return m ? m[1] : t;
}

function scanFile(path, viewerRoot, add) {
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return;
  }
  SEL.lastIndex = 0;
  let m;
  while ((m = SEL.exec(text))) {
    const cls = m[1];
    if (CONTAINER.test(cls)) continue;
    const id = stem(cls);
    if (id === BLESSED_PILL || id === "lux-r-pill") continue;
    add(MERGE[id] || id, relative(viewerRoot, path));
  }
}

/**
 * @param {string} viewerRoot  app/xeokit-viewer
 * @returns {string[]} sorted legacy system ids
 */
export function scanLegacyPillSystems(viewerRoot) {
  const hits = new Map();
  const add = (id) => {
    if (!hits.has(id)) hits.set(id, true);
  };
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === "__tests__" || name === "i18n" || name === "node_modules") continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(js|css|html)$/.test(name)) scanFile(p, viewerRoot, add);
    }
  };
  walk(join(viewerRoot, "src"));
  scanFile(join(viewerRoot, "index.html"), viewerRoot, add);
  return [...hits.keys()].sort();
}
