/**
 * First-session SOS primer — teaches upstream only until pattern family is green:
 * RCD¹ / Versions / STEP library / Loop Monitor. Three primary Do-this CTAs.
 * ★ ONM and ③–⑤ stay folded under "Later (after pattern green)". Menu map folded.
 * Dismiss once. Lives on the teaching overlay lane (Understand pane when the
 * spine is up) — never a second right rail over the canvas.
 */

import { pathwayButton } from "./pathway_button.js";
import { hooks } from "./viewer_main_hooks.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import { FFF_OFFSITE_SCOPE_FACE, SOS_LADDER, SOS_UPSTREAM_ONE_LINER } from "./sos_doctrine.js";
import { SOS_WHY } from "./sos_comprehension.js";
import { formatSosMenuMap } from "./sos_menu_map.js";
import { tr } from "./i18n.js";
import {
  bindPathwayDismiss,
  ensureTeachingOverlayStyles,
  placeTeachingOverlay,
  watchTeachingDock,
  watchWorkPanels,
} from "./teaching_overlay_lane.js";

export const SOS_PRIMER_DISMISS_KEY = "luxon.sosPrimer.dismissed.v1";

const STYLE_ID = "luxon-sos-primer-styles";

/**
 * Primary CTAs — upstream first moves only (never ONM / Manufacturing / STEP Decisions).
 * @type {ReadonlyArray<{ title: string, body: string, panelId: string }>}
 */
export const SOS_PRIMER_STEPS = Object.freeze([
  Object.freeze({
    title: "① Parts",
    body: "Menu → Versions (ASG Next) or STEP library — STEP-backed parts are the atoms.",
    panelId: "versions",
  }),
  Object.freeze({
    title: "② Pattern family",
    body:
      "Understand is open anytime — Menu → Loop Monitor after Process + Versions → Open. Pattern green unlocks ONM. Patterns mint forms; promote formless kits from the gaps of those forms (same ladder — formless never skips Pattern).",
    panelId: "loop_monitor",
  }),
  Object.freeze({
    title: "RCD¹ baseline",
    body:
      "Menu → RCD — Design Intent + site conditions (one package). Squeeze produces CAD → STEP → FIT; RCD² site instances only after compound STEP. Not inventing families yet.",
    panelId: "rcd",
  }),
]);

/**
 * Upstream ladder lines for the primer (RCD¹ + ① + ② only).
 * @returns {string[]}
 */
export function sosPrimerLadderLines() {
  return [
    "RCD¹ — Design Intent + site conditions (tabular + snapshots) before inventing families",
    `1. ${SOS_LADDER[0].label}`,
    `2. ${SOS_LADDER[1].label}`,
  ];
}

/**
 * Mid/downstream lines (★ ONM + ③–⑤) — shown only inside the Later disclose.
 * @returns {string[]}
 */
function sosPrimerLaterLines() {
  const lines = ["★ Aggregation plan / ONM (②→③) — not scored"];
  SOS_LADDER.forEach((s, i) => {
    if (i < 2) return;
    lines.push(`${i + 1}. ${s.label}`);
  });
  return lines;
}

/**
 * @param {Storage|null|undefined} storage
 * @param {{ hasBid?: boolean, guestMode?: boolean }} [opts]
 * @returns {boolean}
 */
export function shouldShowSosPrimer(storage, opts = {}) {
  if (opts.guestMode) return false;
  if (!opts.hasBid) return false;
  try {
    if (storage && storage.getItem(SOS_PRIMER_DISMISS_KEY) === "1") return false;
  } catch {
    /* storage blocked → allow show */
  }
  return true;
}

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .luxon-sos-primer {
      padding: 12px 14px;
      background: var(--lux-surface-raised, #1f232b);
      border: 1px solid var(--lux-info-border, #3a6ea5);
      border-radius: 10px;
      box-shadow: 0 10px 28px rgba(0,0,0,0.5);
      color: var(--lux-text, #e8eaed);
      font: 12px/1.45 system-ui, sans-serif;
    }
    .luxon-sos-primer h3 {
      margin: 0 0 4px;
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 700;
      color: #9ecbff;
    }
    .luxon-sos-primer__hint {
      margin: 0 0 6px;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #9aa1ad;
    }
    .luxon-sos-primer__why {
      margin: 0 0 8px;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #b9c1cc;
    }
    .luxon-sos-primer__disclose {
      margin: 8px 0 10px;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #9aa1ad;
    }
    .luxon-sos-primer__disclose summary {
      cursor: pointer;
      color: #9ecbff;
      margin-bottom: 6px;
    }
    .luxon-sos-primer__ladder {
      margin: 0 0 10px;
      padding-left: 1.2em;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #9aa1ad;
    }
    .luxon-sos-primer__step {
      margin: 0 0 8px;
      padding: 6px 8px;
      border: 1px solid #2c2f36;
      border-radius: 6px;
      background: rgba(18,20,26,0.85);
    }
    .luxon-sos-primer__step strong {
      display: block;
      margin-bottom: 2px;
      font-size: var(--lux-fs-xs, 0.8rem);
    }
    .luxon-sos-primer__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      margin-top: 10px;
    }
    .luxon-sos-primer__dismiss {
      margin-left: auto;
      background: transparent;
      border: 1px solid #3a3f48;
      color: #b9c1cc;
      border-radius: 6px;
      padding: 4px 10px;
      font: inherit;
      cursor: pointer;
    }
  `;
  doc.head.appendChild(style);
}

/**
 * @param {Document} doc
 * @param {string[]} lines
 * @returns {HTMLOListElement}
 */
function buildLadderOl(doc, lines) {
  const ladder = doc.createElement("ol");
  ladder.className = "luxon-sos-primer__ladder";
  for (const line of lines) {
    const li = doc.createElement("li");
    li.textContent = line.replace(/^\d+\.\s*/, "").replace(/^\s+/, "");
    if (line.includes("★") || line.startsWith("RCD¹")) {
      li.style.listStyle = "none";
      li.style.marginLeft = "-1em";
      if (line.includes("★")) li.style.color = "#9ecbff";
      li.textContent = line.trim();
    }
    ladder.appendChild(li);
  }
  return ladder;
}

/**
 * Mount the primer once. Idempotent per document.
 * @param {{
 *   storage?: Storage|null,
 *   document?: Document,
 *   hasBid?: boolean,
 *   guestMode?: boolean,
 * }} [opts]
 * @returns {() => void} dispose
 */
export function mountSosPrimerOnce(opts = {}) {
  const doc = opts.document || document;
  const storage = opts.storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
  if (!shouldShowSosPrimer(storage, opts)) return () => {};
  if (doc.getElementById("luxon-sos-primer")) return () => {};

  ensureTeachingOverlayStyles(doc);
  ensureStyles(doc);
  const root = doc.createElement("aside");
  root.id = "luxon-sos-primer";
  root.className = "luxon-sos-primer";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", tr("SOS primer"));

  const h = doc.createElement("h3");
  h.textContent = tr("SOS mint order (Interior DFMA)");
  root.appendChild(h);

  const oc = doc.createElement("p");
  oc.className = "luxon-sos-primer__oc";
  oc.dataset.fffOffsiteScope = "1";
  oc.textContent = tr(FFF_OFFSITE_SCOPE_FACE);
  // Phase 31 W4: sealed doctrine folds behind Help for non-admins — moved, never edited.
  const canAdmin =
    opts.canAdmin ??
    (typeof hooks.hasRole === "function" && Boolean(hooks.hasRole("admin")));
  if (canAdmin) root.appendChild(oc);

  const teach = doc.createElement("details");
  teach.className = "luxon-sos-primer__disclose";
  teach.dataset.sosPrimerTeach = "1";
  const teachSummary = doc.createElement("summary");
  teachSummary.textContent = tr("Why this order");
  teach.appendChild(teachSummary);
  if (!canAdmin) teach.appendChild(oc);

  const why = doc.createElement("p");
  why.className = "luxon-sos-primer__why";
  why.textContent = tr(SOS_WHY);
  teach.appendChild(why);

  const hint = doc.createElement("p");
  hint.className = "luxon-sos-primer__hint";
  hint.textContent = tr(SOS_UPSTREAM_ONE_LINER);
  teach.appendChild(hint);

  const drive = doc.createElement("p");
  drive.className = "luxon-sos-primer__hint";
  drive.dataset.sosPrimerDrive = "1";
  drive.textContent = tr(
    "Click Suggested next to open the next panel (Alt-click turns auto-steer on or off). Approve and Confirm are always your own click — silence is not consent.",
  );
  teach.appendChild(drive);

  // Upstream ladder only — RCD¹ + ① + ②. Mid/downstream stays folded.
  const ladder = buildLadderOl(doc, sosPrimerLadderLines());
  ladder.dataset.sosPrimerLadder = "1";
  teach.appendChild(ladder);

  const later = doc.createElement("details");
  later.className = "luxon-sos-primer__disclose";
  later.dataset.sosPrimerLater = "1";
  const laterSummary = doc.createElement("summary");
  laterSummary.textContent = tr("Later (after pattern green)");
  later.appendChild(laterSummary);
  const laterOl = buildLadderOl(doc, sosPrimerLaterLines());
  laterOl.dataset.sosPrimerLaterLadder = "1";
  later.appendChild(laterOl);
  teach.appendChild(later);

  const disclose = doc.createElement("details");
  disclose.className = "luxon-sos-primer__disclose";
  disclose.dataset.sosPrimerMap = "1";
  const summary = doc.createElement("summary");
  summary.textContent = tr("Menu map (decide loop × SOS)");
  disclose.appendChild(summary);

  const menuMap = doc.createElement("pre");
  menuMap.className = "luxon-sos-primer__why";
  menuMap.style.cssText =
    "white-space:pre-wrap;font:10px/1.4 ui-monospace,monospace;margin:0";
  menuMap.textContent = tr(formatSosMenuMap());
  disclose.appendChild(menuMap);
  teach.appendChild(disclose);
  root.appendChild(teach);

  // Action-first: three upstream Do-this cards; lecture stays folded.
  for (const step of SOS_PRIMER_STEPS) {
    const card = doc.createElement("div");
    card.className = "luxon-sos-primer__step";
    const title = doc.createElement("strong");
    title.textContent = tr(step.title);
    const body = doc.createElement("div");
    body.textContent = tr(step.body);
    card.append(title, body);
    card.appendChild(
      pathwayButton(doThisPathwayLabel(step.panelId), { id: step.panelId }, { document: doc }),
    );
    root.appendChild(card);
  }

  const actions = doc.createElement("div");
  actions.className = "luxon-sos-primer__actions";
  const dismiss = doc.createElement("button");
  dismiss.type = "button";
  dismiss.className = "luxon-sos-primer__dismiss";
  dismiss.textContent = tr("Got it");
  const unsubs = [];
  const teardown = () => {
    for (const u of unsubs) {
      try {
        u?.();
      } catch {
        /* idempotent */
      }
    }
    try {
      root.remove();
    } catch {
      /* idempotent */
    }
  };
  const dismissAndClose = () => {
    try {
      storage?.setItem(SOS_PRIMER_DISMISS_KEY, "1");
    } catch {
      /* best-effort */
    }
    teardown();
  };
  dismiss.addEventListener("click", dismissAndClose);
  actions.appendChild(dismiss);
  root.appendChild(actions);

  const place = () => placeTeachingOverlay(root, doc);
  unsubs.push(watchTeachingDock(doc, place));
  unsubs.push(watchWorkPanels(doc));
  unsubs.push(bindPathwayDismiss(root, dismissAndClose));

  return teardown;
}
