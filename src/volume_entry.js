/**
 * WELL 16 — reader / GPS / explain leaves stay off the entry graph.
 * import() from stampVolumeReader. Never a static import from main.js.
 */
export const VOLUME_ENTRY_OFF = "import() — not main.js";
export const VOLUME_ENTRY_ATTR = "data-volume-entry";

export const VOLUME_ENTRY_LEAVES = Object.freeze([
  "volume_reader.js",
  "volume_gps.js",
  "volume_explain.js",
  "volume_help.js",
  "volume_reload.js",
  "volume_hit.js",
  "volume_ask.js",
  "arrival_reader.js",
]);

export function staticVolumeLeavesFromMain(mainSrc) {
  const src = String(mainSrc || "");
  if (!src) return [];
  return VOLUME_ENTRY_LEAVES.filter((name) => {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(
      `(?:from|import)\\s*["'][^"']*${esc}["']|import\\s+[^;\\n]*${esc}`,
    ).test(src);
  });
}

export function paintVolumeEntry(el, mainSrc) {
  if (!el) return el;
  const hit = staticVolumeLeavesFromMain(mainSrc);
  if (hit.length) el.setAttribute(VOLUME_ENTRY_ATTR, hit.join(" · "));
  else el.setAttribute(VOLUME_ENTRY_ATTR, VOLUME_ENTRY_OFF);
  return el;
}

export default { VOLUME_ENTRY_OFF, VOLUME_ENTRY_ATTR, paintVolumeEntry };
