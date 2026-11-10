/**
 * Per-bid Return library chooser — operator picks this project's library.
 * Reuses pinned SharePoint libraries (same pins as Feed). Spaces stays SoR.
 */

import { getBidBinding } from "./sharepoint_bind_client.js";
import {
  RETURN_WRITE_PERMISSION,
  classifyReturnWriteFailure,
  hasGraphAssertion,
  returnWriteConsentNodes,
} from "./sharepoint_return_write.js";
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import {
  findBindingForBid,
  listPins,
  loadPins,
} from "./workspace/workspace_pins.js";

export function projectBidFromPrefix(prefix) {
  const parts = String(prefix || "")
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 3) return null;
  return { project: parts[parts.length - 2], bid: parts[parts.length - 1] };
}

export function pinToReturnDest(pin) {
  if (!pin || typeof pin !== "object") return null;
  const site_id = String(pin.siteId || "").trim();
  const drive_id = String(pin.driveId || "").trim();
  if (!site_id || !drive_id) return null;
  return {
    site_id,
    drive_id,
    label: String(pin.label || "").trim(),
    web_url: String(pin.webUrl || "").trim(),
  };
}

/**
 * Stored bid Bind → Return dest. Same grant as Pull. Pins are optional.
 * @param {object | null | undefined} row GET /sharepoint/binding body
 */
export function bindingToReturnDest(row) {
  if (!row || typeof row !== "object") return null;
  const site_id = String(row.siteId || row.site_id || "").trim();
  const drive_id = String(row.driveId || row.drive_id || "").trim();
  if (!site_id || !drive_id) return null;
  const url = String(row.webUrl || row.web_url || "").trim();
  return {
    site_id,
    drive_id,
    label: String(row.label || url).trim(),
    web_url: url,
    source: "bind",
  };
}

/**
 * Feed bind on this bid → Return dest (same library). One transformer loop.
 * @param {{
 *   prefix: string,
 *   loadPinsFn?: typeof loadPins,
 *   listPinsFn?: typeof listPins,
 *   findBindingForBidFn?: typeof findBindingForBid,
 *   getBidBindingFn?: typeof getBidBinding,
 * }} [opts]
 * @returns {Promise<{ site_id: string, drive_id: string, label: string, web_url: string } | null>}
 */
export async function suggestFeedReturnDest(opts = {}) {
  const prefix = String(opts.prefix || "").trim();
  try {
    const out = await (opts.getBidBindingFn || getBidBinding)(prefix);
    const dest = bindingToReturnDest(out?.row || out);
    if (dest) return dest;
  } catch {
    /* unread Bind still falls through to pins */
  }
  try {
    await (opts.loadPinsFn || loadPins)();
  } catch {
    /* cached pins still usable */
  }
  const pb = projectBidFromPrefix(prefix);
  if (!pb) return null;
  const feed = (opts.findBindingForBidFn || findBindingForBid)(pb);
  if (!feed) return null;
  const pins = (opts.listPinsFn || listPins)();
  const feedPin = pins.find((p) => p.id === feed.pinId);
  return feedPin ? pinToReturnDest(feedPin) : null;
}

/**
 * One line: Feed · Return — so dest drift is visible on Withdraw.
 * @param {{
 *   feedLabel?: string,
 *   destLabel?: string,
 *   destSource?: string,
 *   sameAsFeed?: boolean,
 * }} opts
 */
export function returnFolderLine(folder) {
  const path = String(folder || "").trim();
  if (!path) return "";
  return `${tr("Lands in")} ${path}`;
}

export function returnLoopLine(opts = {}) {
  const feed = String(opts.feedLabel || "").trim() || tr("not bound");
  const destLabel = String(opts.destLabel || "").trim();
  let ret = destLabel || tr("not set");
  if (opts.sameAsFeed && destLabel) ret = `${tr("Same as Feed")} — ${destLabel}`;
  else if (opts.destSource === "env") ret = `${tr("IT fallback")} — ${destLabel || tr("not set")}`;
  return `${tr("Feed:")} ${feed} · ${tr("Return:")} ${ret}`;
}

/**
 * @param {{
 *   prefix: string,
 *   dest?: { label?: string, site_id?: string } | null,
 *   el: (tag: string, opts?: object) => HTMLElement,
 *   document?: Document,
 *   onPick: (dest: object) => void,
 *   loadPinsFn?: typeof loadPins,
 *   listPinsFn?: typeof listPins,
 *   findBindingForBidFn?: typeof findBindingForBid,
 *   getBidBindingFn?: typeof getBidBinding,
 * }} opts
 * @returns {Promise<Node[]>}
 */
export async function buildReturnDestChooser(opts) {
  const doc = opts.document || document;
  const el = opts.el;
  const nodes = [];
  const lead = el("div", {
    text: tr("Choose this project's Return library. Approved packs copy here — the files stay in this bid."),
  });
  nodes.push(lead);
  const lanes = el("div", {
    text: tr("This library uses Feed · RCD · Return folders. Approved packs land in Return."),
  });
  lanes.style.cssText =
    "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-sm, 0.875rem);margin:4px 0";
  nodes.push(lanes);
  if (opts.dest?.label || opts.dest?.site_id) {
    const now = el("div", {
      text: `${tr("Current:")} ${opts.dest.label || opts.dest.site_id}`,
    });
    now.style.cssText =
      "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-sm, 0.875rem);margin:4px 0";
    nodes.push(now);
  }
  try {
    await (opts.loadPinsFn || loadPins)();
  } catch {
    /* pins stay whatever is cached */
  }
  const pins = (opts.listPinsFn || listPins)().filter((p) => pinToReturnDest(p));
  const feedDest = await suggestFeedReturnDest({
    prefix: opts.prefix,
    loadPinsFn: async () => {},
    listPinsFn: () => pins,
    findBindingForBidFn: opts.findBindingForBidFn,
    getBidBindingFn: opts.getBidBindingFn,
  });
  if (feedDest) {
    const same = doc.createElement("button");
    same.type = "button";
    same.className = "panel-quick-btn";
    same.dataset.returnSameAsFeed = "1";
    same.textContent = tr("Same as Feed");
    same.addEventListener("click", () => opts.onPick(feedDest));
    nodes.push(same);
  }
  if (!pins.length && !feedDest) {
    const empty = el("div", {
      text: tr("No pinned SharePoint libraries yet — pin one in the workspace picker, then choose it here."),
    });
    empty.style.cssText = "margin:8px 0";
    nodes.push(empty);
    const help = el("div");
    help.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
    nodes.push(help);
    return nodes;
  }
  if (!pins.length) {
    return nodes;
  }
  const list = doc.createElement("ul");
  list.dataset.returnDestPins = "1";
  list.style.cssText = "list-style:none;padding:0;margin:8px 0;max-height:40vh;overflow:auto";
  for (const pin of pins) {
    const dest = pinToReturnDest(pin);
    const li = doc.createElement("li");
    li.style.cssText = "margin-bottom:6px";
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "panel-quick-btn";
    btn.dataset.returnDestPin = pin.id;
    btn.textContent = pin.label || dest.drive_id;
    btn.addEventListener("click", () => opts.onPick(dest));
    li.appendChild(btn);
    list.appendChild(li);
  }
  nodes.push(list);
  return nodes;
}

/**
 * Open the chooser modal and persist the pick on this bid.
 * @param {{
 *   prefix: string,
 *   dest?: object | null,
 *   el: (tag: string, opts?: object) => HTMLElement,
 *   document?: Document,
 *   openModal: (title: string, nodes: Node[]) => void,
 *   gatewayFetchJson: (path: string, init?: object) => Promise<any>,
 *   onSaved?: (dest: object) => void,
 *   loadPinsFn?: Function,
 *   listPinsFn?: Function,
 *   findBindingForBidFn?: Function,
 *   getBidBindingFn?: Function,
 *   writeHeadersFn?: (opts?: { write?: boolean }) => Promise<Record<string, string>>,
 * }} opts
 */
export async function openReturnDestChooser(opts) {
  const el = opts.el;
  const nodes = await buildReturnDestChooser({
    prefix: opts.prefix,
    dest: opts.dest,
    el,
    document: opts.document,
    loadPinsFn: opts.loadPinsFn,
    listPinsFn: opts.listPinsFn,
    findBindingForBidFn: opts.findBindingForBidFn,
    getBidBindingFn: opts.getBidBindingFn,
    onPick: async (dest) => {
      try {
        const writeHeaders =
          opts.writeHeadersFn ||
          (await import("./sharepoint_graph_assertion.js")).graphAssertionHeaders;
        const assertion = await writeHeaders({ write: true });
        if (!hasGraphAssertion(assertion)) {
          opts.openModal(tr("Choose Return library"), returnWriteConsentNodes(el, { document: opts.document }));
          return;
        }
        await opts.gatewayFetchJson(
          `/v1/deliverables/sharepoint-return/dest?prefix=${encodeURIComponent(opts.prefix)}`,
          { method: "PUT", body: JSON.stringify(dest), headers: assertion },
        );
        if (typeof opts.onSaved === "function") opts.onSaved(dest);
      } catch (err) {
        const msg = err && err.message ? String(err.message) : String(err);
        const writeKind = classifyReturnWriteFailure(msg);
        if (writeKind) {
          opts.openModal(
            tr("Choose Return library"),
            returnWriteConsentNodes(el, {
              document: opts.document,
              message: writeKind === "permission" ? RETURN_WRITE_PERMISSION : undefined,
            }),
          );
          return;
        }
        opts.openModal(tr("Choose Return library"), [
          el("div", { text: `${tr("Could not save Return library")}: ${msg.slice(0, 160)}` }),
          pathwayButton(tr("Open Help →"), { id: "help" }),
        ]);
      }
    },
  });
  opts.openModal(tr("Choose Return library"), nodes);
}
