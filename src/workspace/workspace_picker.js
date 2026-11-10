/** Workspace picker overlay — browse + select; host pulls. Lazy, not a drawer. */
import {
  ITEM_KIND,
  isFolder,
  isSuperseded,
  formatBytes,
} from "./workspace_provider.js";
import {
  WORKSPACE_EXPANDABLE_ONE_LINER,
  WORKSPACE_EXPANDABLE_BRIDGE,
  WORKSPACE_FEED_FACE,
  WORKSPACE_FEED_BRIDGE,
} from "../sos_doctrine.js";
import { tr } from "../i18n.js";
import { paintPullClassRefuse, paintWorkspaceListFaces } from "./workspace_recovery.js";
import { appendPeekControl } from "./workspace_file_peek.js";
import { applyRevisedSelection, nameSupersededReplacements, paintDeltaBanner, runWorkspacePull } from "./workspace_picker_actions.js";
import { renderWorkspaceCrumbs } from "./workspace_picker_crumbs.js";
import {
  applyPdfNotesPullOnItems,
  armPdfNotesStaged,
  paintPdfNotesPickerFace,
  peekPdfNotesPullFocus,
  takePdfNotesPullFocus,
} from "../rcd_pdf_notes_pull.js";
import { workspaceBidPrefix } from "./workspace_bid_prefix.js";
import { bidContext } from "../state/stores.js";
import {
  loadPins,
  togglePin,
  listPins,
  isPinned,
  isSyncPending,
  pinNavNode,
  bindingLanes,
  getBidBinding,
  putBidBinding,
} from "./workspace_pins.js";
import { bindFailureLine, readRememberedBindUrl } from "../sharepoint_bind_client.js";
import {
  sharepointPickerCopy,
  workspaceProviderSource,
} from "../sharepoint_operator_face.js";
import { resolveGatewayAuth } from "../gateway_settings.js";
import { fetchWithDeadline } from "../fetch_deadline.js";
import { boundFolderNode, listBoundChildren } from "../sharepoint_bound_list_client.js";
import { currentAuthEpoch, subscribeAuthSession } from "../credential_session.js";
export const PICKER_STYLE_ID = "luxon-workspace-picker-styles";

/** Sealed workspace Feed contract (sos_doctrine). */
export {
  WORKSPACE_EXPANDABLE_ONE_LINER,
  WORKSPACE_EXPANDABLE_BRIDGE,
  WORKSPACE_FEED_FACE,
  WORKSPACE_FEED_BRIDGE,
};

/** Default GET /delta fetch — picker already loads gateway_settings via pins. */
export async function bidDeltaFetch(path) {
  const auth = await resolveGatewayAuth();
  if (!auth?.configured) return { ok: false };
  const base = String(auth.gatewayUrl || "").replace(/\/+$/, "");
  return fetchWithDeadline(base + path, {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
}

const Z_BASE = 2147482000; // below coach (2147483000), above chrome

const PICKER_CSS = `.luxon-wsp-backdrop{position:fixed;inset:0;background:rgba(8,10,14,.55);z-index:${Z_BASE};display:flex;align-items:center;justify-content:center;padding:24px}.luxon-wsp-dialog{box-sizing:border-box;width:min(720px,calc(100vw - 32px));max-height:min(80vh,640px);display:flex;flex-direction:column;background:var(--lux-surface-raised);color:var(--lux-text);border:1px solid var(--lux-border);border-radius:12px;z-index:${Z_BASE + 1};font:13px/1.5 sans-serif;overflow:hidden}.luxon-wsp-head{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--lux-border)}.luxon-wsp-mark{width:18px;height:18px;flex:0 0 auto;border-radius:2px;background:linear-gradient(to bottom right,#f25022 0 50%,#7fba00 50% 100%) left top/50% 100% no-repeat,linear-gradient(to bottom right,#00a4ef 0 50%,#ffb900 50% 100%) right top/50% 100% no-repeat}.luxon-wsp-title{font-weight:650;font-size:var(--lux-fs-lg)}.luxon-wsp-sub{color:var(--lux-text-muted);font-size:var(--lux-fs-md)}.luxon-wsp-pull-name{display:flex;align-items:center;gap:8px;padding:8px 16px;border-bottom:1px solid var(--lux-border)}.luxon-wsp-pull-name[hidden]{display:none}.luxon-wsp-pull-name input{flex:1;font:inherit;padding:6px 8px;border:1px solid var(--lux-border);border-radius:8px;background:var(--lux-surface);color:var(--lux-text)}.luxon-wsp-spacer,.luxon-wsp-delta__spacer{flex:1}.luxon-wsp-crumbs{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:8px 16px;border-bottom:1px solid var(--lux-border);font-size:var(--lux-fs-md);color:var(--lux-text-muted)}.luxon-wsp-crumb{background:none;border:none;color:var(--lux-link);cursor:pointer;font:inherit;padding:2px 4px;border-radius:4px}.luxon-wsp-crumb:hover{text-decoration:underline}.luxon-wsp-crumb[aria-current="true"]{color:var(--lux-text);cursor:default}.luxon-wsp-delta{margin:0;padding:10px 16px;border-bottom:1px solid var(--lux-border);background:var(--lux-warn-surface);display:flex;flex-direction:column;gap:6px}.luxon-wsp-delta__head{display:flex;align-items:center;gap:8px;font-weight:650;color:var(--lux-warn-on)}.luxon-wsp-delta__count{font-weight:600;font-size:var(--lux-fs-sm);color:var(--lux-text-2)}.luxon-wsp-delta__dismiss{appearance:none;background:none;border:none;cursor:pointer;color:var(--lux-text-muted);font:inherit;padding:2px 6px}.luxon-wsp-delta__dismiss:hover{color:var(--lux-text)}.luxon-wsp-row--list-trunc{color:var(--lux-warn-on);background:var(--lux-warn-surface);padding:8px 12px;font-size:var(--lux-fs-md)}.luxon-wsp-delta__list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:3px}.luxon-wsp-delta__row{font-size:var(--lux-fs-md);color:var(--lux-text-2)}.luxon-wsp-delta__row b{color:var(--lux-text);font-weight:600}.luxon-wsp-delta__tag{color:var(--lux-warn-on)}.luxon-wsp-list{overflow:auto;padding:6px;flex:1}.luxon-wsp-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;cursor:pointer}.luxon-wsp-row:hover{background:var(--lux-surface-2)}.luxon-wsp-row__icon{width:20px;text-align:center;flex:0 0 auto;opacity:.9}.luxon-wsp-row__main{flex:1;min-width:0}.luxon-wsp-row__name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--lux-text)}.luxon-wsp-row__meta{font-size:var(--lux-fs-sm);color:var(--lux-text-muted)}.luxon-wsp-check{width:16px;height:16px;flex:0 0 auto}.luxon-wsp-empty{padding:24px;text-align:center;color:var(--lux-text-muted)}.luxon-wsp-foot{display:flex;align-items:center;gap:10px;padding:12px 16px;border-top:1px solid var(--lux-border)}.luxon-wsp-btn{appearance:none;border:1px solid transparent;border-radius:8px;padding:7px 15px;font:inherit;font-weight:600;cursor:pointer}.luxon-wsp-btn:focus-visible{outline:2px solid var(--lux-focus);outline-offset:2px}.luxon-wsp-btn--primary{background:var(--lux-move-strong);color:var(--lux-move-on)}.luxon-wsp-btn--primary:hover{background:var(--lux-move-strong-hover)}.luxon-wsp-btn--primary:disabled{opacity:.5;cursor:not-allowed}.luxon-wsp-btn--ghost{background:transparent;color:var(--lux-text-muted)}.luxon-wsp-btn--ghost:hover{color:var(--lux-text);border-color:var(--lux-border)}.luxon-wsp-connect{padding:28px 24px;text-align:center}.luxon-wsp-ingest{display:none;margin:0;padding:8px 16px;flex-wrap:wrap;align-items:center;gap:8px;font-size:var(--lux-fs-md);border-bottom:1px solid var(--lux-border)}.luxon-wsp-pins{padding:2px 0 8px;margin-bottom:4px;border-bottom:1px solid var(--lux-border)}.luxon-wsp-pins__head{font-size:var(--lux-fs-sm);font-weight:650;color:var(--lux-text-muted);padding:4px 10px 6px}.luxon-wsp-pins-empty,.luxon-wsp-sync-note{padding:6px 10px 8px;font-size:var(--lux-fs-md);color:var(--lux-text-muted)}.luxon-wsp-sync-note{font-size:var(--lux-fs-sm)}.luxon-wsp-pin-toggle{appearance:none;background:none;border:none;cursor:pointer;color:var(--lux-text-muted);font-size:var(--lux-fs-md, 1rem);line-height:1;padding:2px 4px;flex:0 0 auto}.luxon-wsp-pin-toggle[aria-pressed="true"]{color:var(--lux-warn-on)}.luxon-wsp-row__actions{display:flex;align-items:center;gap:6px;flex:0 0 auto}.luxon-wsp-btn--tiny{padding:3px 8px;font-size:var(--lux-fs-sm)}.luxon-wsp-pull-name{flex-wrap:wrap}.luxon-wsp-pull-name__hint{flex-basis:100%;color:var(--lux-text-muted);font-size:var(--lux-fs-sm)}.luxon-wsp-foot{flex-wrap:wrap}@media (max-width:719px){.luxon-wsp-backdrop{padding:8px;align-items:stretch}.luxon-wsp-dialog{width:100%;max-height:100%}.luxon-wsp-foot{position:sticky;bottom:0;background:var(--lux-surface-raised);z-index:2}.luxon-wsp-btn--primary{min-height:44px}}`;

const ICON = { folder: "📁", drawing: "📐", model: "🧊", document: "📄", data: "📊", other: "📎" };

function iconFor(item) {
  if (isFolder(item)) return ICON.folder;
  return ICON[item.category] || ICON.other;
}

/** @param {{ provider: object, session?: object|null, onConnect?: Function, onPull?: Function, onClose?: Function, doc?: Document, win?: Window }} opts */
export function createWorkspacePicker(opts = {}) {
  const provider = opts.provider;
  const session = opts.session || null;
  const doc = opts.doc || (typeof document !== "undefined" ? document : null);
  const providerSource = workspaceProviderSource(provider);
  const pickerCopy = sharepointPickerCopy(providerSource);

  let backdrop = null;
  let crumbsEl = null;
  let listEl = null;
  let deltaEl = null;
  let connectEl = null;
  let ingestEl = null;
  let pullBtn = null;
  let subEl = null;

  let connected = false;
  let disposed = false;
  let listingBound = false;
  let unsubAuth = null;
  let lastItems = [];
  let stack = [{ id: "", name: "SharePoint" }];
  const selected = new Map();

  function ensureStyle() {
    if (!doc || doc.getElementById(PICKER_STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = PICKER_STYLE_ID;
    style.textContent = PICKER_CSS;
    (doc.head || doc.documentElement).appendChild(style);
  }

  function build() {
    ensureStyle();
    backdrop = doc.createElement("div");
    backdrop.className = "luxon-wsp-backdrop";
    backdrop.setAttribute("data-luxon-workspace-picker", "1");
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close();
    });

    const dialog = doc.createElement("div");
    dialog.className = "luxon-wsp-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-label", pickerCopy.title);

    const head = doc.createElement("div");
    head.className = "luxon-wsp-head";
    const mark = doc.createElement("span");
    mark.className = "luxon-wsp-mark";
    const titleWrap = doc.createElement("div");
    const title = doc.createElement("div");
    title.className = "luxon-wsp-title";
    title.textContent = tr(pickerCopy.title);
    subEl = doc.createElement("div");
    subEl.className = "luxon-wsp-sub";
    subEl.textContent = session && session.subjectUpn
      ? `Signed in as ${session.subjectUpn}${pickerCopy.live ? "" : " · practice files"}`
      : tr(pickerCopy.unsignedSub);
    titleWrap.appendChild(title);
    titleWrap.appendChild(subEl);
    const nameRow = doc.createElement("label");
    nameRow.className = "luxon-wsp-pull-name";
    nameRow.setAttribute("data-workspace-pull-name", "1");
    const nameText = doc.createElement("span");
    nameText.textContent = tr("Destination bid");
    const nameInput = doc.createElement("input");
    nameInput.type = "text";
    nameInput.setAttribute("data-workspace-pull-bid-name", "1");
    nameInput.setAttribute("aria-label", tr("Destination bid"));
    nameInput.placeholder = tr("Name the bid these files go into");
    const nameHint = doc.createElement("span");
    nameHint.className = "luxon-wsp-pull-name__hint";
    nameHint.textContent = tr("This names where the files go. It does not search filenames.");
    nameInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        doPull();
      }
    });
    nameRow.append(nameText, nameInput, nameHint);
    watchSession();
    const spacer = doc.createElement("span");
    spacer.className = "luxon-wsp-spacer";
    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "luxon-wsp-btn luxon-wsp-btn--ghost";
    closeBtn.textContent = "Close";
    closeBtn.addEventListener("click", () => close());
    head.append(mark, titleWrap, spacer, closeBtn);

    ingestEl = doc.createElement("div");
    ingestEl.className = "luxon-wsp-ingest";
    ingestEl.setAttribute("data-workspace-ingest", "1");

    connectEl = doc.createElement("div");
    connectEl.className = "luxon-wsp-connect";
    const cTitle = doc.createElement("div");
    cTitle.className = "luxon-wsp-title";
    cTitle.textContent = tr(pickerCopy.connectTitle);
    const cBody = doc.createElement("p");
    cBody.textContent = tr(pickerCopy.connectBody);
    const cSeal = doc.createElement("p");
    cSeal.className = "luxon-wsp-seal";
    cSeal.setAttribute("data-workspace-expandable-seal", "1");
    cSeal.textContent = WORKSPACE_FEED_FACE;
    cSeal.title = WORKSPACE_FEED_BRIDGE;
    cSeal.style.cssText =
      "margin:8px 0 0;font-size:var(--lux-fs-sm, 0.875rem);opacity:0.85;line-height:1.35";
    const connectBtn = doc.createElement("button");
    connectBtn.type = "button";
    connectBtn.className = "luxon-wsp-btn luxon-wsp-btn--primary";
    connectBtn.setAttribute("data-workspace-picker", "connect");
    connectBtn.textContent = tr(pickerCopy.connectBtn);
    connectBtn.addEventListener("click", () => void connect());
    connectEl.append(cTitle, cBody, cSeal, connectBtn);

    crumbsEl = doc.createElement("div");
    crumbsEl.className = "luxon-wsp-crumbs";
    crumbsEl.style.display = "none";
    // "What changed since your last pull" banner. Hidden until the host's
    // loadDelta resolves with at least one changed file.
    deltaEl = doc.createElement("div");
    deltaEl.className = "luxon-wsp-delta";
    deltaEl.setAttribute("data-workspace-delta", "1");
    deltaEl.style.display = "none";
    listEl = doc.createElement("div");
    listEl.className = "luxon-wsp-list";
    listEl.style.display = "none";

    // Footer
    const foot = doc.createElement("div");
    foot.className = "luxon-wsp-foot";
    const footSpacer = doc.createElement("span");
    footSpacer.className = "luxon-wsp-spacer";
    const cancelBtn = doc.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "luxon-wsp-btn luxon-wsp-btn--ghost";
    cancelBtn.textContent = "Cancel";
    cancelBtn.addEventListener("click", () => close());
    pullBtn = doc.createElement("button");
    pullBtn.type = "button";
    pullBtn.className = "luxon-wsp-btn luxon-wsp-btn--primary";
    pullBtn.setAttribute("data-workspace-picker", "pull");
    pullBtn.textContent = "Pull into AEP AI";
    pullBtn.disabled = true;
    pullBtn.addEventListener("click", () => doPull());
    foot.append(footSpacer, cancelBtn, pullBtn);

    dialog.append(head, nameRow, ingestEl, connectEl, crumbsEl, deltaEl, listEl, foot);
    backdrop.appendChild(dialog);
    (doc.body || doc.documentElement).appendChild(backdrop);
    ensurePullName();
    void import("../sharepoint_pull_replace_face.js").then((m) => m.mountPullReplace(doc, opts)).catch(() => {});
  }

  // Ask the host what changed since the last pull and render a dismissible
  // banner. Advisory: a missing hook or a failed lookup just leaves it hidden.
  async function renderDelta() {
    if (!deltaEl || typeof opts.loadDelta !== "function") return;
    let delta = null;
    try {
      delta = await nameSupersededReplacements(await opts.loadDelta(), opts.provider);
    } catch {
      delta = null;
    }
    if (disposed || !deltaEl) return;
    paintDeltaBanner(deltaEl, delta, {
      document: doc,
      title: tr("Changes since your last pull"),
      selectLabel: tr("Select revised →"),
      onSelectRevised: (items) => {
        applyRevisedSelection(selected, items, backdrop);
        refreshPullBtn();
      },
    });
    // Stale map (RECONCILIATION_LOOP.md §4): what those changed files invalidate — best-effort.
    try {
      const { mountStaleMap } = await import("./stale_map_face.js");
      void mountStaleMap(deltaEl, delta, { document: doc, ctx: bidContext.get?.() });
    } catch {
      /* the reading is advisory */
    }
  }

  async function connect() {
    if (connected) return;
    connected = true;
    if (typeof opts.onConnect === "function") {
      try {
        opts.onConnect();
      } catch {
        /* host callback is best-effort */
      }
    }
    if (connectEl) connectEl.style.display = "none";
    if (crumbsEl) crumbsEl.style.display = "flex";
    if (listEl) listEl.style.display = "block";
    await loadPins({ upn: session && session.subjectUpn }).catch(() => null);
    await startBrowse();
  }

  function watchSession() {
    if (unsubAuth) return;
    unsubAuth = subscribeAuthSession((detail) => {
      if (detail?.type !== "logout") return;
      selected.clear();
      listingBound = false;
      refreshPullBtn();
      if (!listEl || disposed) return;
      const err = new Error("Signed out while this folder list was running.");
      err.signedOut = true;
      renderList([], err);
    });
  }

  async function startBrowse() {
    const prefix = activePrefix();
    const live =
      providerSource === "delegated" ||
      providerSource === "graph" ||
      typeof opts.listBoundChildren === "function";
    if (prefix) {
      let current = null;
      try {
        current = await (opts.getBidBinding || getBidBinding)(prefix);
      } catch (e) {
        current = { row: null, reason: "unread", error: e };
      }
      if (disposed) return;
      const node = boundFolderNode(current && current.row);
      if (node) {
        listingBound = live;
        await navigateTo(node, true);
        void renderDelta();
        return;
      }
      const browseReason = String((current && current.reason) || "");
      if (browseReason && browseReason !== "unbound") {
        listingBound = false;
        stack = [{ id: "", name: "SharePoint" }];
        renderCrumbs();
        const serverMsg = String((current && current.message) || "").trim();
        const msg =
          browseReason === "unread" || !serverMsg
            ? "Could not read this bid's SharePoint binding. Retry the folder list."
            : serverMsg;
        renderList([], new Error(msg));
        void renderDelta();
        void renderIngest();
        return;
      }
    }
    listingBound = false;
    await navigateTo({ id: "", name: "SharePoint" }, true);
    void renderDelta();
  }

  function refreshPullBtn() {
    if (!pullBtn) return;
    const n = selected.size;
    pullBtn.disabled = n === 0;
    pullBtn.textContent = n ? `Pull ${n} into AEP AI` : "Pull into AEP AI";
  }

  function renderCrumbs() {
    renderWorkspaceCrumbs(crumbsEl, stack, doc, popTo);
  }

  function sessionUpn() {
    return session && session.subjectUpn;
  }

  function activeBid() {
    try {
      const ctx = bidContext.get();
      if (!ctx || typeof ctx !== "object") return null;
      const project = String(ctx.project || "").trim();
      const bid = String(ctx.bid || "").trim();
      return project && bid ? { project, bid } : null;
    } catch {
      return null;
    }
  }

  function refreshChrome() {
    renderList(lastItems);
    void renderIngest();
  }

  function appendPdfNotesBanner() {
    if (!ingestEl || !peekPdfNotesPullFocus()) return;
    const banner = doc.createElement("div");
    banner.setAttribute("data-workspace-pdf-notes", "1");
    paintPdfNotesPickerFace(banner);
    ingestEl.appendChild(banner);
    ingestEl.style.display = "flex";
  }

  function activePrefix() {
    return workspaceBidPrefix(opts.getPrefix);
  }

  async function renderIngest() {
    if (!ingestEl) return;
    const bid = activeBid();
    ingestEl.textContent = "";
    if (!connected) {
      ingestEl.style.display = "none";
      return;
    }
    if (!bid) {
      if (peekPdfNotesPullFocus()) {
        appendPdfNotesBanner();
        ingestEl.style.display = "flex";
        return;
      }
      ingestEl.style.display = "none";
      return;
    }
    ingestEl.style.display = "flex";
    ingestEl.setAttribute("data-workspace-bid-bind", "1");
    const prefix = activePrefix();
    const getBinding = opts.getBidBinding || getBidBinding;
    const putBinding = opts.putBidBinding || putBidBinding;
    const label = doc.createElement("span");
    label.setAttribute("data-workspace-ingest-label", "1");
    if (!prefix) {
      label.textContent = tr("Open a bid to bind");
      ingestEl.appendChild(label);
      appendPdfNotesBanner();
      return;
    }
    const current = await getBinding(prefix);
    if (current && !current.row && ["unread", "binding_unread", "persist", "credentials"].includes(current.reason)) {
      const serverMsg = String(current.message || "").trim();
      label.textContent = current.reason === "unread" || !serverMsg
        ? "Could not read this bid's SharePoint binding. Retry the folder list."
        : bindFailureLine(current);
      ingestEl.append(label);
      appendPdfNotesBanner();
      return;
    }
    if (current?.row) {
      const lanes = bindingLanes(current.row);
      label.textContent = lanes.length
        ? `${tr("Bound on this bid")} — ${lanes.join(" · ")}`
        : tr("Bound on this bid");
      const srcNote = doc.createElement("p");
      srcNote.setAttribute("data-workspace-ingest-source", "1");
      srcNote.textContent = tr(
        "Pull reads the SharePoint source folder. Files already in this bid are the ingested copy.",
      );
      ingestEl.append(label, srcNote);
      appendPdfNotesBanner();
      return;
    }
    label.textContent = tr("Paste the library URL — not a pin name");
    const input = doc.createElement("input");
    input.type = "url";
    input.setAttribute("data-workspace-bid-bind-url", "1");
    input.setAttribute("aria-label", tr("Paste the library URL"));
    input.placeholder = tr("Paste the library URL");
    const remembered = readRememberedBindUrl();
    if (remembered) input.value = remembered;
    const submit = doc.createElement("button");
    submit.type = "button";
    submit.className = "luxon-wsp-btn luxon-wsp-btn--tiny";
    submit.setAttribute("data-workspace-bid-bind-submit", "1");
    submit.textContent = tr("Bind on this bid");
    submit.addEventListener("click", async () => {
      const out = await putBinding(prefix, input.value);
      if (out?.row) {
        await startBrowse();
        return;
      }
      label.textContent = bindFailureLine(out);
    });
    const srcNote = doc.createElement("p");
    srcNote.setAttribute("data-workspace-ingest-source", "1");
    srcNote.textContent = tr(
      "This binds the SharePoint source folder on this bid — not files already in the bid package.",
    );
    ingestEl.append(label, input, submit, srcNote);
    appendPdfNotesBanner();
  }

  function openPinned(pin) {
    const node = pinNavNode(pin);
    if (!node.id) return;
    if (listingBound) {
      stack = [node];
      void navigateTo(node);
      return;
    }
    stack = [{ id: "", name: "SharePoint" }, node];
    void navigateTo(node);
  }

  function renderPinsChrome() {
    if (!listEl) return;
    const pins = listPins();
    if (!pins.length && stack.length <= 1) {
      const hint = doc.createElement("div");
      hint.className = "luxon-wsp-pins-empty";
      hint.setAttribute("data-workspace-pin-empty", "1");
      hint.textContent = tr("Pin your working libraries — they'll be here on every device.");
      listEl.appendChild(hint);
    }
    if (isSyncPending()) {
      const note = doc.createElement("div");
      note.className = "luxon-wsp-sync-note";
      note.setAttribute("data-workspace-pin-sync", "1");
      note.textContent = tr("Pins work on this device. They'll sync when connected.");
      listEl.appendChild(note);
    }
    if (!pins.length) return;
    const sec = doc.createElement("div");
    sec.className = "luxon-wsp-pins";
    sec.setAttribute("data-workspace-pins", "1");
    const h = doc.createElement("div");
    h.className = "luxon-wsp-pins__head";
    h.textContent = tr("Pinned");
    sec.appendChild(h);
    for (const pin of pins) {
      const row = doc.createElement("div");
      row.className = "luxon-wsp-row";
      row.setAttribute("data-workspace-pin", pin.id);
      const icon = doc.createElement("span");
      icon.className = "luxon-wsp-row__icon";
      icon.textContent = ICON.folder;
      const main = doc.createElement("div");
      main.className = "luxon-wsp-row__main";
      const name = doc.createElement("div");
      name.className = "luxon-wsp-row__name";
      name.textContent = pin.label;
      main.appendChild(name);
      row.append(icon, main);
      const actions = doc.createElement("div");
      actions.className = "luxon-wsp-row__actions";
      const unpin = doc.createElement("button");
      unpin.type = "button";
      unpin.className = "luxon-wsp-btn luxon-wsp-btn--ghost luxon-wsp-btn--tiny";
      unpin.setAttribute("data-workspace-unpin", pin.id);
      unpin.textContent = tr("Unpin");
      unpin.addEventListener("click", (e) => {
        e.stopPropagation();
        togglePin(pin, { upn: sessionUpn() });
        refreshChrome();
      });
      actions.appendChild(unpin);
      row.appendChild(actions);
      row.addEventListener("click", () => openPinned(pin));
      sec.appendChild(row);
    }
    listEl.appendChild(sec);
  }

  function addPinToggle(row, item) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "luxon-wsp-pin-toggle";
    const on = isPinned(item);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.setAttribute("aria-label", on ? tr("Unpin") : tr("Pin"));
    btn.setAttribute("data-workspace-pin-toggle", item.id);
    btn.textContent = on ? "★" : "☆";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      togglePin(item, { upn: sessionUpn() });
      refreshChrome();
    });
    row.appendChild(btn);
  }

  async function loadChildren(folderId) {
    if (listingBound) {
      const prefixAtStart = activePrefix();
      const epoch = currentAuthEpoch();
      if (!prefixAtStart) {
        selected.clear();
        throw new Error("Could not list this folder — no bid is open.");
      }
      if (!String(folderId || "").trim()) {
        throw new Error("Could not read this bid's SharePoint binding. Retry the folder list.");
      }
      const list = opts.listBoundChildren || listBoundChildren;
      let items;
      try {
        items = await list(folderId, prefixAtStart, opts.boundListHooks || {});
      } catch (e) {
        if (currentAuthEpoch() !== epoch) {
          selected.clear();
          const err = new Error("Signed out while this folder list was running.");
          err.signedOut = true;
          throw err;
        }
        throw e;
      }
      if (currentAuthEpoch() !== epoch) {
        selected.clear();
        const err = new Error("Signed out while this folder list was running.");
        err.signedOut = true;
        throw err;
      }
      if (activePrefix() !== prefixAtStart) {
        selected.clear();
        throw new Error(
          "This folder list started on another bid. Open the folder again for the bid you are on.",
        );
      }
      const listedPrefix = prefixAtStart;
      void import("../tuesday_rail_arrive_paint.js")
        .then((mod) => {
          if (disposed || activePrefix() !== listedPrefix) return;
          mod.noteAccessibleArrival?.(doc, {
            prefix: listedPrefix,
            bid: listedPrefix.split("/").filter(Boolean).pop() || "",
          });
        })
        .catch(() => {
          /* the folder list already succeeded */
        });
      return items || [];
    }
    if (folderId === "") {
      const libs = await provider.listLibraries();
      return (libs || []).map((l) => ({
        id: l.id,
        name: l.name,
        kind: ITEM_KIND.FOLDER,
        pinKind: l.kind === "library" ? "library" : "folder",
        category: "folder",
        webUrl: l.webUrl || "",
        siteId: l.siteId || "",
        driveId: l.driveId || l.id,
        siteName: l.siteName || "",
        itemCount: l.itemCount,
        meta: l.itemCount != null ? `${l.itemCount} items · ${l.siteName || ""}` : l.siteName || "",
      }));
    }
    return (await provider.listFolder(folderId)) || [];
  }

  function renderList(items, loadError) {
    if (!listEl) return;
    lastItems = Array.isArray(items) ? items : [];
    listEl.textContent = "";
    const failureCtx = loadError && loadError.signedOut ? { signedIn: false } : {};
    const halt = paintWorkspaceListFaces({
      listEl,
      pickerCopy,
      loadError,
      failureCtx,
      items: lastItems,
      document: doc,
      onClose: () => close(),
      onRetry: loadError
        ? () => {
            const node = stack[stack.length - 1];
            if (node && node.id) return void navigateTo(node);
            return void startBrowse();
          }
        : undefined,
      providerSource,
      afterPractice: () => renderPinsChrome(),
    });
    if (halt) return;
    if (items && items.list_truncated) {
      const warn = doc.createElement("div");
      warn.className = "luxon-wsp-row luxon-wsp-row--list-trunc";
      warn.setAttribute("data-workspace-list-truncated", "1");
      warn.textContent = tr(
        "Graph folder list stopped after the page cap — remaining siblings are not shown. Open a subfolder or pull the rest in another pass.",
      );
      listEl.appendChild(warn);
    }
    // JB-4: the highway control — one click selects every file in this
    // folder (pulls used to be checkbox-by-checkbox, "one file at a time").
    const folderFiles = lastItems.filter((it) => !isFolder(it));
    if (folderFiles.length >= 2) {
      const allRow = doc.createElement("div");
      allRow.className = "luxon-wsp-row luxon-wsp-row--selectall";
      allRow.setAttribute("data-workspace-select-all", "1");
      const allCheck = doc.createElement("input");
      allCheck.type = "checkbox";
      allCheck.className = "luxon-wsp-check";
      allCheck.checked = folderFiles.every((it) => selected.has(it.id));
      const allLabel = doc.createElement("span");
      allLabel.className = "luxon-wsp-row__name";
      allLabel.textContent = `${tr("Select all")} ${folderFiles.length} ${tr("files here")}`;
      const sweep = () => {
        const on = !folderFiles.every((it) => selected.has(it.id));
        for (const it of folderFiles) {
          if (on) selected.set(it.id, it);
          else selected.delete(it.id);
        }
        refreshPullBtn();
        // Repaint so every row checkbox reflects the sweep.
        renderList(lastItems, null);
      };
      allCheck.addEventListener("click", (e) => {
        e.stopPropagation();
        sweep();
      });
      allRow.addEventListener("click", (e) => {
        if (e.target !== allCheck) sweep();
      });
      allRow.append(allCheck, allLabel);
      listEl.appendChild(allRow);
    }
    for (const item of lastItems) {
      const row = doc.createElement("div");
      row.className = "luxon-wsp-row";
      const icon = doc.createElement("span");
      icon.className = "luxon-wsp-row__icon";
      icon.textContent = iconFor(item);
      const main = doc.createElement("div");
      main.className = "luxon-wsp-row__main";
      const name = doc.createElement("div");
      name.className = "luxon-wsp-row__name";
      name.textContent = item.name;
      const meta = doc.createElement("div");
      meta.className = "luxon-wsp-row__meta";
      const bits = [];
      if (isFolder(item)) {
        if (item.meta) bits.push(item.meta);
      } else {
        const sz = formatBytes(item.sizeBytes);
        if (sz) bits.push(sz);
        if (item.revisionTag) bits.push(item.revisionTag);
        if (item.path) bits.push(item.path);
      }
      meta.textContent = bits.join(" · ");
      main.append(name, meta);
      row.append(icon, main);

      if (isFolder(item)) {
        row.setAttribute("data-workspace-folder", item.id);
        addPinToggle(row, item);
        row.addEventListener("click", () =>
          void navigateInto({ id: item.id, name: item.name }),
        );
        // Folder-entire pull: the checkbox selects the WHOLE folder (files +
        // subfolders, caps said); the row itself still navigates into it.
        const folderCheck = doc.createElement("input");
        folderCheck.type = "checkbox";
        folderCheck.className = "luxon-wsp-check";
        folderCheck.setAttribute("data-workspace-folder-check", item.id);
        folderCheck.checked = selected.has(item.id);
        folderCheck.title = tr(
          "Select the whole folder — every file inside pulls, subfolders included (caps are said, never silent).",
        );
        folderCheck.addEventListener("click", (e) => {
          e.stopPropagation();
          if (selected.has(item.id)) selected.delete(item.id);
          else selected.set(item.id, { id: item.id, name: item.name, kind: "folder" });
          folderCheck.checked = selected.has(item.id);
          refreshPullBtn();
        });
        row.appendChild(folderCheck);
      } else {
        row.setAttribute("data-workspace-item", item.id);
        if (isSuperseded(item)) {
          const chip = doc.createElement("span");
          chip.setAttribute("class", "luxon-pill");
          chip.textContent = "Superseded";
          row.appendChild(chip);
        }
        const check = doc.createElement("input");
        check.type = "checkbox";
        check.className = "luxon-wsp-check";
        check.checked = selected.has(item.id);
        const toggle = () => {
          if (selected.has(item.id)) selected.delete(item.id);
          else selected.set(item.id, item);
          check.checked = selected.has(item.id);
          refreshPullBtn();
        };
        check.addEventListener("click", (e) => {
          e.stopPropagation();
          toggle();
        });
        row.addEventListener("click", toggle);
        row.appendChild(check);
        appendPeekControl(row, item, { document: doc });
      }
      listEl.appendChild(row);
    }
  }

  async function navigateTo(node, replaceRoot = false) {
    if (replaceRoot) stack = [node];
    renderCrumbs();
    if (listEl) listEl.textContent = "";
    let items = [];
    let loadError = null;
    try {
      items = await loadChildren(node.id);
    } catch (e) {
      loadError = e || new Error("workspace load failed");
    }
    if (disposed) return;
    renderList(items, loadError);
    void renderIngest();
  }

  async function navigateInto(node) {
    stack.push(node);
    await navigateTo(node);
  }

  async function popTo(index) {
    stack = stack.slice(0, index + 1);
    await navigateTo(stack[stack.length - 1]);
  }

  function ensurePullName() {
    const row = backdrop?.querySelector("[data-workspace-pull-name]");
    if (!row) return;
    row.hidden = Boolean(activePrefix());
  }

  function applyPickerBidName() {
    const typed = String(backdrop?.querySelector("[data-workspace-pull-bid-name]")?.value || "").trim();
    if (!typed) return;
    const field = doc.getElementById("bid_panel")?.querySelector(".bid-prefix-input");
    if (field) field.value = typed;
  }

  function doPull() {
    applyPickerBidName();
    const pdfFocus = peekPdfNotesPullFocus();
    const items = applyPdfNotesPullOnItems([...selected.values()], subEl);
    if (pdfFocus && !items.length) return;
    void runWorkspacePull({
      items,
      onPull: opts.onPull,
      getPrefix: opts.getPrefix,
      pullBtn,
      statusEl: subEl,
      close,
      paintPullClass: paintPullClassRefuse,
      pullingLabel: tr("Pulling…"),
      failLabel: tr("Pull failed — try again, or add From my computer."),
    }).then((result) => {
      if (result && result.ok && pdfFocus && items.length) armPdfNotesStaged();
      if (result && !result.ok) {
        ensurePullName();
        backdrop?.querySelector("[data-workspace-pull-bid-name]")?.focus?.();
      }
    });
  }

  function close() {
    takePdfNotesPullFocus();
    if (typeof opts.onClose === "function") {
      try {
        opts.onClose();
      } catch {
        /* ignore */
      }
    }
    dispose();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (unsubAuth) {
      unsubAuth();
      unsubAuth = null;
    }
    if (backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    backdrop = crumbsEl = listEl = deltaEl = connectEl = ingestEl = pullBtn = subEl = null;
    selected.clear();
  }

  return {
    /** Open the overlay (starts on the connect view). */
    open() {
      if (disposed || backdrop) return;
      if (!doc) return;
      build();
    },
    /** Skip the connect screen (used by tests / pre-connected hosts). */
    connect,
    isConnected() {
      return connected;
    },
    selectedCount() {
      return selected.size;
    },
    close,
    dispose,
  };
}

