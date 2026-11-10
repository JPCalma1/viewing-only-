/**
 * Open Add Files → From SharePoint (the chooser card operators look for).
 *
 * SharePoint is a source on Live Bid Package, not its own drawer. The Add
 * Files landing hid that, so operators reported "walang SharePoint tab".
 * This helper closes the chooser, opens Bid Upload, and flips the
 * From SharePoint segment when the host wired workspacePull.
 *
 * @param {Document} [doc]
 */
export function openSharePointAddFilesRoute(doc) {
  const root = doc || (typeof document !== "undefined" ? document : null);
  if (!root) return false;
  root.getElementById("ingest_panel")?.classList.remove("visible");
  const bid = root.getElementById("bid_panel");
  if (bid && !bid.classList.contains("visible")) {
    root.getElementById("toggle_bid_upload")?.click();
  } else if (bid) {
    bid.classList.add("visible");
  } else {
    root.getElementById("toggle_bid_upload")?.click();
  }
  const flip = () => {
    const seg = root.querySelector('[data-workspace="segment-sharepoint"]');
    if (seg) seg.click();
  };
  if (typeof queueMicrotask === "function") queueMicrotask(flip);
  else flip();
  return true;
}

export default { openSharePointAddFilesRoute };
