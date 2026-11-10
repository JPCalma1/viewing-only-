/**
 * Stale map on the delta banner — what the changed files invalidate
 * (RECONCILIATION_LOOP.md §4; FABLE_3_0 C1 · goal G3).
 *
 * The picker already says "3 files changed since your last pull". This leaf
 * asks the gateway what Process read from those files and adds one line:
 * "→ touches 2 RCD¹ rows · 1 decision (1 committed over a changed drawing) ·
 * 1 part" with a door per touched table. Counts, never a percent. Read-only;
 * a person still pulls and re-approves.
 */

import { tr } from "../i18n.js";
import { resolveGatewayAuth } from "../gateway_settings.js";
import { pathwayButton } from "../pathway_button.js";
import { prefixFromBidContext } from "../open_stamps.js";
import { noteStaleMap } from "../stale_map_state.js";

export const STALE_MAP_ATTR = "data-stale-map";

const DOOR_LABELS = Object.freeze({
  rcd: "Open RCD →",
  decision_space: "Open Decision Space →",
  components: "Open STEP library →",
  outputs: "Open Outputs →",
  manufacturing: "Open Platform Command →",
});

/** Names of the files a delta says changed (revised · superseded · removed). */
export function changedNamesFromDelta(delta) {
  const out = new Set();
  for (const kind of ["revised", "superseded", "removed"]) {
    for (const it of (delta && delta[kind]) || []) {
      const name = it?.entry?.name || it?.live?.name || it?.name || "";
      if (name) out.add(String(name));
    }
  }
  return [...out];
}

/**
 * POST /v1/runtime/stale-map — never throws; null when the gateway is not configured or refuses.
 * @param {string} prefix
 * @param {string[]} changed
 * @param {{ fetchImpl?: typeof fetch }} [opts]
 */
export async function fetchStaleMap(prefix, changed, opts = {}) {
  if (!prefix || !changed?.length) return null;
  try {
    const auth = await resolveGatewayAuth();
    if (!auth?.configured) return null;
    const doFetch = opts.fetchImpl || fetch;
    const base = String(auth.gatewayUrl || "").replace(/\/+$/, "");
    const r = await doFetch(`${base}/v1/runtime/stale-map`, {
      method: "POST",
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ key_prefix: prefix, changed: changed.slice(0, 500) }),
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

/**
 * Paint (idempotent) the stale-map line + doors under the delta banner.
 * @param {HTMLElement|null} deltaEl
 * @param {object|null} map stale.map.v1
 * @param {{ document?: Document }} [opts]
 */
export function paintStaleMap(deltaEl, map, opts = {}) {
  if (!deltaEl) return null;
  const doc = opts.document || deltaEl.ownerDocument || document;
  deltaEl.querySelector(`[${STALE_MAP_ATTR}]`)?.remove();
  const line = String(map?.line || "").trim();
  if (!line) return null;
  const wrap = doc.createElement("div");
  wrap.setAttribute(STALE_MAP_ATTR, "1");
  wrap.className = "luxon-wsp-delta__stale";
  wrap.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:var(--lux-fs-sm, 0.875rem);margin-top:4px";
  const text = doc.createElement("span");
  text.dataset.staleMapLine = "1";
  text.textContent = tr(line);
  wrap.appendChild(text);
  const review = String(map?.review_line || "").trim();
  if (review) {
    const rev = doc.createElement("span");
    rev.setAttribute("data-stale-map-review", "1");
    rev.textContent = review;
    wrap.appendChild(rev);
  }
  for (const door of map?.doors || []) {
    const label = DOOR_LABELS[door];
    if (!label) continue;
    try {
      wrap.appendChild(pathwayButton(tr(label), { id: door }, { document: doc }));
    } catch {
      /* pathway is best-effort */
    }
  }
  deltaEl.appendChild(wrap);
  return wrap;
}

/**
 * After the delta banner painted: ask, then say. Best-effort — a miss paints nothing.
 * @param {HTMLElement|null} deltaEl
 * @param {object|null} delta
 * @param {{ prefix?: string, ctx?: object|null, fetchImpl?: typeof fetch, document?: Document }} [opts]
 */
export async function mountStaleMap(deltaEl, delta, opts = {}) {
  if (!deltaEl || !delta || !(Number(delta.changedCount) > 0)) return null;
  const prefix = String(opts.prefix || prefixFromBidContext(opts.ctx || null) || "").trim();
  const changed = changedNamesFromDelta(delta);
  const map = await fetchStaleMap(prefix, changed, { fetchImpl: opts.fetchImpl });
  noteStaleMap(map); // Chat "what changed since my pull" recites this — no second fetch
  if (deltaEl.isConnected === false) return null;
  return paintStaleMap(deltaEl, map, { document: opts.document });
}

