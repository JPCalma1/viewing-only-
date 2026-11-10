/**
 * First-run guided checklist (pure module + DOM renderer).
 *
 * Purpose: shrink a new operator's learning curve from "read the whole
 * help panel and hope" to "follow nine ticked steps once." It renders
 * INSIDE the existing Help drawer panel (UI_SURFACE_INVENTORY.md §2
 * `help` — KEEP, job = orientation), so it adds no shell region, drawer
 * panel, or pill: it is a content/behaviour swap of the panel's static
 * "How to use it" list, not new surface.
 *
 * The steps mirror the real first run — connect, upload, open, check
 * drawings, Accept / Reject / Defer on Vendor Links, read leftover gates, ask the helper — in the
 * same plain construction English the rest of the Help panel uses (no
 * "manifest", "gateway", "SSE"). Progress is a set of completed step ids
 * persisted to localStorage so the guide remembers where a user left off
 * across sessions.
 *
 * Split: the data + progress maths + storage parsing are pure and unit
 * tested; the renderer is pure DOM (createElement only, XSS-safe — no
 * user input touches innerHTML); the localStorage wiring lives in the
 * Help panel mount so this module stays testable with a fake store.
 */

import { tr, translateAnnouncement } from "./i18n.js";

export const FIRST_RUN_STORAGE_KEY = "luxon.firstRunGuide.doneIds.v1";

/**
 * The first-run path. Order matters — `computeGuideProgress` walks this
 * list to find the next undone step. Detail copy is construction English.
 */
export const FIRST_RUN_STEPS = Object.freeze([
  {
    id: "connect",
    title: "Connect to the service",
    detail:
      "Sign in with Microsoft. Use Chat → Settings only if connection needs a check. Then ingest (Feed).",
  },
  {
    id: "upload",
    title: "Upload a bid",
    detail:
      "Bring drawings in — From SharePoint or this device. OC on fittings (FFF) — Structural · MEP · ID; foundation/civil stay on site. Ingest (Feed) — From SharePoint (employee files) or Live Bid Package. Name like pilot-1, add ID + MEP, Upload. Approve writes live; then Open. Chat cannot ingest. Ask: in? dry running? Approve? Open? Not SKU.",
  },
  {
    id: "open",
    title: "Open the latest snapshot",
    detail:
      "Open loads the bid. Versions → Open newest. Mint (Feed) can continue. Authored Promote can unlock Formations (Loop Monitor) while types are still empty. Ask: Opened? Honest empty?",
  },
  {
    id: "docs",
    title: "Check the drawings are current",
    detail:
      "Docs support Formations — not the climb. STEP library then Loop Monitor ask shape. Replaced = newer revision. Ask shape on STEP / Pattern, not here.",
  },
  {
    id: "decide",
    title: "Accept, Reject, or Defer",
    detail:
      "Human gate — not a depth. Vendor Links after types exist — the card (OE) also says Decide · N prepared with Accept. Old names (leftover) Governance is Chat-only. Approve is Withdraw. Ask: types first?",
  },
  {
    id: "gates",
    title: "Read the gates",
    detail:
      "Old names (leftover) §5.1 colours live on Menu. Clearance is Platform Command. Soft gates warn, never block.",
  },
  {
    id: "command",
    title: "Clear the next problem",
    detail:
      "Detail · clearance — Platform Command. Names (ONM) and intent (RCD) land here when yellow names them. Ask: Do this #1? WIP (FFF) quiet? Follow that panel.",
  },
  {
    id: "issue",
    title: "Inspect and issue outputs",
    detail:
      "Detail — Outputs = look, Withdraw = release. Ask: looking or releasing? Did a person click Approve?",
  },
  {
    id: "ask",
    title: "Ask the stage category",
    detail:
      "Map — ask ingest / shape / gate / clearance for the tab you are on. Chat: what's next or order (SOS). Yellow What's next owns the click.",
  },
]);

const _VALID_IDS = new Set(FIRST_RUN_STEPS.map((s) => s.id));

/**
 * Design pass: each checklist step names the panel it happens on, so the
 * row can carry an Open → click (ticking alone never navigated — audit P4).
 * Ids match drawer registrations (see day_one_journey.js for the canon).
 */
export const FIRST_RUN_STEP_PANELS = Object.freeze({
  connect: "chat",
  upload: "bid_upload",
  open: "versions",
  docs: "docs",
  decide: "vendor_links",
  gates: "help",
  command: "manufacturing",
  issue: "withdraw",
  ask: "chat",
});

/**
 * Pure: progress summary over a list of completed step ids.
 * @param {string[]} doneIds
 * @returns {{done:number,total:number,percent:number,complete:boolean,nextStepId:string|null,nextStepTitle:string|null}}
 */
export function computeGuideProgress(doneIds) {
  const done = new Set(Array.isArray(doneIds) ? doneIds : []);
  const total = FIRST_RUN_STEPS.length;
  const completed = FIRST_RUN_STEPS.filter((s) => done.has(s.id)).length;
  const next = FIRST_RUN_STEPS.find((s) => !done.has(s.id)) || null;
  return {
    done: completed,
    total,
    percent: total ? Math.round((completed / total) * 100) : 0,
    complete: completed >= total,
    nextStepId: next ? next.id : null,
    nextStepTitle: next ? next.title : null,
  };
}

/**
 * Pure: return a new done-id list with `id` toggled on/off, kept in the
 * canonical step order and free of unknown ids.
 * @param {string[]} doneIds
 * @param {string} id
 * @param {boolean} on
 * @returns {string[]}
 */
export function toggleDoneId(doneIds, id, on) {
  const set = new Set(Array.isArray(doneIds) ? doneIds : []);
  if (on) set.add(id);
  else set.delete(id);
  return FIRST_RUN_STEPS.map((s) => s.id).filter((x) => set.has(x));
}

/**
 * Load completed step ids from a storage-like object (localStorage or a
 * test fake). Safe: returns [] on missing / corrupt / non-array data and
 * drops ids that are no longer real steps.
 * @param {{getItem?:(k:string)=>(string|null)}|null|undefined} storage
 * @returns {string[]}
 */
export function loadDoneIds(storage) {
  try {
    const raw = storage && storage.getItem ? storage.getItem(FIRST_RUN_STORAGE_KEY) : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id) => _VALID_IDS.has(id));
  } catch {
    return [];
  }
}

/**
 * Persist completed step ids (deduped, valid-only) to a storage-like
 * object. Returns the cleaned list actually written. Never throws.
 * @param {{setItem?:(k:string,v:string)=>void}|null|undefined} storage
 * @param {string[]} ids
 * @returns {string[]}
 */
export function saveDoneIds(storage, ids) {
  const clean = Array.from(
    new Set((Array.isArray(ids) ? ids : []).filter((id) => _VALID_IDS.has(id))),
  );
  try {
    if (storage && storage.setItem) {
      storage.setItem(FIRST_RUN_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {
    /* storage full / blocked — progress just won't persist, no crash */
  }
  return clean;
}

const _C = {
  bg: "rgba(22,25,31,0.6)",
  border: "#2c2f36",
  text: "#d2d6dc",
  muted: "#9aa1ad",
  accent: "#5ec06d",
};

/**
 * Render the guided checklist into a host element. Pure DOM, XSS-safe.
 *
 * @param {HTMLElement} host
 * @param {{ doneIds?: string[], onToggle?: (id:string, on:boolean)=>void }} [opts]
 */
export function renderFirstRunGuide(host, opts = {}) {
  if (!(host instanceof HTMLElement)) return;
  const doneIds = Array.isArray(opts.doneIds) ? opts.doneIds : [];
  const onToggle = typeof opts.onToggle === "function" ? opts.onToggle : null;
  const done = new Set(doneIds);
  const progress = computeGuideProgress(doneIds);

  host.innerHTML = "";

  // Header: title + "n of m done" + a thin progress bar.
  const header = document.createElement("div");
  header.className = "first-run-guide-header";
  header.setAttribute("style", "margin-bottom:8px");

  const headRow = document.createElement("div");
  headRow.setAttribute(
    "style",
    "display:flex;justify-content:space-between;align-items:baseline;gap:8px",
  );
  const title = document.createElement("span");
  title.textContent = tr("Arrive — this screen is the first-run checklist, not a bid");
  title.title = tr(
    "Control tour — not the climb. Ask the category for the tab you are on. Yellow What's next owns the click.",
  );
  title.setAttribute("style", `color:${_C.text};font-size:var(--lux-fs-xs, 0.8rem);font-weight:600`);
  const count = document.createElement("span");
  count.className = "first-run-guide-count";
  count.textContent = translateAnnouncement(`${progress.done} of ${progress.total} done`);
  count.setAttribute("style", `color:${_C.muted};font-size:var(--lux-fs-xs, 0.8rem)`);
  headRow.append(title, count);
  header.appendChild(headRow);

  const bar = document.createElement("div");
  bar.setAttribute(
    "style",
    `height:3px;border-radius:2px;background:${_C.border};margin-top:5px;overflow:hidden`,
  );
  const fill = document.createElement("div");
  fill.className = "first-run-guide-bar";
  fill.setAttribute(
    "style",
    `height:100%;width:${progress.percent}%;background:${_C.accent};transition:width 0.2s`,
  );
  bar.appendChild(fill);
  header.appendChild(bar);
  host.appendChild(header);

  // Steps.
  const list = document.createElement("div");
  list.className = "first-run-guide-steps";
  FIRST_RUN_STEPS.forEach((step, i) => {
    const isDone = done.has(step.id);
    const item = document.createElement("button");
    item.type = "button";
    item.className = "first-run-guide-step";
    item.dataset.stepId = step.id;
    item.dataset.done = isDone ? "true" : "false";
    item.setAttribute("aria-pressed", isDone ? "true" : "false");
    item.setAttribute(
      "style",
      [
        "display:grid",
        "grid-template-columns:20px 1fr",
        "gap:8px",
        "align-items:start",
        "width:100%",
        "text-align:left",
        "padding:6px 8px",
        `border:1px solid ${_C.border}`,
        "border-radius:4px",
        "margin-bottom:4px",
        `background:${_C.bg}`,
        "cursor:pointer",
        "font:inherit",
      ].join(";"),
    );

    const ind = document.createElement("span");
    ind.className = "first-run-guide-check";
    ind.textContent = isDone ? "\u2713" : String(i + 1);
    ind.setAttribute(
      "style",
      [
        "display:inline-flex",
        "align-items:center",
        "justify-content:center",
        "width:18px",
        "height:18px",
        "border-radius:50%",
        `border:1px solid ${isDone ? _C.accent : _C.border}`,
        `color:${isDone ? "#0c1a0f" : _C.muted}`,
        `background:${isDone ? _C.accent : "transparent"}`,
        "font-size:var(--lux-fs-xs, 0.8rem)",
        "font-weight:700",
      ].join(";"),
    );

    const txt = document.createElement("div");
    const t = document.createElement("div");
    t.textContent = tr(step.title);
    t.setAttribute(
      "style",
      `color:${_C.text};font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;${isDone ? "text-decoration:line-through;opacity:0.7" : ""}`,
    );
    const d = document.createElement("div");
    d.textContent = tr(step.detail);
    d.setAttribute("style", `color:${_C.muted};font-size:var(--lux-fs-xs, 0.8rem);line-height:1.4;margin-top:2px`);
    txt.append(t, d);

    // Audit P4: ticking never navigated — carry the panel click on the row.
    const panelId = FIRST_RUN_STEP_PANELS[step.id];
    if (panelId) {
      const go = document.createElement("button");
      go.type = "button";
      go.className = "first-run-guide-open";
      go.dataset.panelId = panelId;
      go.textContent = tr("Open →");
      go.setAttribute(
        "style",
        `background:none;border:1px solid ${_C.border};border-radius:4px;color:${_C.accent};` +
          "cursor:pointer;font:inherit;font-size:var(--lux-fs-xs, 0.8rem);padding:1px 6px;margin-top:4px;justify-self:start",
      );
      go.addEventListener("click", (e) => {
        e.stopPropagation();
        try {
          window.eventBus?.publish?.("request:open_panel", {
            id: panelId,
            source: "first_run_guide",
          });
        } catch {
          /* best-effort */
        }
      });
      txt.appendChild(go);
    }

    item.append(ind, txt);
    if (onToggle) {
      item.addEventListener("click", () => onToggle(step.id, !isDone));
    }
    list.appendChild(item);
  });
  host.appendChild(list);

  // Footer: next-step nudge, or a done banner.
  const footer = document.createElement("div");
  footer.className = "first-run-guide-footer";
  footer.setAttribute("style", "margin-top:6px;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.4");
  if (progress.complete) {
    footer.textContent = tr(
      "Control tour done — you're set. Yellow What's next is the GPS now. Tick a step again to revisit it.",
    );
    footer.style.color = _C.accent;
  } else if (progress.nextStepTitle) {
    // Demoted voice: this is the control-tour checklist, not the GPS.
    // Next-step used to be text-only — first-week Help hid Open → below the fold.
    const nudge = document.createElement("span");
    nudge.textContent =
      translateAnnouncement(`Next: ${progress.nextStepTitle}`) +
      " · " +
      tr("(checklist — yellow What's next owns the live click)");
    footer.appendChild(nudge);
    footer.style.color = _C.muted;
    const nextPanel = FIRST_RUN_STEP_PANELS[progress.nextStepId];
    if (nextPanel) {
      const go = document.createElement("button");
      go.type = "button";
      go.className = "first-run-guide-open first-run-guide-next-open";
      go.dataset.panelId = nextPanel;
      go.textContent = tr("Open →");
      go.setAttribute(
        "style",
        `background:none;border:1px solid ${_C.border};border-radius:4px;color:${_C.accent};` +
          "cursor:pointer;font:inherit;font-size:var(--lux-fs-xs, 0.8rem);padding:1px 6px;margin-left:8px",
      );
      go.addEventListener("click", (e) => {
        e.stopPropagation();
        try {
          window.eventBus?.publish?.("request:open_panel", {
            id: nextPanel,
            source: "first_run_guide",
          });
        } catch {
          /* best-effort */
        }
      });
      footer.appendChild(go);
    }
  }
  host.appendChild(footer);
}
