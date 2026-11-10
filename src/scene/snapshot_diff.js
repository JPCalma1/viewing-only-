/**
 * NS-220. Two runs of one bid, joined on component_key.
 * The page opt-in is off unless ?snapshot_diff=1, localStorage, or
 * window.__LUXON_SNAPSHOT_DIFF. Off leaves today's row diffs as they are.
 * A removed key is listed, not drawn from the other scene.
 */

import { tr } from "../i18n.js";
import { pathwayButton } from "../pathway_button.js";

const ON = new Set(["1", "true", "yes", "on"]);

function flagOn(raw) {
  return ON.has(String(raw ?? "").trim().toLowerCase());
}

function snapshotDiffEnabled(search) {
  try {
    if (typeof window !== "undefined" && flagOn(window.__LUXON_SNAPSHOT_DIFF)) return true;
    const params = new URLSearchParams(
      search != null ? String(search) : (typeof window !== "undefined" ? window.location?.search || "" : ""),
    );
    if (flagOn(params.get("snapshot_diff"))) return true;
    if (typeof window !== "undefined") return flagOn(window.localStorage?.getItem("luxon.snapshot_diff"));
  } catch {
    return false;
  }
  return false;
}

function indexRows(rows) {
  const out = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const key = String(row?.component_key || row?.componentKey || "").trim();
    if (!key) continue;
    out.set(key, String(row?.values_hash ?? row?.valuesHash ?? ""));
  }
  return out;
}

export function snapshotDiff(baseRows, nextRows, drawnKeys) {
  const base = indexRows(baseRows);
  const next = indexRows(nextRows);
  const added = [];
  const changed = [];
  const removed = [];
  const unchanged = [];
  const keys = [...new Set([...base.keys(), ...next.keys()])].sort();
  for (const key of keys) {
    const inBase = base.has(key);
    const inNext = next.has(key);
    if (inNext && !inBase) added.push(key);
    else if (inBase && !inNext) removed.push(key);
    else if (base.get(key) !== next.get(key)) changed.push(key);
    else unchanged.push(key);
  }
  const drawn = new Set((drawnKeys || []).map((key) => String(key || "").trim()).filter(Boolean));
  const moved = [...added, ...changed, ...removed];
  const notDrawn = moved.filter((key) => !drawn.has(key));
  return { added, changed, removed, unchanged, notDrawn };
}

export function paintSnapshotDiff(host, diff, opts = {}) {
  if (!host || !diff) return null;
  const doc = opts.document || host.ownerDocument || document;
  const el = doc.createElement("div");
  el.setAttribute("data-snapshot-diff", "1");
  const legend = doc.createElement("div");
  legend.setAttribute("data-snapshot-legend", "1");
  for (const role of ["added", "changed", "removed"]) {
    const name = doc.createElement("span");
    name.dataset.snapshotRole = role;
    name.textContent = tr(role);
    legend.appendChild(name);
  }
  el.appendChild(legend);
  const picked = new Set((opts.preselected || []).map((key) => String(key || "")));
  for (const role of ["added", "changed", "removed"]) {
    for (const key of diff[role] || []) {
      const row = doc.createElement("div");
      row.dataset.snapshotRow = key;
      row.dataset.snapshotRole = role;
      if (picked.has(key)) row.dataset.snapshotSelected = "1";
      const words = doc.createElement("span");
      words.textContent = `${tr(role)} ${key}`;
      row.appendChild(words);
      if (role === "removed") {
        const note = doc.createElement("span");
        note.textContent = tr("shown in run A");
        row.appendChild(note);
        row.appendChild(pathwayButton("Open Versions", { id: "versions" }, { document: doc }));
      }
      el.appendChild(row);
    }
  }
  const missing = doc.createElement("div");
  missing.setAttribute("data-snapshot-not-drawn", "1");
  missing.textContent = `${tr("not drawn")}: ${(diff.notDrawn || []).length}`;
  el.appendChild(missing);
  host.appendChild(el);
  const canvas = opts.canvas;
  if (canvas) {
    const missingSet = new Set(diff.notDrawn || []);
    for (const role of ["added", "changed", "removed"]) {
      for (const key of diff[role] || []) {
        if (missingSet.has(key)) continue;
        const mark = doc.createElement("span");
        mark.dataset.snapshotKey = key;
        mark.dataset.snapshotRole = role;
        canvas.appendChild(mark);
      }
    }
  }
  return el;
}

export function paintSnapshotDiffIfEnabled(host, baseRows, nextRows, drawnKeys, opts = {}) {
  if (!snapshotDiffEnabled(opts.search)) return null;
  if (!Array.isArray(baseRows) || !Array.isArray(nextRows)) return null;
  return paintSnapshotDiff(host, snapshotDiff(baseRows, nextRows, drawnKeys), opts);
}
