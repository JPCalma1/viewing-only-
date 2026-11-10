/**
 * One order's quote comparison. The lowest line is comparable only.
 * A comparison is not a choice.
 */

import { tr } from "./i18n.js";
import { readQuoteCompare } from "./mai_quote_compare_read.js";

const NOTE = "A comparison, not a choice: a person accepts the quote.";

function markCompare(holder, value) {
  holder.setAttribute("data-quote-compare", value);
  holder.setAttribute("data-mai-quote-compare", value);
}

function known(sentence) {
  if (sentence === NOTE) return tr(NOTE);
  if (sentence === "no quote yet") return tr("no quote yet");
  if (sentence === "no comparable quote") return tr("no comparable quote");
  return sentence;
}

export function quoteCompareSentence(reading) {
  const bits = [];
  for (const line of reading.lines) {
    const name = line.description || line.line_id || tr("unread");
    if (line.lowest) {
      bits.push(`${name}: ${tr("lowest comparable")} ${line.lowest.quote_id} ${line.lowest.unit_price_php}`);
    } else {
      bits.push(`${name}: ${known(line.whyNoLowest)}`);
    }
    for (const offer of line.incomparable) {
      const why = offer.why.length ? offer.why.join("; ") : tr("not comparable");
      bits.push(`${offer.quote_id || tr("unread")}: ${why}`);
    }
  }
  bits.push(known(reading.note));
  return bits.join(" · ");
}

export async function paintQuoteCompare(host, order, opts = {}) {
  const orderId = String(order?.order_id || "").trim();
  const prefix = String(opts.prefix || "").trim();
  if (!host || !orderId || !prefix || typeof opts.fetcher !== "function") return null;
  const doc = host.ownerDocument || document;
  const holder = doc.createElement("div");
  holder.className = "vlink-why quote-compare";
  markCompare(holder, "loading");
  host.appendChild(holder);
  let response;
  try {
    response = await opts.fetcher(
      `/v1/procurement/orders/${encodeURIComponent(orderId)}/quotes/compare?prefix=${encodeURIComponent(prefix)}`,
    );
  } catch {
    response = null;
  }
  const body = response ? await response.json?.().catch(() => null) : null;
  if (!response || !response.ok) {
    const detail = body && typeof body.detail === "string" ? body.detail : "";
    markCompare(holder, "unread");
    holder.textContent = detail ? `${tr("Quote comparison unread")}: ${detail}` : tr("Quote comparison unread");
    return holder;
  }
  const reading = readQuoteCompare(body);
  if (!reading) {
    markCompare(holder, "unread");
    holder.textContent = tr("Quote comparison unread");
    return holder;
  }
  markCompare(holder, reading.order_id || orderId);
  holder.textContent = quoteCompareSentence(reading);
  return holder;
}
