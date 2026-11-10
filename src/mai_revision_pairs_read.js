/** GET /v1/decision-space/revision-pairs — proposals only, never applied. */

function text(value) {
  return String(value == null ? "" : value).trim();
}

function cited(side) {
  return Boolean(
    side &&
      typeof side === "object" &&
      text(side.sheet) &&
      Number.isInteger(side.page) &&
      side.page >= 1,
  );
}

function readSide(side) {
  return {
    item_id: text(side.item_id),
    sheet: text(side.sheet),
    page: side.page,
    row: text(side.row),
  };
}

/**
 * Null when this body is not a revision-pairs answer.
 * `accepted: true` is withheld. A side without sheet and page is withheld.
 */
export function readRevisionPairs(body) {
  if (!body || typeof body !== "object") return null;
  if (!Array.isArray(body.proposals)) {
    const why = text(body.why);
    return why ? { proposals: [], refused: [], why, between: [] } : null;
  }
  const proposals = [];
  const refused = [];
  for (const raw of body.proposals) {
    if (!raw || typeof raw !== "object") continue;
    if (raw.accepted === true) {
      refused.push("accepted");
      continue;
    }
    if (!cited(raw.old) || !cited(raw.new)) {
      refused.push("uncited");
      continue;
    }
    proposals.push({
      field: text(raw.field),
      why: text(raw.why),
      decide: text(raw.decide) || "A person confirms or rejects this pairing; it is not applied.",
      old: readSide(raw.old),
      new: readSide(raw.new),
      accepted: false,
    });
  }
  return {
    proposals,
    refused,
    why: text(body.why),
    between: Array.isArray(body.between) ? body.between.map(text).filter(Boolean) : [],
  };
}
