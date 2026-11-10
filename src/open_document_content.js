/** Observe a fetched, parsed and rendered snapshot document, not a manifest name.
 * Called only after a successful production BOQ/scope preview render. No fetch.
 */
import { noteUsableDocuments } from "./open_attempt.js";

export function noteRenderedDocument({ openHref, expectedUrl, artifactUrl, table } = {}) {
  if (!expectedUrl || artifactUrl !== expectedUrl || !table?.isConnected) return false;
  const cells = [...table.querySelectorAll("tbody td")];
  if (!cells.some(cell => cell.textContent.trim())) return false;
  try {
    const opened = new URL(openHref, location.href);
    const current = new URL(location.href);
    const manifest = opened.searchParams.get("manifest");
    const attemptId = opened.searchParams.get("open_attempt");
    if (!manifest || !attemptId || current.searchParams.get("manifest") !== manifest ||
        current.searchParams.get("open_attempt") !== attemptId) return false;
    const path = decodeURIComponent(manifest.split("?")[0]);
    const root = path.search(/(?:^|\/)(?:luxon|luxon-bids)\//);
    if (root < 0) return false;
    const manifestKey = path.slice(root).replace(/^\/+/, "");
    const name = decodeURIComponent(new URL(artifactUrl, location.href).pathname.split("/").pop());
    if (!name || !/\.csv$/i.test(name)) return false;
    noteUsableDocuments([name], { manifestKey, attemptId });
    return true;
  } catch {
    return false;
  }
}
