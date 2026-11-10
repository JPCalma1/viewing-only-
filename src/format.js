/**
 * NS-250 (03 §2.12 rule 11): Shared number, date, currency, and unit formatter.
 *
 * Pure leaf module (< 400 lines):
 * - Dates: ISO in files (`formatIsoDate`), `d MMM yyyy` on screen in `Asia/Manila`
 *   (`formatManilaDate`, `formatManilaDateTime`).
 * - Money: PHP with `₱` and 2 decimals (`formatPhp`); foreign currency only with its
 *   exchange rate and rate date (`formatForeignCurrency`, 10 C2).
 * - Units: SI from 02, never bare imperial; keeps the source unit alongside the
 *   normalised SI quantity when they differ (`formatUnitWithSource`).
 */

export const MANILA_TIMEZONE = "Asia/Manila";

const MONTHS_SHORT = /*#__PURE__*/ Object.freeze([
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]);

const IMPERIAL_UNITS = /*#__PURE__*/ new Set([
  "in",
  "inch",
  "inches",
  "ft",
  "foot",
  "feet",
  "yd",
  "yard",
  "yards",
  "lb",
  "lbs",
  "psi",
  "gal",
]);

function _toValidDate(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function _manilaParts(date) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: MANILA_TIMEZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const map = {};
  for (const part of fmt.formatToParts(date)) {
    map[part.type] = part.value;
  }
  const day = Number.parseInt(map.day || "1", 10);
  const monthIdx = Number.parseInt(map.month || "1", 10) - 1;
  const year = map.year || "1970";
  const hour = map.hour === "24" ? "00" : map.hour || "00";
  const minute = map.minute || "00";
  return {
    day,
    month: MONTHS_SHORT[monthIdx] || "Jan",
    year,
    hour,
    minute,
  };
}

/**
 * Format a date/timestamp as `d MMM yyyy` in `Asia/Manila` for screen display.
 * @param {Date|string|number|null|undefined} value
 * @returns {string}
 */
export function formatManilaDate(value) {
  const d = _toValidDate(value);
  if (!d) return "—";
  const p = _manilaParts(d);
  return `${p.day} ${p.month} ${p.year}`;
}

/**
 * Format a date/timestamp as `d MMM yyyy, HH:mm` in `Asia/Manila`.
 * @param {Date|string|number|null|undefined} value
 * @returns {string}
 */
export function formatManilaDateTime(value) {
  const d = _toValidDate(value);
  if (!d) return "—";
  const p = _manilaParts(d);
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}`;
}

/**
 * Format a date/timestamp as ISO-8601 UTC string for files/exports.
 * @param {Date|string|number|null|undefined} value
 * @returns {string}
 */
export function formatIsoDate(value) {
  const d = _toValidDate(value);
  if (!d) return "";
  return d.toISOString();
}

/**
 * Format a finite number with fixed decimals and thousands separators.
 * @param {number|string|null|undefined} value
 * @param {number} [decimals=2]
 * @returns {string}
 */
export function formatDecimal(value, decimals = 2) {
  if (value == null || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const d = Math.max(0, Math.min(6, Number.isInteger(decimals) ? decimals : 2));
  return new Intl.NumberFormat("en-PH", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(n);
}

/**
 * Format an integer with thousands separators.
 * @param {number|string|null|undefined} value
 * @returns {string}
 */
export function formatInteger(value) {
  if (value == null || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-PH", {
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

/**
 * Format PHP money with `₱` and 2 decimals (`03 §2.12` rule 11).
 * @param {number|string|null|undefined} amount
 * @returns {string}
 */
export function formatPhp(amount) {
  if (amount == null || amount === "") return "—";
  const n = Number(amount);
  if (!Number.isFinite(n)) return "—";
  const absFormatted = formatDecimal(Math.abs(n), 2);
  return n < 0 ? `-₱${absFormatted}` : `₱${absFormatted}`;
}

/**
 * Format a foreign currency amount ONLY when accompanied by its exchange rate and
 * rate date (`03 §2.12` rule 11 · `10 C2`). Delegates to `formatPhp` for PHP.
 *
 * @param {number|string} amount
 * @param {string} currency
 * @param {{ rate?: number, rateDate?: Date|string|number }} [options]
 * @returns {string}
 */
export function formatForeignCurrency(amount, currency, options = {}) {
  const code = String(currency || "PHP").trim().toUpperCase();
  if (!code || code === "PHP") {
    return formatPhp(amount);
  }
  const n = Number(amount);
  if (!Number.isFinite(n)) return "—";
  const rate = Number(options?.rate);
  const rateDateLabel = formatManilaDate(options?.rateDate);
  if (!Number.isFinite(rate) || rate <= 0 || rateDateLabel === "—") {
    throw new Error(
      `Foreign currency ${code} requires a positive exchange rate and rate date (03 §2.12 rule 11)`,
    );
  }
  const phpEquivalent = formatPhp(n * rate);
  return `${code} ${formatDecimal(n, 2)} (${phpEquivalent} @ ${formatDecimal(rate, 2)} · ${rateDateLabel})`;
}

/**
 * Format a quantity in SI units, keeping its source unit beside the normalised
 * value when the source unit differs (`03 §2.12` rule 11). Refuses bare imperial
 * primary units.
 *
 * @param {number|string} value
 * @param {string} siUnit
 * @param {{ sourceValue?: number|string, sourceUnit?: string, decimals?: number }} [options]
 * @returns {string}
 */
export function formatUnitWithSource(value, siUnit, options = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const unit = String(siUnit || "").trim();
  if (!unit || IMPERIAL_UNITS.has(unit.toLowerCase())) {
    throw new Error(
      `Primary unit "${unit || "(empty)"}" must be an SI unit from 02, never imperial (03 §2.12 rule 11)`,
    );
  }
  const decimals = Number.isInteger(options?.decimals) ? options.decimals : 2;
  const primary = `${formatDecimal(n, decimals)} ${unit}`;
  const srcUnit = String(options?.sourceUnit || "").trim();
  if (!srcUnit || srcUnit.toLowerCase() === unit.toLowerCase()) {
    return primary;
  }
  const srcVal = options?.sourceValue != null ? Number(options.sourceValue) : null;
  if (srcVal != null && Number.isFinite(srcVal)) {
    const srcDigits = Number.isInteger(srcVal) ? 0 : decimals;
    return `${primary} (${formatDecimal(srcVal, srcDigits)} ${srcUnit})`;
  }
  return `${primary} (${srcUnit})`;
}

/**
 * Format a byte count into `B`, `KB`, or `MB`.
 * @param {number|string|null|undefined} bytes
 * @returns {string}
 */
export function formatBytes(bytes) {
  if (bytes == null || bytes === "") return "—";
  const v = Number(bytes) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${formatDecimal(v / 1024, 1)} KB`;
  return `${formatDecimal(v / (1024 * 1024), 1)} MB`;
}
