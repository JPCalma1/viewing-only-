/**
 * NS-249 round 1 (11-09 audit B4, R12): mount the canvas facts table beside the
 * canvas, from the open snapshot's component identity. Loaded with import() only
 * when the canvasFactsEnabled() opt-in is on; off, nothing mounts and the page is
 * exactly origin/main. Row actions steer the live scene through show_in_scene.
 */
import { tr } from "../i18n.js";
import { renderCanvasFactsTable } from "./canvas_facts_table.js";
import { showInScene } from "./show_in_scene.js";

const HOST_ATTR = "data-canvas-facts-host";
const NOT_READ = "not read";

/** First file · sheet · page citation in a component's links evidence. */
function firstCitation(links) {
  for (const link of Array.isArray(links) ? links : []) {
    const evidence = Array.isArray(link?.evidence) ? link.evidence : [];
    for (const cite of evidence) {
      const parts = [cite?.file, cite?.sheet, cite?.page]
        .map((v) => String(v || "").trim())
        .filter(Boolean);
      if (parts.length) return parts.join(" · ");
    }
  }
  return "";
}

/**
 * H6 NS-249: read the fields the published manifest really carries (schema 2:
 * component_key, bid, discipline, modality, mark, instance, links, decisions).
 * The earlier reader looked for fff/reading/where_from/name, none of which the
 * writer emits, so every row fell back to "Form / undecided". A field the
 * manifest does not carry reads "not read", never a guessed default.
 */
export function canvasFactsRowsFromManifest(manifest) {
  const comps = manifest?.component_identity?.components;
  if (!Array.isArray(comps)) return [];
  const rows = [];
  for (const comp of comps) {
    const key = String(comp?.component_key || "").trim();
    if (!key) continue;
    const modality = String(comp?.modality || "").trim();
    const mark = String(comp?.mark || "").trim();
    const decisions = Array.isArray(comp?.decisions) ? comp.decisions : [];
    const state = decisions.length ? String(decisions[0]?.state || "").trim() : "";
    rows.push({
      component_key: key,
      name: mark || key,
      fff: modality || NOT_READ,
      reading: state || NOT_READ,
      where_from: firstCitation(comp?.links) || NOT_READ,
    });
  }
  return rows;
}

function factsHost(doc) {
  const canvas = doc.getElementById?.("xeokit_canvas");
  if (!canvas || !canvas.parentNode) return null;
  let host = canvas.parentNode.querySelector(`:scope > [${HOST_ATTR}]`);
  if (!host) {
    host = doc.createElement("section");
    host.setAttribute(HOST_ATTR, "");
    host.setAttribute("aria-label", tr("Component facts"));
    host.className = "luxon-canvas-facts";
    canvas.insertAdjacentElement("afterend", host);
  }
  return host;
}

/**
 * Paint (or clear) the facts table beside #xeokit_canvas for the open snapshot.
 * A null/empty manifest removes the host; keyboard users Tab to each row's Open
 * button, which steers the live scene to that component.
 */
export function mountCanvasFactsTable(manifest, { doc = typeof document !== "undefined" ? document : null } = {}) {
  if (!doc) return null;
  const host = factsHost(doc);
  if (!host) return null;
  const rows = canvasFactsRowsFromManifest(manifest);
  if (!rows.length) {
    host.remove();
    return null;
  }
  return renderCanvasFactsTable(host, rows, {
    onSelect: (row) => {
      const viewer = typeof window !== "undefined" ? window.__luxon_viewer__ : null;
      const key = String(row?.component_key || "").trim();
      if (!viewer || !key) return;
      // H6 NS-249: Open steers, or — when show_in_scene refuses — says why with
      // its fix buttons, painted into the facts host (never a silent no-op).
      const refusalHost = doc.createElement("div");
      refusalHost.setAttribute("data-canvas-fact-refusal", key);
      for (const stale of [...host.querySelectorAll("[data-canvas-fact-refusal]")]) stale.remove();
      host.appendChild(refusalHost);
      try {
        showInScene(viewer, [`component:${key}`], { source: "user", host: refusalHost });
      } catch { /* steer is best-effort; a refusal still paints its reason */ }
    },
  });
}
