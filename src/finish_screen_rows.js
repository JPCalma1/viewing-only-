import { tr } from "./i18n.js";

/** Keep the model-less workspace's notice and navigation in its document flow. */
export function placeFinishScreenRows(doc) {
  if (doc?.documentElement?.getAttribute("data-layout") === "panes") {
    releaseFinishScreenRows(doc);
    return;
  }
  const content = doc?.querySelector('[data-model-less-summary="1"]');
  if (!content) return;
  let rows = content.querySelector('[data-finish-screen-rows]');
  rows ||= content.previousElementSibling?.matches('[data-finish-screen-rows]') ? content.previousElementSibling : null;
  if (!rows) {
    rows = doc.createElement("div");
    rows.setAttribute("data-finish-screen-rows", "1");
    const workspace = doc.createElement("div");
    workspace.setAttribute("data-finish-screen-workspace", "1");
    content.before(workspace);
    workspace.append(rows, content);
  }
  const banner = doc.getElementById("disclaimer_banner");
  if (banner && !banner.querySelector("details")) {
    const details = doc.createElement("details");
    const summary = doc.createElement("summary");
    const tag = banner.querySelector(".disclaimer-tag");
    if (tag) summary.appendChild(tag);
    const read = doc.createElement("span");
    read.className = "disclaimer-read";
    read.textContent = tr("Read");
    summary.appendChild(read);
    details.appendChild(summary);
    for (const node of banner.querySelectorAll(".disclaimer-text, .disclaimer-ack")) details.appendChild(node);
    banner.replaceChildren(details);
  }
  if (banner && banner.parentElement !== rows) rows.prepend(banner);
  const rail = doc.getElementById("luxon-tuesday-rail");
  if (rail && rail.parentElement !== rows) rows.appendChild(rail);
}

export function releaseFinishScreenRows(doc) {
  const rows = doc?.querySelector('[data-finish-screen-rows]');
  if (!rows) return;
  for (const node of Array.from(rows.children)) doc.body.appendChild(node);
  const workspace = rows.parentElement;
  const content = workspace.querySelector('[data-model-less-summary="1"]');
  if (content) workspace.before(content);
  workspace.remove();
}
