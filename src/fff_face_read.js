/**
 * U-1 — every pickable object / row reads Form · Formless · Fix.
 * Authored dfma_modality wins. Lean is a reading. No fourth F.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

export const FFF_MODALITIES = Object.freeze(["form", "formless", "fix"]);

export const FFF_FACE_LABEL = Object.freeze({
  form: "Form",
  formless: "Formless",
  fix: "Fix",
});

export const FFF_UNREAD_LINE = "FFF unread — authored modality missing";

/**
 * @param {unknown} raw
 * @returns {""|"form"|"formless"|"fix"}
 */
export function normalizeFff(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "form" || s === "formless" || s === "fix") return s;
  return "";
}

/**
 * @param {unknown} entry decision / scene row
 * @param {{ mu?: { fff?: string } }|null|undefined} [opts]
 * @returns {{ f: ""|"form"|"formless"|"fix", source: "authored"|"lean"|"unread", label: string }}
 */
function fieldToken(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function readFffFace(entry, opts) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const mu = opts && typeof opts === "object" ? opts.mu : null;
  const muAuthored = normalizeFff(mu && typeof mu === "object" ? mu.fff : "");
  const rowTokens = [fieldToken(e.dfma_modality), fieldToken(p.dfma_modality)].filter(Boolean);
  const rowAuthored = rowTokens.map((token) => normalizeFff(token)).find(Boolean) || "";
  if (rowAuthored) {
    return { f: rowAuthored, source: "authored", label: FFF_FACE_LABEL[rowAuthored] };
  }
  // Authored always wins: an MU-authored F beats a row placeholder such as "unknown".
  if (muAuthored) {
    return { f: muAuthored, source: "authored", label: FFF_FACE_LABEL[muAuthored] };
  }
  // A present field that is not form / formless / fix is not a guess.
  if (rowTokens.length) {
    return { f: "", source: "unknown", label: "not set", firstMove: "Author the modality" };
  }
  const lean =
    normalizeFff(p.fff_lean) || normalizeFff(p.fff) || normalizeFff(e.fff_lean);
  if (lean) {
    return { f: lean, source: "lean", label: FFF_FACE_LABEL[lean] };
  }
  return { f: "", source: "unread", label: "unread" };
}

/**
 * @param {{ f?: string, source?: string, label?: string }|null|undefined} read
 * @returns {string}
 */
export function fffFaceLine(read) {
  if (read?.source === "unknown") {
    return `${tr("not set")} — ${tr(read.firstMove || "Author the modality")}`;
  }
  if (!read || !read.f) return tr(FFF_UNREAD_LINE);
  const label = tr(read.label || FFF_FACE_LABEL[read.f] || read.f);
  if (read.source === "authored") return label;
  return tr("{f} (lean)").replace("{f}", label);
}

/**
 * Paint the grammar on an Open/Decide host. Never a fourth F.
 * @param {HTMLElement|null} host
 * @param {{ fff?: string, fffSource?: string, fffLine?: string }|null|undefined} glance
 * @param {Document|null|undefined} doc
 */
export function paintFffFaceLine(host, glance, doc) {
  if (!host || !doc?.createElement) return null;
  const line = doc.createElement("div");
  line.dataset.fffFace = String(glance?.fffSource || "unread");
  line.dataset.fffModality = String(glance?.fff || "unread");
  line.style.cssText = "margin:0 0 6px;letter-spacing:.02em";
  line.textContent = String(glance?.fffLine || "").trim() || tr(FFF_UNREAD_LINE);
  if (glance?.fffSource === "unknown") {
    line.append(pathwayButton("Re-Process", { id: "versions" }, { quiet: true, document: doc }));
  }
  host.appendChild(line);
  return line;
}

export default { readFffFace, fffFaceLine, normalizeFff, paintFffFaceLine };
