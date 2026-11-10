/**
 * R8 — the middle pane is never blank. With no 3D model (none, failed, pending) the bid's
 * own summary fills the canvas host: stage, next step, rows by Form · Formless · Fix and the
 * failure reason. Layout and copy only; no route, gate or storage behaviour.
 */
import { tr } from "./i18n.js";
import { placeFinishScreenRows, releaseFinishScreenRows } from "./finish_screen_rows.js";
import { nextAction, openStatusLine, readSnapshotEvidence } from "./snapshot_evidence.js";
import { pathwayButton } from "./pathway_button.js";
import { reasonDoor, reasonEntry, reasonSentence } from "./reason_words.js";
import * as eventBus from "./event_bus.js";

export const MODEL_LESS_SUMMARY_ATTR = "data-model-less-summary";

const FFF_ROWS = Object.freeze([
  { key: "form", label: "Form" },
  { key: "formless", label: "Formless" },
  { key: "fix", label: "Fix" },
]);

function finiteCount(v) {
  const n = Number(v);
  return v != null && v !== "" && Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;
}

/**
 * @param {{
 *   bid?: string,
 *   stage?: string,
 *   nextStep?: string,
 *   action?: {panelId: string, button: string}|null,
 *   receipts?: string[],
 *   counts?: { form?: unknown, formless?: unknown, fix?: unknown },
 *   failure?: string,
 *   failureCode?: string,
 * }} input
 */
export function buildModelLessSummary(input = {}) {
  const counts = input.counts && typeof input.counts === "object" ? input.counts : {};
  return {
    bid: String(input.bid || "").trim(),
    stage: String(input.stage || "").trim(),
    nextStep: String(input.nextStep || "").trim(),
    action: input.action || null,
    receipts: Array.isArray(input.receipts) ? input.receipts : [],
    rows: FFF_ROWS.map((r) => ({ key: r.key, label: r.label, count: finiteCount(counts[r.key]) })),
    failure: String(input.failure || "").trim(),
    failureCode: String(input.failureCode || "").trim(),
  };
}

/**
 * Form · Formless · Fix counts the manifest carries. Each stays null when absent: never a guessed zero.
 * @param {object|null|undefined} manifest
 * @returns {{ form: number|null, formless: number|null, fix: number|null }}
 */
export function fffCountsFromManifest(manifest) {
  const bags = [manifest?.dfma, manifest?.validation, manifest?.viewer?.dfma].filter(
    (b) => b && typeof b === "object",
  );
  const pick = (keys) => {
    for (const bag of bags) {
      for (const key of keys) {
        const n = finiteCount(bag[key]);
        if (n !== null) return n;
      }
    }
    return null;
  };
  return {
    form: pick(["formedCount", "formCount"]),
    formless: pick(["formlessCount"]),
    fix: pick(["fixCount"]),
  };
}

const STYLE_ID = "luxon-model-less-summary-style";
const CSS = `
.luxon-model-less-summary{position:absolute;inset:var(--summary-top, 0px) 0 var(--summary-bottom, 0px);z-index:5;overflow:auto;padding:var(--lux-sp-5, 24px);background:#f7f5f3;color:#2a2526;font-family:system-ui,sans-serif;font-size:var(--lux-fs-sm, 0.875rem);box-sizing:border-box;display:flex;flex-direction:column;gap:var(--lux-sp-3);line-height:1.5}
.luxon-model-less-summary h2{margin:0 0 var(--lux-sp-3, 12px);font-size:var(--lux-fs-lg, 1.125rem)}
.luxon-model-less-summary p{margin:0}
.luxon-model-less-summary > button{min-height:44px;flex-shrink:0}
.luxon-model-less-fff{display:grid;grid-template-columns:1fr;gap:var(--lux-sp-3, 12px);margin:var(--lux-sp-4, 16px) 0;flex:1;min-height:min-content}
.luxon-model-less-row{display:flex;align-items:center;justify-content:space-between;gap:var(--lux-sp-3)}
.luxon-model-less-receipts{padding:var(--lux-sp-4);background:#fff;border:1px solid #d9d2cf;border-radius:var(--lux-r-card);overflow-wrap:anywhere;display:flex;flex-direction:column;gap:var(--lux-sp-2)}
.luxon-model-less-details{display:flex;flex-direction:column;gap:var(--lux-sp-3)}
.luxon-model-less-summary h3{margin:0;font-size:var(--lux-fs-md)}
.luxon-model-less-summary #luxon-scene-unread,.luxon-model-less-summary #luxon-phone-chips{position:static!important;max-height:none;max-width:100%;width:auto;flex-shrink:0}
.luxon-model-less-summary :is([data-shell-region="notif"],#ops_after_open_banner,#luxon-sos-primer){position:static!important;inset:auto!important;transform:none!important;width:auto!important;max-width:100%!important;height:auto!important;max-height:none!important;overflow:visible!important;flex-shrink:0;grid-column:1/-1;color:#e8eaed;background:#14161c;padding:var(--lux-sp-3);border-radius:var(--lux-r-card)}
body:has(#luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted)) [data-model-less-summary]{visibility:hidden;pointer-events:none}
body:has(#luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted)) [data-finish-screen-workspace]{visibility:hidden;pointer-events:none}
.luxon-model-less-summary > button.luxon-model-less-dismiss{position:absolute;top:var(--lux-sp-3, 12px);right:var(--lux-sp-3, 12px);min-height:32px;padding:0 var(--lux-sp-3);border:1px solid #d9d2cf;border-radius:var(--lux-r-card, 6px);background:#fff;color:#2a2526;font-size:var(--lux-fs-xs, 0.8rem);cursor:pointer}
.luxon-model-less-summary > button.luxon-model-less-dismiss:hover{background:#efecea}
.luxon-model-less-row{border:1px solid #d9d2cf;border-radius:var(--lux-r-card, 6px);padding:var(--lux-sp-3, 12px);background:#fff}
.luxon-model-less-row dt{font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;letter-spacing:.04em;color:#6b6264}
.luxon-model-less-row dd{margin:var(--lux-sp-1, 4px) 0 0;font-size:var(--lux-fs-md, 1rem);font-weight:600}
.luxon-model-less-failure{color:#8a2e1f}
.luxon-model-less-note{color:#6b6264;font-size:var(--lux-fs-xs, 0.8rem)}
@media (min-width:720px){
.luxon-model-less-summary{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);grid-template-areas:"title title" "stage stage" "next action" "fff details" "note note";grid-template-rows:auto auto auto minmax(min-content,1fr) auto}
.luxon-model-less-summary h2{grid-area:title}
.luxon-model-less-stage{grid-area:stage}
.luxon-model-less-next{grid-area:next}
.luxon-model-less-summary > button[data-pathway-tone="primary"]{grid-area:action}
.luxon-model-less-fff{grid-area:fff;margin:0}
.luxon-model-less-details{grid-area:details}
.luxon-model-less-note{grid-area:note}
.luxon-model-less-summary #luxon-scene-unread,.luxon-model-less-summary #luxon-phone-chips{grid-column:1/-1}
}
@media (max-width:719px){.luxon-model-less-summary{padding:var(--lux-sp-4, 16px)}.luxon-model-less-fff{grid-template-columns:1fr}}
`;

function ensureStyle(doc) {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

function node(doc, tag, cls, text) {
  const n = doc.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

let stopClearance = () => {};

function reserveChrome(doc, host, panel, summaryBid = "") {
  const win = doc.defaultView;
  const selectors = '#disclaimer_banner, [data-tuesday-rail], .spine-chrome, .luxon-shell-header';
  const parked = new Map();
  const shellOnlySelectors = ['[data-shell-region="notif"]', "#ops_after_open_banner", "#luxon-sos-primer"];
  const sync = () => {
    const visible = (el) => el.getClientRects().length && win.getComputedStyle(el).display !== "none";
    const top = Math.max(0, ...Array.from(doc.querySelectorAll(selectors)).filter(visible).map((el) => el.getBoundingClientRect().bottom));
    const dock = win.getComputedStyle(doc.body).getPropertyValue("--luxon-shell-bottom-h");
    panel.style.setProperty("--summary-top", `${Math.ceil(top)}px`);
    panel.style.setProperty("--summary-bottom", dock || "0px");
  };
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : null;
  const observe = () => {
    // In the three-pane layout the shell regions own their slots — the summary
    // must not steal notif/banner/primer out of them (C7 corridor bounds it
    // instead). Spine keeps parking everything into the reading flow.
    const inPanes = doc.documentElement?.getAttribute("data-layout") === "panes";
    if (inPanes) {
      releaseFinishScreenRows(doc);
      for (const selector of shellOnlySelectors) {
        const el = panel.querySelector(selector);
        if (el && parked.has(el)) {
          const { parent, next } = parked.get(el);
          parent?.insertBefore(el, next?.parentNode === parent ? next : null);
        }
      }
    }
    const parkedSelectors = inPanes
      ? ["#luxon-scene-unread", "#luxon-phone-chips"]
      : ["#luxon-scene-unread", "#luxon-phone-chips", ...shellOnlySelectors];
    for (const selector of parkedSelectors) {
      const el = doc.querySelector(selector);
      if (el && !panel.contains(el)) {
        if (!parked.has(el)) parked.set(el, { parent: el.parentElement, next: el.nextSibling });
        panel.appendChild(el);
      }
    }
    doc.querySelectorAll(selectors).forEach((el) => ro?.observe(el));
    sync();
  };
  const mo = new MutationObserver(observe);
  mo.observe(host, { childList: true, subtree: true });
  if (doc.documentElement) {
    mo.observe(doc.documentElement, { attributes: true, attributeFilter: ["data-layout"] });
  }
  win?.addEventListener("resize", sync);
  const unsubBid = summaryBid
    ? eventBus.subscribe("bid:context_changed", (payload) => {
        const nextBid = String(payload?.bid || "").trim();
        if (nextBid && nextBid !== summaryBid) clearModelLessSummary(doc);
      })
    : () => {};
  observe();
  return () => {
    unsubBid();
    ro?.disconnect(); mo.disconnect(); win?.removeEventListener("resize", sync);
    for (const [el, { parent, next }] of parked) {
      if (panel.contains(el)) parent?.insertBefore(el, next?.parentNode === parent ? next : null);
    }
  };
}

/**
 * Paint the summary over the canvas host. Replaces any previous summary.
 * @param {Document} doc
 * @param {HTMLElement|null} host  the canvas parent
 * @param {ReturnType<typeof buildModelLessSummary>} summary
 * @returns {HTMLElement|null}
 */
export function paintModelLessSummary(doc, host, summary) {
  if (!doc || !host || !summary) return null;
  clearModelLessSummary(doc);
  ensureStyle(doc);
  const panel = node(doc, "section", "luxon-model-less-summary");
  panel.setAttribute(MODEL_LESS_SUMMARY_ATTR, "1");
  panel.setAttribute("aria-label", tr("Bid summary (no 3D model)"));

  const dismiss = node(doc, "button", "luxon-model-less-dismiss", tr("Close"));
  dismiss.type = "button";
  dismiss.setAttribute("data-model-less-dismiss", "1");
  dismiss.addEventListener("click", () => clearModelLessSummary(doc));
  panel.appendChild(dismiss);

  if (summary.bid) panel.appendChild(node(doc, "h2", "", summary.bid));
  if (summary.stage) {
    panel.appendChild(node(doc, "p", "luxon-model-less-stage", `${tr("Stage")}: ${summary.stage}`));
  }
  if (summary.nextStep) {
    panel.appendChild(node(doc, "p", "luxon-model-less-next", `${tr("Next step")}: ${summary.nextStep}`));
  }
  if (summary.action) {
    panel.appendChild(pathwayButton(summary.action.button, { id: summary.action.panelId }, { primary: true, document: doc }));
  }

  const list = node(doc, "dl", "luxon-model-less-fff");
  for (const row of summary.rows) {
    const item = node(doc, "div", "luxon-model-less-row");
    item.setAttribute("data-fff-row", row.key);
    item.appendChild(node(doc, "dt", "", tr(row.label)));
    item.appendChild(node(doc, "dd", "", row.count == null ? tr("Not available") : String(row.count)));
    list.appendChild(item);
  }
  panel.appendChild(list);

  const details = node(doc, "div", "luxon-model-less-details");
  if (summary.failure) {
    details.appendChild(node(doc, "p", "luxon-model-less-failure", summary.failure));
    if (summary.action?.panelId !== "versions") {
      details.appendChild(pathwayButton("Inspect this snapshot in Versions →", { id: "versions" }, { quiet: true, document: doc }));
    }
    const entry = reasonEntry(summary.failureCode);
    if (entry.code && !entry.known) {
      // An unnamed reason gets Report this — the card posts to the
      // viewer-failures feed, then opens Platform Command where it lands.
      const door = reasonDoor(summary.failureCode);
      details.appendChild(
        pathwayButton(door.label, { id: door.id }, {
          quiet: true,
          document: doc,
          onClick: () => {
            void import("./viewer_failures.js").then((m) =>
              m.reportViewerFailure({ surface: "model_less_summary", reason: entry.code, bid: summary.bid }),
            );
            try {
              eventBus.publish("request:open_panel", { id: door.id, source: "pathway" });
            } catch {
              /* the pathway is best-effort */
            }
          },
        }),
      );
    }
    if (entry.code) {
      // The raw code stays one click away — behind Diagnostics, never on the face.
      const diag = node(doc, "details", "luxon-model-less-diag");
      diag.appendChild(node(doc, "summary", "", tr("Diagnostics")));
      diag.appendChild(node(doc, "code", "", entry.code));
      details.appendChild(diag);
    }
  }
  const receipts = node(doc, "section", "luxon-model-less-receipts");
  receipts.setAttribute("data-summary-receipts", "1");
  receipts.appendChild(node(doc, "h3", "", tr("Recent receipts")));
  if (summary.receipts.length) {
    for (const receipt of summary.receipts) receipts.appendChild(node(doc, "p", "", receipt));
  } else receipts.appendChild(node(doc, "p", "", tr("Not available")));
  details.appendChild(receipts);
  panel.appendChild(details);
  panel.appendChild(node(doc, "p", "luxon-model-less-note", tr("No 3D model is open for this bid. The summary above is what the bid holds.")));

  host.appendChild(panel);
  placeFinishScreenRows(doc);
  stopClearance = reserveChrome(doc, host, panel, summary.bid);
  return panel;
}

/** @param {Document} doc */
export function clearModelLessSummary(doc) {
  stopClearance();
  releaseFinishScreenRows(doc);
  doc?.querySelectorAll(`[${MODEL_LESS_SUMMARY_ATTR}="1"]`).forEach((n) => n.remove());
}

/**
 * Paint the bid's summary into the canvas host. No-op outside a document.
 * @param {object|null|undefined} manifestData
 * @param {{ bid?: string, failure?: string, failureCode?: string }} [opts]
 */
export function paintBidSummary(manifestData, { bid, failure = "", failureCode = "" } = {}) {
  const doc = typeof document !== "undefined" ? document : null;
  const host = doc?.getElementById("xeokit_canvas")?.parentElement || null;
  if (!host) return null;
  const ev = manifestData ? readSnapshotEvidence(manifestData) : null;
  const action = nextAction(ev);
  return paintModelLessSummary(
    doc,
    host,
    buildModelLessSummary({
      bid,
      stage: ev ? openStatusLine(ev) : tr("Not available"),
      nextStep: action.label,
      action,
      receipts: ev?.identity?.computeRunId ? [`${tr("Snapshot")}: ${ev.identity.computeRunId}`] : [],
      counts: fffCountsFromManifest(manifestData),
      failure: failure || (failureCode || ev?.reason ? reasonSentence(failureCode || ev?.reason) : ""),
      failureCode: failureCode || ev?.reason || "",
    }),
  );
}

