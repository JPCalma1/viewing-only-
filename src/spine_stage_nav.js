/**
 * Spine stage nav — the four-stage tablist and its vocabulary.
 *
 * Extracted from `spine_shell.js` (frozen god-file) so the nav can grow —
 * progress dots, labels, hints — without pressing on the shell's budget.
 * Pure: stage definitions, the id normalizer, and the lit-html template.
 * The shell owns rendering, click handling, and store subscriptions.
 */

import { html } from "lit-html";
import { tr } from "./i18n.js";
import { STAGE_LEVEL_WORDS } from "./stage_progress.js";
import { STAGE_AREAS } from "./spine_stage_areas.js";
import { STAGE_COLORS, stageColor } from "./spine_stage_colors.js";
import { stageTabLabel } from "./stage_depth_labels.js";

export { STAGE_COLORS, stageColor };

/**
 * The four spine stages, in loop order, with display labels + hints.
 * Hint copy lives in spine_stage_areas.js (Menu / Help / Chat share it).
 */
export const STAGE_DEFS = Object.freeze([
  {
    id: "bring_in",
    label: "Bring in",
    hint: STAGE_AREAS.bring_in.jobLine,
  },
  {
    id: "understand",
    label: "Understand",
    hint: STAGE_AREAS.understand.jobLine,
  },
  {
    id: "decide",
    label: "Decide",
    hint: STAGE_AREAS.decide.jobLine,
  },
  {
    id: "issue",
    // Face must say Platform Command — founders scan tabs, not Menu flyouts.
    label: "Issue · Platform Command",
    hint: STAGE_AREAS.issue.jobLine,
  },
]);

const STAGE_IDS = Object.freeze(STAGE_DEFS.map((s) => s.id));
const DEFAULT_STAGE = "understand";

/**
 * Coerce an arbitrary value to a known stage id (default "understand").
 * @param {unknown} stage
 * @returns {string}
 */
export function normalizeStage(stage) {
  const s = String(stage == null ? "" : stage).trim();
  return STAGE_IDS.includes(s) ? s : DEFAULT_STAGE;
}

/**
 * The tablist template. Each tab carries a progress dot (see
 * `stage_progress.js`) so the operator can read the bid's position in the
 * loop at a glance — grey untouched, amber in progress, green done.
 * @param {unknown} active           current stage id
 * @param {Record<string,string>|null} progress  per-stage dot levels
 */
/**
 * Keyboard handler factory for the tablist (WAI-ARIA tabs pattern): Left /
 * Right move through the loop (wrapping), Home / End jump to the loop's
 * ends. Inactive tabs carry `tabindex="-1"` (roving tabindex), so the
 * tablist is one Tab stop and arrows do the in-list travel.
 *
 * @param {{ getActive: () => unknown, setActive: (id: string) => unknown,
 *           root: { querySelector?: Function } }} opts
 * @returns {(e: KeyboardEvent) => void}
 */
export function makeNavKeydown({ getActive, setActive, root }) {
  const ids = STAGE_DEFS.map((s) => s.id);
  return (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const cur = ids.indexOf(normalizeStage(getActive()));
    let next = cur;
    if (e.key === "ArrowLeft") next = (cur + ids.length - 1) % ids.length;
    else if (e.key === "ArrowRight") next = (cur + 1) % ids.length;
    else if (e.key === "Home") next = 0;
    else next = ids.length - 1;
    e.preventDefault();
    setActive(ids[next]);
    try {
      root?.querySelector?.(`[data-stage="${ids[next]}"]`)?.focus();
    } catch {
      /* focus is a nicety; the stage moved */
    }
  };
}

/**
 * The loop's next move = the first stage that isn't done yet. Surfacing it in
 * the bar answers "what do I do first?" at a glance, without hovering: a fresh
 * session lands on step 1, and the flag walks forward as stages complete.
 * @param {Record<string,string>|null} progress  per-stage dot levels
 * @returns {string|null}
 */
export function nextStageId(progress) {
  for (const s of STAGE_DEFS) {
    if (((progress && progress[s.id]) || "idle") !== "done") return s.id;
  }
  return null;
}

export function navTemplate(active, progress = null) {
  const current = normalizeStage(active);
  return html`
    <sl-tab-group class="spine-tabs">
      <div class="spine-tablist" role="tablist">
        ${STAGE_DEFS.map((s) => {
          const level = (progress && progress[s.id]) || "idle";
          let cls = "spine-tab";
          if (s.id === current) cls += " spine-tab--active";
          return html`
            <button
              type="button"
              role="tab"
              class=${cls}
              data-stage=${s.id}
              aria-selected=${s.id === current ? "true" : "false"}
              tabindex=${s.id === current ? "0" : "-1"}
              title=${tr(s.hint)}
            >
              <span
                class=${`spine-stage-dot spine-stage-dot--${level}`}
                data-stage-dot=${s.id}
                data-stage-level=${level}
                aria-hidden="true"
                title=${`${tr(stageTabLabel(s.id))}: ${tr(STAGE_LEVEL_WORDS[level])}`}
              ></span>
              ${tr(stageTabLabel(s.id))}
            </button>
          `;
        })}
      </div>
      <p class="spine-nav-guide" data-spine-nav-guide="">
        ${tr("Yellow What's next is the next step. Other stages stay available.")}
      </p>
    </sl-tab-group>
  `;
}

/**
 * Stage-bar dress — progress dots keep per-tab colour; no numbered chips and
 * no "→" so tabs cannot read as SOS ①–④ or a lock-step run. Kept beside
 * navTemplate and concatenated into the spine stylesheet by spine_shell.js.
 * No transitions/animations (motion-hygiene safe).
 */
export const STAGE_NAV_CSS = `
  .luxon-shell-root[data-spine="1"] .spine-tab:not(.spine-tab--active) {
    opacity: 0.55;
  }
  .luxon-shell-root[data-spine="1"] .spine-tab--next {
    border-color: #4a90e2; background: rgba(74, 144, 226, 0.16);
  }
  .luxon-shell-root[data-spine="1"] .spine-tab-flag {
    margin-left: 7px; padding: 0 6px; border-radius: 999px;
    font-size: var(--lux-fs-xs, 0.8rem); font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;
    background: #4a90e2; color: #0b1626; white-space: nowrap;
  }
  /* Responsive hygiene (toolbar pattern). The command bar is ONE nowrap row over
     a fixed 34px chrome reserve, so it must never wrap. The previous pass scrolled
     the WHOLE bar (overflow-x on .spine-chrome) and held the nav rigid — which
     pushed the right-hand actions off the edge ("Classic layout" sliced in half)
     and let the dim Decide/Issue tabs crowd under the semi-transparent command
     buttons. That read as "the tabs disturb the button" on narrow windows.
     Fix = split the row: a flexible, internally-scrolling NAV on the left and a
     FIXED action cluster on the right. The nav (the four stage tabs) is the only
     thing allowed to shrink and scroll within its own box; the actions never
     shrink, so Add data / Ask AI / Settings / Classic layout always stay whole
     and clickable. The chrome itself no longer scrolls, so nothing is clipped.
     No transitions/animations (motion-hygiene safe). */
  .luxon-shell-root[data-spine="1"] .spine-nav-host {
    flex: 0 1 auto; min-width: 0; overflow-x: auto; overflow-y: hidden;
  }
  /* The tablist is wrapped in an <sl-tab-group> (Shoelace), which defaults to a
     block that stretches to 100% of the nav-host and clips its own content — so
     a shrinking nav-host would just hide Decide/Issue with NO way to scroll to
     them (the nav-host never sees overflow). Make the group hug its content
     width instead: now it stays wider than the shrunken nav-host, the nav-host
     genuinely overflows, and the four tabs scroll into reach. */
  .luxon-shell-root[data-spine="1"] .spine-tabs {
    display: block; width: max-content; max-width: none;
  }
  /* Kill the Shoelace <sl-tab-group> built-in nav chrome. The spine slots its own
     custom tab buttons into the group, so Shoelace's default nav "track" (a 2px
     border-bottom that spans the group's full max-content width) and its
     active-tab indicator render as a stray ~570px line straight across the bar,
     past the dim Decide/Issue tabs — the "long box / line through the tabs"
     operators kept reporting as a disturbance. We draw our own per-stage active
     underline (see .spine-tab--active box-shadow below), so suppress Shoelace's
     track + indicator entirely. ::part() reaches into the component's shadow DOM
     from this document sheet; --track-width is the Shoelace API for the same. */
  .luxon-shell-root[data-spine="1"] .spine-tabs { --track-width: 0px; }
  .luxon-shell-root[data-spine="1"] .spine-tabs::part(nav) { border-bottom: 0; }
  .luxon-shell-root[data-spine="1"] .spine-tabs::part(tabs) { border-bottom: 0; }
  .luxon-shell-root[data-spine="1"] .spine-tabs::part(active-tab-indicator) { display: none; }
  /* Belt-and-suspenders: these are already flex:0 0 auto, but pin them here too so
     the action cluster can never be squeezed or scrolled out of reach. */
  .luxon-shell-root[data-spine="1"] .spine-cmd-host,
  .luxon-shell-root[data-spine="1"] .spine-exit-btn { flex: 0 0 auto; }
  /* Right-align the whole action cluster AND set it apart from the scrolling nav.
     The previous pass leaned on the posture pill's margin-left:auto (spine_shell
     SPINE_CSS) to push the actions to the right edge — but that pill is
     display:none on the landing (index.html .luxon-landing), so on a fresh,
     bid-less screen NOTHING anchored the cluster: Add data / Ask AI / Settings /
     Classic layout bunched up tight against the tabs while the whole right half
     of the bar sat empty. THAT is the "the buttons are disturbed" report. Anchor
     the cluster on the always-present command host so the actions sit on the
     right in every state — landing or loaded — and neutralise the pill's
     competing auto-margin so the free space isn't split (two auto-margins would
     strand the command bar mid-row). The hairline divider keeps the last visible
     tab from looking fused to the first button. On a narrow window the
     auto-margin collapses to 0, the nav shrinks + scrolls inside its own box, and
     the actions stay whole and clickable. No transitions (motion-safe). */
  .luxon-shell-root[data-spine="1"] .spine-cmd-host {
    margin-left: auto; padding-left: 10px; border-left: 1px solid #2c2f36;
  }
  .luxon-shell-root[data-spine="1"] .spine-posture { margin-left: 0; }
  /* Thin, unobtrusive scrollbar only when the tabs actually overflow (overlay /
     auto-hidden on macOS); keeps the nav clean at normal widths. */
  .luxon-shell-root[data-spine="1"] .spine-nav-host::-webkit-scrollbar { height: 6px; }
  .luxon-shell-root[data-spine="1"] .spine-nav-host::-webkit-scrollbar-thumb {
    background: #2c2f36; border-radius: 999px;
  }
  /* Per-stage colour on the progress dot — not a numbered chip (SOS collision). */
  .luxon-shell-root[data-spine="1"] .spine-tab[data-stage="bring_in"] .spine-stage-dot { background: rgba(63,182,182,0.20); }
  .luxon-shell-root[data-spine="1"] .spine-tab[data-stage="understand"] .spine-stage-dot { background: rgba(74,144,226,0.20); }
  .luxon-shell-root[data-spine="1"] .spine-tab[data-stage="decide"] .spine-stage-dot { background: rgba(160,108,213,0.22); }
  .luxon-shell-root[data-spine="1"] .spine-tab[data-stage="issue"] .spine-stage-dot { background: rgba(224,136,58,0.20); }
  .luxon-shell-root[data-spine="1"] .spine-tab--active[data-stage="bring_in"] .spine-stage-dot,
  .luxon-shell-root[data-spine="1"] .spine-tab--next[data-stage="bring_in"] .spine-stage-dot { background: var(--lux-stage-feed, #3fb6b6); }
  .luxon-shell-root[data-spine="1"] .spine-tab--active[data-stage="understand"] .spine-stage-dot,
  .luxon-shell-root[data-spine="1"] .spine-tab--next[data-stage="understand"] .spine-stage-dot { background: var(--lux-stage-formations, #4a90e2); }
  .luxon-shell-root[data-spine="1"] .spine-tab--active[data-stage="decide"] .spine-stage-dot,
  .luxon-shell-root[data-spine="1"] .spine-tab--next[data-stage="decide"] .spine-stage-dot { background: var(--lux-stage-decide, #a06cd5); }
  .luxon-shell-root[data-spine="1"] .spine-tab--active[data-stage="issue"] .spine-stage-dot,
  .luxon-shell-root[data-spine="1"] .spine-tab--next[data-stage="issue"] .spine-stage-dot { background: var(--lux-stage-detail, #e0883a); }
  /* Active tab also takes a matching underline in its own hue, so the selected
     stage is unmistakable and colour-keyed (not the single blue it was). */
  .luxon-shell-root[data-spine="1"] .spine-tab--active[data-stage="bring_in"] { box-shadow: inset 0 -2px 0 var(--lux-stage-feed, #3fb6b6); }
  .luxon-shell-root[data-spine="1"] .spine-tab--active[data-stage="understand"] { box-shadow: inset 0 -2px 0 var(--lux-stage-formations, #4a90e2); }
  .luxon-shell-root[data-spine="1"] .spine-tab--active[data-stage="decide"] { box-shadow: inset 0 -2px 0 var(--lux-stage-decide, #a06cd5); }
  .luxon-shell-root[data-spine="1"] .spine-tab--active[data-stage="issue"] { box-shadow: inset 0 -2px 0 var(--lux-stage-detail, #e0883a); }
  .luxon-shell-root[data-spine="1"] .spine-nav-guide {
    margin: 4px 0 0; padding: 0 2px;
    font-size: var(--lux-fs-xs, 0.8rem); line-height: 1.3; color: #8b949e;
    white-space: nowrap;
  }
`;
