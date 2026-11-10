/**
 * Decide shows revision-pair proposals. Nothing here accepts or applies a pair.
 */

import { tr } from "./i18n.js";
import { installMaiFaceStyles } from "./mai_faces_styles.js";
import { readRevisionPairs } from "./mai_revision_pairs_read.js";

const DECIDE = "A person confirms or rejects this pairing; it is not applied.";
const FEWER = "fewer than two live readings: nothing to pair";

function line(doc, text) {
  const div = doc.createElement("div");
  div.className = "vlink-why";
  div.textContent = text;
  return div;
}

function markPairs(host, value) {
  host.setAttribute("data-revision-pairs", value);
  host.setAttribute("data-mai-revision-pairs", value);
}

function known(sentence) {
  if (sentence === DECIDE) return tr(DECIDE);
  if (sentence === FEWER) return tr(FEWER);
  return sentence;
}

export function revisionPairSentence(pair) {
  return `${tr("Revision pair")} ${pair.old.item_id} → ${pair.new.item_id} · ${pair.field} · ${pair.old.sheet} p${pair.old.page} ${pair.old.row} → p${pair.new.page} ${pair.new.row} · ${known(pair.why)} · ${known(pair.decide)}`;
}

export async function paintRevisionPairs(body, ctx) {
  if (!ctx?.prefix || typeof ctx.fetcher !== "function") return null;
  const doc = ctx.doc || body.ownerDocument || document;
  installMaiFaceStyles(doc);
  let response;
  try {
    response = await ctx.fetcher(`/v1/decision-space/revision-pairs?prefix=${encodeURIComponent(ctx.prefix)}`);
  } catch {
    response = null;
  }
  if (!response) return null;
  const payload = await response.json?.().catch(() => null);
  if (!response.ok) {
    const detail = payload && typeof payload.detail === "string" ? payload.detail : "";
    const host = doc.createElement("div");
    host.className = "ds-mai-revision-pairs";
    markPairs(host, "unread");
    host.appendChild(line(doc, detail ? `${tr("Revision pairs unread")}: ${detail}` : tr("Revision pairs unread")));
    body.appendChild(host);
    return host;
  }
  const reading = readRevisionPairs(payload);
  if (!reading) return null;
  const host = doc.createElement("div");
  host.className = "ds-mai-revision-pairs";
  markPairs(host, String(reading.proposals.length));
  if (reading.why) host.appendChild(line(doc, known(reading.why)));
  if (reading.refused.includes("accepted")) {
    host.appendChild(line(doc, tr("A pairing marked accepted was withheld. Nothing was applied.")));
  }
  if (reading.refused.includes("uncited")) host.appendChild(line(doc, tr("An uncited pair was withheld.")));
  if (!reading.proposals.length && !reading.why && !reading.refused.length) {
    host.appendChild(line(doc, tr("No revision pairs.")));
  }
  for (const pair of reading.proposals) {
    const row = doc.createElement("div");
    row.setAttribute("data-revision-pair", "proposed");
    row.appendChild(line(doc, revisionPairSentence(pair)));
    host.appendChild(row);
  }
  body.appendChild(host);
  return host;
}
