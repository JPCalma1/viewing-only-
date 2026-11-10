/**
 * Shared CSV parser for the viewer's published artifacts (components.csv,
 * reuse_catalogue.csv, step_serving_audit.csv, production schedule, EA tables).
 *
 * Historically each panel carried its own forgiving `split(",")` parser with a
 * "next refactor pulls these into shared code" note (components_panel.js,
 * ea_panel.js, main.js parts-bank). Those naive parsers mis-split any field
 * that legitimately contains a comma inside quotes ("Wall, type P1") — shifting
 * every column after it and corrupting reuse/STEP matching. This is that
 * refactor: ONE quoted-field-aware parser, used everywhere.
 *
 * It also reports truncation so callers can tell the operator "showing first N
 * of M" instead of silently dropping the tail past `maxRows`.
 *
 * RFC-4180-ish: handles quoted delimiters, quoted newlines, and escaped quotes
 * (`""` -> `"`). A quote is only special at the START of a field (so `a"b` in an
 * unquoted field stays literal, matching the old behaviour). Values are trimmed
 * (the published CSVs are not whitespace-significant), preserving the prior
 * panels' trimming semantics while fixing the comma-in-quotes bug.
 */

/**
 * Tokenise delimited text into an array of records (each an array of field
 * strings), honouring quotes across delimiters and line breaks.
 *
 * @param {string} text
 * @param {string} delimiter single-character field delimiter
 * @returns {string[][]}
 */
function tokenize(text, delimiter) {
  const records = [];
  let field = "";
  let record = [];
  let inQuotes = false;
  let fieldStarted = false;
  const n = text.length;
  const pushField = () => {
    record.push(field);
    field = "";
    fieldStarted = false;
  };
  const pushRecord = () => {
    records.push(record);
    record = [];
  };
  for (let i = 0; i < n; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
          continue;
        }
        inQuotes = false;
        continue;
      }
      field += c;
      continue;
    }
    if (c === '"' && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
      continue;
    }
    if (c === delimiter) {
      pushField();
      continue;
    }
    if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i += 1;
      pushField();
      pushRecord();
      continue;
    }
    field += c;
    fieldStarted = true;
  }
  // Flush a trailing field/record when the input does not end in a newline.
  if (fieldStarted || field !== "" || record.length) {
    pushField();
    pushRecord();
  }
  return records;
}

/**
 * Parse delimited text into header + row objects.
 *
 * @param {string} text raw CSV text
 * @param {{maxRows?: number, delimiter?: string}} [options]
 * @returns {{headers: string[], rows: Array<Record<string,string>>, total: number, truncated: boolean}}
 *   `total` is the number of data rows present in the input (before the cap);
 *   `truncated` is true when more rows existed than `maxRows` returned.
 */
export function parseDelimited(text, options = {}) {
  const maxRows = Number.isFinite(options.maxRows) ? options.maxRows : 5000;
  const delimiter = options.delimiter || ",";
  const records = tokenize(String(text == null ? "" : text), delimiter).filter(
    // Drop blank / whitespace-only lines (the old `.filter(Boolean)` intent).
    (rec) => !(rec.length === 1 && rec[0].trim() === ""),
  );
  if (!records.length) return { headers: [], rows: [], total: 0, truncated: false };
  const headers = records[0].map((h) => h.trim());
  const dataRecords = records.slice(1);
  const total = dataRecords.length;
  const rows = [];
  for (let i = 0; i < dataRecords.length && rows.length < maxRows; i++) {
    const cols = dataRecords[i];
    const row = {};
    headers.forEach((h, j) => {
      row[h] = cols[j] == null ? "" : String(cols[j]).trim();
    });
    rows.push(row);
  }
  return { headers, rows, total, truncated: total > rows.length };
}

export default { parseDelimited };
