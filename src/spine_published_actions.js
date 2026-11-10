/**
 * "Proposed at last publish" card — extracted from spine_shell.js (frozen).
 *
 * A historical record only. It never actuates navigation; the live runtime
 * completion is the sole operator-facing Next route.
 */

import { html } from "lit-html";

function nextTone(severity) {
  const s = String(severity || "").trim().toLowerCase();
  if (s === "act" || s === "error") return "act";
  if (s === "warn" || s === "warning") return "warn";
  return "info";
}

/**
 * @param {Array<{id?:string,severity?:string,title?:string,detail?:string,command?:string,stage?:string}>} actions
 */
export function publishedActionsTemplate(actions) {
  const list = Array.isArray(actions) ? actions.filter((a) => a && a.id) : [];
  if (list.length === 0) return html``;
  return html`
    <section class="spine-pub-card" data-spine-published="" data-historical="1">
      <div class="spine-pub-head">
        <span class="spine-pub-title">Proposed at last publish</span>
        <span class="spine-pub-count" data-pub-count="">${list.length}</span>
      </div>
      <ul class="spine-pub-list" aria-label="Historical publish proposals (not clickable)">
        ${list.map((a) => {
          const tone = nextTone(a.severity);
          const label = a.title || a.id;
          const detail = a.detail
            ? html`<span class="spine-pub-detail">${a.detail}</span>`
            : null;
          return html`<li
            class=${`spine-pub-item spine-pub-item--${tone} spine-pub-item--history`}
            data-pub-id=${a.id || ""}
            data-historical="1"
            aria-disabled="true"
            title="Historical only — use Suggested next to act"
          >
            <span class="spine-pub-dot"></span>
            <span class="spine-pub-text">
              <span class="spine-pub-label">${label}</span>
              ${detail}
            </span>
          </li>`;
        })}
      </ul>
      <p class="spine-pub-foot">
        Not clickable — historical publish record. Use live Suggested next to act on current posture.
      </p>
    </section>
  `;
}

export const SPINE_PUBLISHED_CSS = `
  .luxon-shell-root[data-spine="1"] .spine-pub-item--history {
    cursor: default;
    pointer-events: none;
    user-select: text;
    opacity: 0.9;
  }
  .luxon-shell-root[data-spine="1"] .spine-pub-foot {
    font-style: italic;
  }
`;
