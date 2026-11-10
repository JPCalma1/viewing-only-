/**
 * Platform Command chrome — shared styles + amber Suggested-next strip.
 * Kept out of manufacturing_dashboard_panel.js (line budget).
 * Hub stays glance-only (UAT); the NEXT strip sits beside it.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import { climbSuggestedFallbackPanel } from "./opened_climb_pathways.js";
import { doorHasWork } from "./door_has_work.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";
import { formatCollapsedEchoesLine } from "./platform_problem_board_strengthen.js";

const STYLE_ID = "luxon-platform-command-chrome";

/**
 * @param {Document} [doc]
 */
export function ensurePlatformCommandStyles(doc = document) {
  if (!doc?.head || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `.mfg-dash-panel{--pc-accent:#3d8bfd;--pc-next:#d6a84b;--pc-go:#5ec06d;--pc-surface:#1a1e28;--pc-raised:#222833}.mfg-dash-panel .step-dec-head h3{color:#f0f3f8;letter-spacing:.02em}.platform-command-hub-strip{border-color:#3a4658!important;background:linear-gradient(180deg,#1c2430 0%,#161b24 100%)!important;box-shadow:inset 0 1px 0 rgba(61,139,253,.12)}.platform-command-hub-cell{background:transparent;transition:background .15s ease}.platform-command-hub-cell[data-glance="sos"]{border-left:3px solid var(--pc-accent)}.platform-command-hub-cell[data-glance="next"]{border-left:3px solid var(--pc-next);background:rgba(214,168,75,.08)}.platform-command-hub-cell[data-climb-pass="true"]{border-left-color:var(--pc-go)}.platform-command-hub-cell[data-climb-pass="false"]{border-left-color:var(--pc-next)}.platform-command-live-cue{color:var(--pc-go)!important}.platform-command-live-cue[data-fff-owed="1"]{color:var(--pc-next)!important}@keyframes lux-pc-live-breathe{0%,100%{opacity:1}50%{opacity:.55}}@media (prefers-reduced-motion:no-preference){.platform-command-live-cue[data-live="1"]::before{content:"●";display:inline-block;margin-right:6px;animation:lux-pc-live-breathe 1.6s ease-in-out infinite}.platform-command-age[data-live="1"]{color:#9ecbff}}.platform-command-next-strip[data-live="1"]{box-shadow:inset 0 0 0 1px rgba(94,192,109,.25)}.platform-command-next-strip__live{font-size:var(--lux-fs-xs,0.8rem);font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--pc-go);border:1px solid rgba(94,192,109,.55);border-radius:4px;padding:2px 6px}.platform-command-next-strip__live[data-fff-owed="1"]{color:var(--pc-next);border-color:rgba(214,168,75,.55)}.platform-use-case-rail-strip{border-color:#3a4658!important;background:linear-gradient(135deg,#1a2230 0%,#161b24 60%)!important;box-shadow:inset 0 1px 0 rgba(61,139,253,.1)}.platform-use-case-lane{border-color:#3a4658!important;background:var(--pc-raised)!important}.platform-use-case-lane[data-use-case-lane="schedule"]{border-color:rgba(61,139,253,.45)!important}.platform-problem-board-row[data-priority="p0"]{border-color:rgba(233,92,92,.55)!important;background:rgba(233,92,92,.08)!important}.platform-problem-board-row[data-priority="p1"]{border-color:rgba(214,168,75,.45)!important;background:rgba(214,168,75,.07)!important}.platform-command-next-strip{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px;padding:10px 12px;border:1px solid rgba(214,168,75,.55);border-radius:8px;background:rgba(214,168,75,.1)}.platform-command-next-strip__label{font-size:var(--lux-fs-xs,0.8rem);font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--pc-next)}.platform-command-next-strip__text{flex:1 1 160px;font-size:var(--lux-fs-sm,0.875rem);font-weight:600;color:#f0f3f8;line-height:1.4}.platform-use-case-disclosure>summary{color:#c5d0e0!important;font-weight:600}`;
  doc.head.appendChild(style);
}

/**
 * Amber NEXT under the glance hub (hub itself stays pathway-free for UAT).
 * Prefer Shared problem board climb focus when present so strip = board Do this #1.
 * @param {HTMLElement|null} host
 * @param {{
 *   suggestedNextLine?: string,
 *   suggestedNextPanelId?: string,
 *   liveArmed?: boolean,
 *   fffWipOwed?: boolean,
 *   climbFocus?: {
 *     nextStripLine?: string,
 *     panelId?: string,
 *     afterClearLine?: string,
 *     collapsedLine?: string,
 *     stepFace?: string,
 *   }|null,
 * }|null} glance
 */
export function paintPlatformCommandNext(host, glance) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.platformCommandNext = "1";
  const focus = glance?.climbFocus && typeof glance.climbFocus === "object"
    ? glance.climbFocus
    : null;
  const focusLine = String(focus?.nextStripLine || "").trim();
  const line =
    focusLine || String(glance?.suggestedNextLine || "").trim();
  let panelId = climbSuggestedFallbackPanel({
    panelId: focus?.panelId || glance?.suggestedNextPanelId,
    bidOpened: snapshotAlreadyOpen(),
  });
  if (panelId && !doorHasWork(panelId)) panelId = "bid_upload";
  if (!line) {
    host.hidden = true;
    return;
  }
  host.hidden = false;
  const doc = host.ownerDocument || document;
  ensurePlatformCommandStyles(doc);

  const strip = doc.createElement("div");
  strip.className = "platform-command-next-strip";
  if (glance?.liveArmed) {
    strip.dataset.live = "1";
  }
  if (focusLine) strip.dataset.climbFocus = "1";

  const badge = doc.createElement("span");
  badge.className = "platform-command-next-strip__label";
  badge.textContent = focus?.stepFace
    ? tr(String(focus.stepFace))
    : tr("Next step");
  strip.appendChild(badge);

  if (glance?.liveArmed) {
    const live = doc.createElement("span");
    live.className = "platform-command-next-strip__live";
    live.dataset.role = "platform-command-next-live";
    if (glance?.fffWipOwed) live.dataset.fffOwed = "1";
    live.textContent = glance?.fffWipOwed
      ? tr("Live · FFF WIP (physical work still owed)")
      : tr("Live");
    strip.appendChild(live);
  }

  const text = doc.createElement("div");
  text.className = "platform-command-next-strip__text";
  text.textContent = line;
  strip.appendChild(text);

  const after = String(focus?.afterClearLine || "").trim();
  if (after) {
    const hint = doc.createElement("div");
    hint.className = "platform-command-next-strip__after";
    hint.dataset.afterClear = "1";
    hint.style.cssText =
      "font-size:var(--lux-fs-xs, 0.8rem);opacity:0.85;margin-top:2px;color:inherit";
    hint.textContent = tr(after);
    strip.appendChild(hint);
  }
  const collapsed = String(focus?.collapsedLine || "").trim();
  if (collapsed) {
    const quiet = doc.createElement("div");
    quiet.className = "platform-command-next-strip__collapsed";
    quiet.dataset.collapsedEchoes = "1";
    quiet.style.cssText =
      "font-size:var(--lux-fs-xs, 0.8rem);font-style:italic;opacity:0.75;margin-top:1px";
    quiet.textContent = formatCollapsedEchoesLine(collapsed, null, tr);
    strip.appendChild(quiet);
  }

  strip.appendChild(
    pathwayButton(doThisPathwayLabel(panelId), { id: panelId }, {
      document: doc,
      next: true,
    }),
  );
  host.appendChild(strip);
}
