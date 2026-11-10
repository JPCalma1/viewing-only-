/**
 * Catalog Pull `after_pull` — the same dry ticket Feed Pull already names.
 *
 * POST /v1/bids/{prefix}/sharepoint/pull {label:Catalog} still runs
 * run_after_pull. The strip used to print only a file count, so Versions
 * never armed. Ticket only when trigger=files_arrived. Never invent a dry.
 */

import { tr } from "./i18n.js";
import {
  afterPullNextLine,
  afterPullWaitPayload,
  readAfterPull,
} from "./sharepoint_after_pull_receipt.js";
import { applyPullProcessNext } from "./sharepoint_pull_process_wait.js";

/**
 * @param {object} body catalog pull JSON
 * @param {string} prefix bid key_prefix used for this Pull
 * @returns {string}
 */
export function catalogPulledLine(body, prefix) {
  const n = Number(body?.transferred || 0);
  const count = tr("{n} Catalog file(s) pulled on the bid.").replace("{n}", String(n));
  const afterPull = readAfterPull(body?.after_pull, prefix);
  const next = afterPullNextLine(afterPull);
  return next ? `${count} ${next}` : count;
}

/**
 * Name the ticket and paint Approve (dry) or Versions wait (live).
 * @param {object} body
 * @param {string} prefix
 * @param {{ resultEl?: HTMLElement | null }} [opts]
 * @returns {string}
 */
export function announceCatalogPulled(body, prefix, opts = {}) {
  const dest = String(prefix || "").trim();
  const afterPull = readAfterPull(body?.after_pull, dest);
  const wait = afterPullWaitPayload(afterPull);
  applyPullProcessNext(opts.resultEl || null, wait ? afterPull : null);
  return catalogPulledLine(body, dest);
}
