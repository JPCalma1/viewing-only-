import { formatDecimal } from "./format.js";

export function formatRecordSize(row) {
  const n = row?.sizeBytes;
  if (row?.kind === "pulled" && n === 0) return "0 B";
  if (!n) return "—";
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return formatDecimal(n / 1024, 1) + " KB";
  return formatDecimal(n / (1024 * 1024), 1) + " MB";
}
