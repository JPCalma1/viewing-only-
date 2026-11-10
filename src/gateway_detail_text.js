/**
 * Phase 38 W10 — a gateway refusal's `detail` in plain words.
 *
 * FastAPI sends a 422 as an array of `{loc, msg}`; String() of that prints
 * "[object Object]". Each item reads `field: message` (the last `loc` segment),
 * joined with "; ". An object gives its `message`, else its JSON. Nothing gives "".
 */

/** @param {unknown} d @returns {string} */
export function detailText(d) {
  if (d == null) return "";
  if (Array.isArray(d)) {
    return d
      .map((item) => {
        if (item && typeof item === "object") {
          const loc = Array.isArray(item.loc) ? item.loc : [];
          const field = loc.length ? String(loc[loc.length - 1]) : "";
          const msg = String(item.msg ?? item.message ?? "");
          return field ? `${field}: ${msg}` : msg;
        }
        return String(item);
      })
      .filter(Boolean)
      .join("; ");
  }
  if (typeof d === "object") {
    if (d.message != null) return String(d.message);
    try {
      return JSON.stringify(d);
    } catch {
      return String(d);
    }
  }
  return String(d);
}

export default { detailText };
