/** GET /v1/procurement/orders/{id}/quotes/compare — the lowest is comparable only. */

function text(value) {
  return String(value == null ? "" : value).trim();
}

function positivePrice(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function readOffer(offer) {
  const src = offer && typeof offer === "object" ? offer : {};
  const price = positivePrice(src.unit_price_php);
  return {
    quote_id: text(src.quote_id),
    vendor_id: text(src.vendor_id),
    unit_price_php: src.unit_price_php == null || src.unit_price_php === "" ? null : src.unit_price_php,
    price,
    comparable: src.comparable === true && price != null,
    why: Array.isArray(src.why) ? src.why.map(text).filter(Boolean) : [],
    currency: text(src.currency),
    uom: text(src.uom),
  };
}

function readLine(line) {
  const src = line && typeof line === "object" ? line : {};
  const offers = (Array.isArray(src.offers) ? src.offers : []).map(readOffer);
  const comparable = offers.filter((offer) => offer.comparable);
  let lowest = null;
  for (const offer of comparable) {
    if (!lowest || offer.price < lowest.price) lowest = offer;
  }
  const whyNoLowest = lowest
    ? ""
    : text(src.why_no_lowest) || (offers.length ? "no comparable quote" : "no quote yet");
  return {
    line_id: text(src.line_id),
    description: text(src.description),
    uom: text(src.uom),
    lowest: lowest
      ? { quote_id: lowest.quote_id, vendor_id: lowest.vendor_id, unit_price_php: lowest.unit_price_php }
      : null,
    incomparable: offers
      .filter((offer) => !offer.comparable)
      .map((offer) => ({ quote_id: offer.quote_id, why: offer.why })),
    whyNoLowest,
  };
}

/** Null when this body is not a comparison. The server's lowest id is not trusted. */
export function readQuoteCompare(body) {
  if (!body || typeof body !== "object" || !Array.isArray(body.lines)) return null;
  return {
    order_id: text(body.order_id || body.orderId),
    note: text(body.note) || "A comparison, not a choice: a person accepts the quote.",
    lines: body.lines.map(readLine),
  };
}
