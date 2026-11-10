/**
 * Check library — the server-lane feed revision check (B4), human-triggered.
 *
 * One button on the fleet summary line: for each fleet row (bounded), ask
 * GET /v1/workspace/sharepoint/feed-revision?prefix= whether the library
 * changed since that bid's pull, then re-read the fleet so the Turn column
 * says it. 503 = lane off — said once, with the fix. Never a walker: nothing
 * runs without the click; nothing is pulled, processed or written.
 */

import { tr } from "./i18n.js";

export const CHECK_LIBRARY_MAX_BIDS = 12;
/** Live wait is SITE_IDS (sites:0) — never invent ENABLED or credentials missing. */
export const LANE_OFF_SITE_IDS_COPY =
  "Check library waits — IT adds OPENCLAW_SHAREPOINT_SITE_IDS. The picker still compares when you open From SharePoint.";
export const LANE_OFF_CREDENTIALS_COPY =
  "Check library waits — OPENCLAW_SHAREPOINT_ENABLED or the app credentials are not set. The picker still compares when you open From SharePoint.";
export const LANE_OFF_COPY = LANE_OFF_SITE_IDS_COPY;

export function laneOffLine(status) {
  const sites = Number(status?.sites);
  if (Number.isFinite(sites) && sites === 0) return tr(LANE_OFF_SITE_IDS_COPY);
  if (status && status.enabled === false && sites > 0) return tr(LANE_OFF_CREDENTIALS_COPY);
  return tr(LANE_OFF_SITE_IDS_COPY);
}

async function _gw(path, init = {}, getOpenBid = "") {
  const { gatewayFetch } = await import("./gateway/client.js");
  return gatewayFetch(path, init, { getOpenBid, panel: "feed_revision" });
}

/**
 * Check one bid. Returns the reading, or `{ laneOff: true }` on 503, or null on other failures.
 * @param {string} prefix
 * @param {{ fetchImpl?: Function, getOpenBid?: (() => string)|string }} [opts]
 */
export async function checkFeedRevision(prefix, opts = {}) {
  const pfx = String(prefix || "").trim();
  if (!pfx) return null;
  const doFetch =
    typeof opts.fetchImpl === "function"
      ? opts.fetchImpl
      : (path, init) => _gw(path, init, opts.getOpenBid || "");
  try {
    const r = await doFetch(`/v1/workspace/sharepoint/feed-revision?prefix=${encodeURIComponent(pfx)}`);
    if (r.status === 503) {
      let status = null;
      try {
        const s = await doFetch("/v1/workspace/sharepoint/status");
        if (s && s.ok) status = await s.json();
      } catch {
        /* status is a reading — missing stays SITE_IDS, never credentials missing */
      }
      return { laneOff: true, status };
    }
    if (!r.ok) return null;
    const body = await r.json();
    return body && typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}

/**
 * Run the check across the fleet (bounded, sequential — the gateway caps each at 60 items).
 * @param {Array<{ prefix?: string }>} fleet
 * @param {{ fetchImpl?: Function, max?: number }} [opts]
 * @returns {Promise<{ checked: number, changed: number, laneOff: boolean, skipped: number }>}
 */
export async function checkFleetLibraries(fleet, opts = {}) {
  const rows = (Array.isArray(fleet) ? fleet : []).filter((r) => r && String(r.prefix || "").trim());
  const max = Number.isFinite(opts.max) ? Math.max(0, Math.floor(opts.max)) : CHECK_LIBRARY_MAX_BIDS;
  const out = { checked: 0, changed: 0, laneOff: false, skipped: Math.max(0, rows.length - max), unread: 0, failed: 0, cap: max };
  for (const row of rows.slice(0, max)) {
    const r = await checkFeedRevision(row.prefix, opts);
    if (r && r.laneOff) {
      out.laneOff = true;
      out.status = r.status || null;
      break;
    }
    if (!r) { out.failed += 1; continue; }
    if (!r.present) { out.unread += 1; continue; }
    if (r.checked === 0) { out.unread += 1; continue; }
    out.checked += 1;
    if (r.unknown?.length || r.truncated || r.skipped) out.unread += 1;
    out.changed += (r.newer || []).length + (r.gone || []).length + (r.new || []).length;
  }
  return out;
}

/** The line after a run — counts, never a percent. */
export function checkSummaryLine(result) {
  if (!result) return "";
  if (result.laneOff) return laneOffLine(result.status);
  const parts = [tr("{n} bid(s) checked against the library").replace("{n}", String(result.checked))];
  if (result.changed) parts.push(tr("{n} file(s) changed or gone since the pull").replace("{n}", String(result.changed)));
  else if (result.checked > 0 && !result.unread && !result.failed && !result.skipped) parts.push(tr("nothing changed since the pulls"));
  if (result.unread) parts.push(tr("{n} bid(s) not fully read").replace("{n}", String(result.unread)));
  if (result.failed) parts.push(tr("{n} bid check(s) failed — retry Check library").replace("{n}", String(result.failed)));
  if (!result.checked && !result.unread && !result.failed) parts.push(tr("No library revision was checked."));
  if (result.skipped) parts.push(tr("{n} not checked (cap {m})").replace("{n}", String(result.skipped)).replace("{m}", String(result.cap ?? CHECK_LIBRARY_MAX_BIDS)));
  return parts.join(" · ");
}

/**
 * Mount the button next to the fleet turns line. `onDone` re-reads the fleet.
 * @param {HTMLElement} lineEl the `[data-fleet-turns]` paragraph
 * @param {{ fleet: any[], document?: Document, onDone?: () => void, fetchImpl?: Function }} p
 */
export function mountCheckLibrary(lineEl, { fleet, document: doc, onDone, fetchImpl } = {}) {
  if (!lineEl) return null;
  const d = doc || lineEl.ownerDocument || document;
  let btn = lineEl.querySelector("[data-check-library]");
  if (!btn) {
    btn = d.createElement("button");
    btn.type = "button";
    btn.className = "luxon-pathway-btn";
    btn.dataset.checkLibrary = "1";
    btn.style.marginLeft = "8px";
    lineEl.appendChild(btn);
  }
  btn.textContent = tr("Check library →");
  btn.title = tr("Ask SharePoint whether any pulled file changed since each bid's pull. Server lane, bounded, nothing written.");
  btn.disabled = !(Array.isArray(fleet) && fleet.length);
  btn.onclick = async () => {
    btn.disabled = true;
    btn.textContent = tr("Checking…");
    const result = await checkFleetLibraries(fleet, { fetchImpl });
    let note = lineEl.querySelector("[data-check-library-note]");
    if (!note) {
      note = d.createElement("span");
      note.dataset.checkLibraryNote = "1";
      note.style.cssText = "margin-left:8px;color:var(--lux-text-muted, #9aa1ad)";
      lineEl.appendChild(note);
    }
    note.textContent = checkSummaryLine(result);
    btn.textContent = tr("Check library →");
    btn.disabled = result.laneOff;
    if (!result.laneOff && typeof onDone === "function") onDone();
  };
  return btn;
}

export default {
  CHECK_LIBRARY_MAX_BIDS,
  LANE_OFF_COPY,
  LANE_OFF_SITE_IDS_COPY,
  laneOffLine,
  checkFeedRevision,
  checkFleetLibraries,
  checkSummaryLine,
  mountCheckLibrary,
};
