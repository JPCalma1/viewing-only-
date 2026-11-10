/** One-click Bind from the Tuesday rail. PUT lives here — the rail face stays GET. */

import { tr } from "./i18n.js";
import { suppressWelcomeCard } from "./welcome_card.js";
import { bindTarget, focusBidName, selectBoundDraft, NAME_BEFORE_BIND, NAME_BID_PATH } from "./bid_upload_bind_context.js";
import { pathwayButton } from "./pathway_button.js";
import { openSharePointAddFilesRoute } from "./sharepoint_add_files_route.js";
import { bindingLanes, putBidBinding } from "./workspace/workspace_pins.js";
import {
  BIND_NO_PREFIX,
  BIND_SIGN_IN,
  BIND_SWITCHED,
  BIND_UNREAD,
  bindFailureLine,
  bindRecoveryPathway,
  clearRememberedBindUrl,
  readRememberedBindUrl,
  rememberBindUrl,
} from "./sharepoint_bind_client.js";
import { paintTuesdayRailReceipt } from "./tuesday_rail_receipt.js";
import { noteBoundArrival } from "./tuesday_rail_arrive_paint.js";

export const BIND_ARRIVE =
  "Connect this bid to its SharePoint folder.";
export const BIND_NEXT = "Bind folder";
export const BIND_RESULT = "You are being sent to paste the project's SharePoint folder (Bind).";
export const BIND_URL_LABEL = "Paste the project's SharePoint folder URL";
export { BIND_NO_PREFIX, BIND_SIGN_IN, BIND_UNREAD };
export const BIND_PASTE_PATH = "Paste the folder →";
export const BIND_OPEN_BID_PATH = "Open a bid →";
export const BIND_OPEN_PATH = "Open Bind →";

export function boundToBidLine(row) {
  const folderId = String(row?.folderId || "").trim();
  const siteId = String(row?.siteId || "").trim();
  const driveId = String(row?.driveId || "").trim();
  const lanes = bindingLanes(row);
  const laneBit = lanes.length ? lanes.join(" · ") : "library";
  const bits = [];
  if (siteId) bits.push(`site ${siteId}`);
  if (driveId) bits.push(`drive ${driveId}`);
  if (folderId) bits.push(`folder ${folderId}`);
  const ids = bits.join(" · ");
  const head = `${tr("Bound to this bid")} — ${laneBit}`;
  const line = ids ? `${head}. ${ids}.` : `${head}.`;
  if (String(row?.deltaTracking || "") !== "unavailable") return line;
  return `${line} ${tr("Change tracking is not available on this folder — each Pull checks every file.")}`;
}

function focusBindHighlight(panel) {
  if (!panel) return;
  for (const n of panel.querySelectorAll("[data-luxon-highlight]")) {
    n.removeAttribute("data-luxon-highlight");
  }
  const next = panel.querySelector("[data-role='tuesday-arrive-bind-next']");
  if (next) next.setAttribute("data-luxon-highlight", "1");
}

function clearPathways(host) {
  if (!host) return;
  for (const n of host.querySelectorAll("[data-pathway]")) n.remove();
}

function paintFailure(resultEl, host, doc, text, pathway) {
  if (resultEl) {
    resultEl.hidden = false;
    resultEl.removeAttribute("data-tuesday-bind-receipt");
    resultEl.textContent = tr(text);
  }
  clearPathways(host);
  if (!host || !pathway) return;
  host.appendChild(
    pathwayButton(pathway.label, pathway.payload, {
      document: doc,
      onClick: pathway.onClick,
    }),
  );
  paintTuesdayRailReceipt(doc, { stepId: "bind", sentence: tr(text) });
}

function revealBindSurface(doc) {
  suppressWelcomeCard();
  try {
    window.eventBus?.publish?.("request:open_panel", { id: "bid_upload", route: "sharepoint" });
  } catch {
    /* already on Bind */
  }
  try {
    openSharePointAddFilesRoute(doc);
  } catch {
    /* segment optional */
  }
}

const AFTER_BIND = ["pull", "process", "open", "decide", "return"];

/** The binding record is written. The rail's one forward move leaves Bind. */
function advanceRailPastBind(rail) {
  let next = "return";
  for (const id of AFTER_BIND) {
    const cell = rail.querySelector(`[data-tuesday-step="${id}"]`);
    if (!cell || cell.getAttribute("data-state") !== "ready") {
      next = id;
      break;
    }
  }
  rail.setAttribute("data-next-step", next);
  for (const cell of rail.querySelectorAll("[data-tuesday-step]")) {
    if (cell.getAttribute("data-next-step") === "1") cell.removeAttribute("data-next-step");
    cell.removeAttribute("data-luxon-highlight");
  }
  const target = rail.querySelector(`[data-tuesday-step="${next}"]`);
  if (!target) return;
  target.setAttribute("data-next-step", "1");
  target.setAttribute("data-luxon-highlight", "1");
}

function markRailReceipt(doc, row) {
  const rail = doc.getElementById("luxon-tuesday-rail");
  const cell = rail?.querySelector('[data-tuesday-step="bind"]');
  if (!cell || !row) return;
  cell.setAttribute("data-state", "bound");
  cell.setAttribute("data-receipt", "1");
  const line = boundToBidLine(row);
  cell.setAttribute("title", line);
  paintTuesdayRailReceipt(doc, { stepId: "bind", sentence: line });
  if (rail) advanceRailPastBind(rail);
}

function requestBindReadiness(box, opts = {}) {
  if (!box) return;
  void import("./sharepoint_bind_readiness.js")
    .then((m) => m.refreshBindReadiness(box, { document: opts.document, ...opts }))
    .catch(() => {
      /* readiness is advisory */
    });
}

export function paintBindArrive(doc, panel, opts = {}) {
  const existing = panel?.querySelector("[data-role='tuesday-arrive-bind']");
  if (!doc || !panel) return;
  if (existing) {
    requestBindReadiness(existing, { document: doc, ...opts });
    return;
  }
  const box = doc.createElement("div");
  box.dataset.role = "tuesday-arrive-bind";
  box.style.cssText = "display:grid;gap:8px;min-width:0;";
  const h2 = doc.createElement("h2");
  h2.textContent = tr(BIND_ARRIVE);
  const url = doc.createElement("input");
  url.type = "url";
  url.style.cssText = "width:100%;min-width:0;box-sizing:border-box;";
  url.dataset.role = "tuesday-arrive-bind-url";
  url.setAttribute("aria-label", tr(BIND_URL_LABEL));
  url.placeholder = tr(BIND_URL_LABEL);
  const next = doc.createElement("button");
  next.type = "button";
  next.dataset.luxonHighlight = "1";
  next.dataset.role = "tuesday-arrive-bind-next";
  next.textContent = tr(BIND_NEXT);
  const result = doc.createElement("p");
  result.dataset.role = "tuesday-arrive-bind-result";
  result.hidden = true;
  result.setAttribute("aria-live", "polite");
  const run = () => {
    void handleTuesdayBindClick({ document: doc, panel });
  };
  next.addEventListener("click", run);
  url.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      run();
    }
  });
  box.append(h2, url, next, result);
  const name = panel.querySelector(".bid-prefix-input")?.closest("label");
  if (name) name.after(box);
  else panel.prepend(box);
  requestBindReadiness(box, { document: doc, ...opts });
}

export async function handleTuesdayBindClick(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) return { receipt: false, reason: "no_doc", clicks: 1 };
  revealBindSurface(doc);
  const panel = opts.panel || doc.getElementById("bid_panel");
  if (!panel) return { receipt: false, reason: "no_panel", clicks: 1 };
  paintBindArrive(doc, panel, opts);
  focusBindHighlight(panel);
  const box = panel.querySelector("[data-role='tuesday-arrive-bind']");
  const result = panel.querySelector("[data-role='tuesday-arrive-bind-result']");
  const input = panel.querySelector("[data-role='tuesday-arrive-bind-url']");
  const remembered = readRememberedBindUrl();
  if (input && !String(input.value || "").trim() && remembered) input.value = remembered;
  const url = String(opts.url ?? input?.value ?? "").trim();
  let target;
  try { target = bindTarget(panel, opts); }
  catch (error) {
    rememberBindUrl(url);
    paintFailure(result, box, doc, error.message, {
      label: NAME_BID_PATH, payload: { id: "bid_upload" }, onClick: () => focusBidName(panel),
    });
    focusBidName(panel);
    return { receipt: false, reason: "invalid_prefix", clicks: 1 };
  }
  const { prefix, draft } = target;
  const put = typeof opts.putBidBinding === "function" ? opts.putBidBinding : putBidBinding;

  if (!url) {
    if (result) {
      result.hidden = false;
      result.removeAttribute("data-tuesday-bind-receipt");
      result.textContent = tr(BIND_RESULT);
    }
    clearPathways(box);
    if (box) {
      box.appendChild(
        pathwayButton(BIND_PASTE_PATH, { id: "bid_upload", route: "sharepoint" }, {
          document: doc,
          onClick: () => {
            if (input) {
              for (const n of input.ownerDocument.querySelectorAll("[data-luxon-highlight]")) {
                n.removeAttribute("data-luxon-highlight");
              }
              input.setAttribute("data-luxon-highlight", "1");
              input.focus?.();
            }
          },
        }),
      );
    }
    input?.focus?.();
    paintTuesdayRailReceipt(doc, { stepId: "bind", sentence: tr(BIND_RESULT) });
    return { receipt: false, reason: "need_url", clicks: 1 };
  }
  if (!prefix) {
    rememberBindUrl(url);
    paintFailure(result, box, doc, NAME_BEFORE_BIND, {
      label: NAME_BID_PATH,
      payload: { id: "bid_upload" },
      onClick: () => focusBidName(panel),
    });
    focusBidName(panel);
    return { receipt: false, reason: "no_prefix", clicks: 1 };
  }

  const out = await put(prefix, url);
  let still = "";
  try { still = bindTarget(panel, opts).prefix; } catch { /* draft was edited */ }
  if (out?.row && still !== prefix) {
    paintFailure(result, box, doc, BIND_SWITCHED, {
      label: BIND_OPEN_BID_PATH,
      payload: { id: "versions" },
    });
    return { receipt: true, reason: "bid_switched", clicks: 1, row: out.row };
  }
  if (out?.row) {
    if (draft) selectBoundDraft(panel, prefix);
    clearRememberedBindUrl();
    const line = boundToBidLine(out.row);
    if (result) {
      result.hidden = false;
      result.setAttribute("data-tuesday-bind-receipt", "1");
      result.textContent = line;
    }
    clearPathways(box);
    markRailReceipt(doc, out.row);
    noteBoundArrival(doc, {
      prefix,
      bid: String(prefix || "").split("/").filter(Boolean).pop() || "",
    });
    const choose = pathwayButton(tr("Choose files to pull →"), { id: "bid_upload", route: "sharepoint" }, {
      document: doc,
      onClick: () => panel.querySelector('[data-workspace="browse"]')?.click(),
    });
    choose.dataset.pullChoose = "1";
    box?.appendChild(choose);
    if (typeof opts.onBound === "function") opts.onBound(out.row);
    return { receipt: true, reason: "", clicks: 1, row: out.row };
  }
  const reason = String(out?.reason || "unread");
  const failText = bindFailureLine(out);
  paintFailure(result, box, doc, failText, bindRecoveryPathway(out));
  return { receipt: false, reason, clicks: 1 };
}
