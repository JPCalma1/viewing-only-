/**
 * Geometry ↔ ledger counts (TARGET_STATE P9 · SPF-3).
 *
 * Decision Space summary + Tech Console: rows · objects · orphans a · b ·
 * skew none|named. Counts, never a percent. Absent snapshot is not zeroes.
 */

import { tr } from "./i18n.js";
import { fetchGeometryLedger } from "./geometry_ledger_fetch.js";

export const GEOMETRY_LEDGER_ABSENT_LINE = "No scene for this Open yet.";
export const GEOMETRY_LEDGER_UNREAD_LINE =
  "Could not read geometry ledger — sign in.";

function _count(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function geometryLedgerLine(payload) {
  if (!payload || payload.unread) return tr(GEOMETRY_LEDGER_UNREAD_LINE);
  if (!payload.present) return tr(GEOMETRY_LEDGER_ABSENT_LINE);
  const c = payload.counts && typeof payload.counts === "object" ? payload.counts : {};
  const skew = payload.skew ? tr("named") : tr("none");
  const head = tr("geometry: {rows} rows · {objects} objects · orphans {a} · {b} · skew {skew}")
    .replace("{rows}", String(_count(c.rows_with_geometry)))
    .replace("{objects}", String(_count(c.scene_objects)))
    .replace("{a}", String(_count(c.orphan_rows)))
    .replace("{b}", String(_count(c.orphan_objects)))
    .replace("{skew}", skew);
  const led = String(payload.ledger_revision || "").trim();
  const scn = String(payload.scene_revision || "").trim();
  if (!led && !scn) return head;
  const rev = tr("ledger {led} · scene {scn}").replace("{led}", led).replace("{scn}", scn);
  return `${head} (${rev})`;
}

export function paintGeometryLedgerLine(host, payload) {
  if (!host) return null;
  let el = host.querySelector("[data-geometry-ledger]");
  if (!el) {
    el = document.createElement("div");
    el.className = "step-dec-summary";
    el.setAttribute("data-geometry-ledger", "1");
    host.appendChild(el);
  }
  el.textContent = geometryLedgerLine(payload);
  return el;
}

export function renderGeometryLedgerCard(payload, opts = {}) {
  const card = document.createElement("section");
  card.className = "tc-card";
  card.setAttribute("data-geometry-ledger", "1");
  card.setAttribute("aria-label", tr("Geometry ledger"));
  const h = document.createElement("h2");
  h.textContent = tr("Geometry ledger");
  card.appendChild(h);
  const prefix = String(opts.prefix || "").trim();
  if (prefix) {
    const note = document.createElement("p");
    note.className = "tc-note";
    note.textContent = prefix;
    card.appendChild(note);
  }
  const line = document.createElement("p");
  line.className = payload && payload.unread ? "tc-warn" : "tc-note";
  line.textContent = geometryLedgerLine(payload && prefix ? payload : { present: false });
  card.appendChild(line);
  if (payload && payload.unread && typeof opts.onSignIn === "function") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = tr("Sign in");
    btn.setAttribute("aria-label", tr("Sign in"));
    btn.addEventListener("click", () => opts.onSignIn());
    card.appendChild(btn);
  }
  return card;
}

export async function refreshGeometryLedgerFace(host, prefix, opts = {}) {
  if (!host) return null;
  const payload = await fetchGeometryLedger(prefix, opts).catch(() => ({
    kind: "geometry_ledger.v1",
    present: false,
  }));
  return paintGeometryLedgerLine(host, payload);
}
