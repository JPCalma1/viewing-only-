/** Tuesday Files face — this walk's join asked | admitted. I-01 only. */

import { JOIN_ADMITTED, JOIN_ASKED_LINE } from "./join_honesty.js";
import { paintSourceSealCell } from "./source_seal_face.js";
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

export const JOIN_GRAPH_DOES =
  "Join asked only when staged sha matches Graph sha256Hash.";
export const JOIN_GRAPH_NEXT = "Next: basename admitted until Graph sends sha256Hash.";
export const JOIN_GRAPH_BASIS = "Basis: quickXorHash is unread — never asked.";
export const JOIN_GRAPH_PATH = "Open Versions →";
export const JOIN_SKIP_DOES = "Named skip is a feed-gate quarantine or unread hash.";
export const JOIN_SKIP_NEXT = "Next: export or re-pull so Process can join.";
export const JOIN_SKIP_BASIS = "Basis: ingest contract — never green on skip.";
export const JOIN_SKIP_PATH = "Open Files →";

function joinGraphExplain() {
  return `${tr(JOIN_GRAPH_DOES)} ${tr(JOIN_GRAPH_NEXT)} ${tr(JOIN_GRAPH_BASIS)}`;
}

function joinSkipExplain() {
  return `${tr(JOIN_SKIP_DOES)} ${tr(JOIN_SKIP_NEXT)} ${tr(JOIN_SKIP_BASIS)}`;
}

function fileBase(name) {
  const n = String(name || "").trim();
  if (!n || n === "0") return "";
  const base = n.split("/").pop() || n;
  return base === "0" ? "" : base;
}

export function joinRowsFromRail(payload) {
  const pack = payload && typeof payload === "object" ? payload : {};
  const raw = Array.isArray(pack.steps) ? pack.steps : [];
  const process = raw.find((s) => s && s.id === "process") || {};
  const rows = Array.isArray(process.join_rows) ? process.join_rows : [];
  const out = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const name = fileBase(row.name);
    const join = String(row.join || "").trim();
    if (!name || !join) continue;
    out.push({
      name,
      join,
      staged_sha: String(row.staged_sha || ""),
      pull_sha: String(row.pull_sha || ""),
    });
  }
  return out;
}

export function skipRowsFromRail(payload) {
  const pack = payload && typeof payload === "object" ? payload : {};
  const raw = Array.isArray(pack.steps) ? pack.steps : [];
  const process = raw.find((s) => s && s.id === "process") || {};
  const skips = Array.isArray(process.skips) ? process.skips : [];
  const out = [];
  for (const rawName of skips) {
    const name = fileBase(rawName);
    if (name) out.push(name);
  }
  return out;
}

export function paintTuesdayFilesJoin(host, payload, opts = {}) {
  const doc = opts.document || host?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  let el = doc.querySelector("[data-role='tuesday-files-join']");
  if (!el) {
    el = doc.createElement("section");
    el.setAttribute("data-role", "tuesday-files-join");
    el.setAttribute("aria-label", tr(JOIN_ASKED_LINE));
    (host || doc.body).appendChild(el);
  }
  el.replaceChildren();
  const rows = joinRowsFromRail(payload);
  let admitted = 0;
  for (const row of rows) {
    const cell = doc.createElement("span");
    cell.setAttribute("data-file", row.name);
    paintSourceSealCell(cell, {
      status: "done",
      sha256: row.staged_sha,
      pull_sha256: row.pull_sha,
    });
    if (row.join === JOIN_ADMITTED) admitted += 1;
    el.appendChild(cell);
  }
  if (admitted) {
    el.setAttribute("data-join-explain", "1");
    el.setAttribute("title", joinGraphExplain());
    if (!el.querySelector("[data-join-path]")) {
      const btn = pathwayButton(tr(JOIN_GRAPH_PATH), { id: "versions" }, {
        document: doc,
        next: true,
      });
      if (btn) {
        btn.setAttribute("data-join-path", "1");
        el.appendChild(btn);
      }
    }
  } else {
    el.removeAttribute("data-join-explain");
    el.removeAttribute("title");
  }
  const skipNames = skipRowsFromRail(payload);
  for (const name of skipNames) {
    const cell = doc.createElement("span");
    cell.setAttribute("data-file", name);
    cell.setAttribute("data-skip", "1");
    cell.removeAttribute("data-ready");
    cell.removeAttribute("data-join");
    const line = `${tr("named skip")} · ${name}`;
    cell.textContent = line;
    cell.title = line;
    el.appendChild(cell);
  }
  if (skipNames.length) {
    el.setAttribute("data-skip-explain", "1");
    const skipTitle = joinSkipExplain();
    const prev = String(el.getAttribute("title") || "").trim();
    el.setAttribute("title", prev ? `${prev} ${skipTitle}` : skipTitle);
    if (!el.querySelector("[data-skip-path]")) {
      const btn = pathwayButton(tr(JOIN_SKIP_PATH), { id: "files" }, {
        document: doc,
        next: true,
      });
      if (btn) {
        btn.setAttribute("data-skip-path", "1");
        el.appendChild(btn);
      }
    }
  } else {
    el.removeAttribute("data-skip-explain");
  }
  return el;
}
