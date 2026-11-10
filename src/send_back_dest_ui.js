/**
 * Send-back dest chooser — same pick pattern as Return dest, different door.
 * Lists live libraries; never prescribes names.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { writeSendBackDest, readSendBackDest } from "./send_back_dest.js";
import * as eventBus from "./event_bus.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { bidContext } from "./state/stores.js";

/**
 * @param {{
 *   prefix: string,
 *   libraries?: Array<{ id?: string, name?: string }>,
 *   el: (tag: string, opts?: object) => HTMLElement,
 *   document?: Document,
 *   onPick: (folderId: string) => void,
 * }} opts
 * @returns {Node[]}
 */
export function buildSendBackDestChooser(opts) {
  const doc = opts.document || document;
  const el = opts.el;
  const nodes = [];
  const current = readSendBackDest(opts.prefix);
  nodes.push(
    el("div", {
      text: tr(
        "Choose where Send to SharePoint lands on this bid. Folder names stay yours.",
      ),
    }),
  );
  if (current) {
    nodes.push(
      el("div", {
        text: `${tr("Current:")} ${current}`,
      }),
    );
  }
  const libs = Array.isArray(opts.libraries) ? opts.libraries : [];
  if (!libs.length) {
    const empty = el("div", {
      text: tr("No SharePoint libraries listed yet — connect in Add Files, then pick here."),
    });
    nodes.push(empty);
    const help = el("div");
    help.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
    nodes.push(help);
    return nodes;
  }
  const list = doc.createElement("ul");
  list.dataset.sendBackDestLibs = "1";
  list.style.cssText = "list-style:none;padding:0;margin:8px 0";
  for (const lib of libs) {
    const id = String(lib?.id || "").trim();
    if (!id) continue;
    const li = doc.createElement("li");
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "panel-quick-btn";
    btn.dataset.sendBackDest = id;
    btn.textContent = String(lib.name || id);
    btn.addEventListener("click", () => {
      writeSendBackDest(opts.prefix, id);
      opts.onPick(id);
    });
    li.appendChild(btn);
    list.appendChild(li);
  }
  nodes.push(list);
  return nodes;
}

function _el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  return node;
}

/**
 * When Bid Upload opens, paint a dest pick on the SharePoint section.
 * @param {{ bus?: { subscribe?: Function }, listLibraries?: () => Promise<Array> }} [opts]
 * @returns {() => void}
 */
export function bindSendBackDestOnUpload(opts = {}) {
  const bus = opts.bus || eventBus;
  const listLibraries =
    opts.listLibraries ||
    (async () => {
      try {
        const { selectWorkspaceProvider } = await import(
          "./workspace/workspace_provider_select.js"
        );
        const provider = await selectWorkspaceProvider({
          search: typeof location !== "undefined" ? location.search : "",
          loadDelegated: () => import("./workspace/delegated_graph_provider.js"),
          loadGateway: () => import("./workspace/graph_sharepoint_provider.js"),
          loadMock: () => import("./workspace/mock_sharepoint_provider.js"),
        });
        if (provider && typeof provider.listLibraries === "function") {
          return provider.listLibraries();
        }
      } catch {
        /* fail-open */
      }
      return [];
    });
  const paint = async () => {
    const section = document.querySelector(".bid-sharepoint-section");
    if (!section || section.querySelector("[data-send-back-dest-host]")) return;
    const host = document.createElement("div");
    host.dataset.sendBackDestHost = "1";
    host.style.cssText = "margin:8px 0";
    section.appendChild(host);
    const prefix = selectBidPrefix();
    let libraries = [];
    try {
      libraries = await listLibraries();
    } catch {
      libraries = [];
    }
    const nodes = buildSendBackDestChooser({
      prefix,
      libraries,
      el: _el,
      document,
      onPick: () => {},
    });
    host.replaceChildren(...nodes);
  };
  const unsub = bus.subscribe?.("request:open_panel", (p) => {
    if (String(p?.id || "") === "bid_upload") {
      requestAnimationFrame(() => {
        void paint();
      });
    }
  }) || (() => {});
  return () => {
    try {
      unsub();
    } catch {
      /* idempotent */
    }
  };
}
