/**
 * RCD view layer for the spine shell — the read-only Reference Condition Data
 * window (Understand pane) and its compact chip (Bring in pane).
 *
 * Extracted from spine_shell.js (frozen god-file): the shell mounts hosts and
 * subscribes to the `rcdDescriptor` store; everything the operator *sees*
 * about the baseline renders here. Pure view: lit templates + CSS string, no
 * stores, no bus — callers pass the descriptor and a navigation callback.
 *
 * Why two surfaces for one baseline (operator-flow doctrine):
 *   • Phase 1 — "open the bid": RCD baseline, requirements & constraints must
 *     be readable at the opening stage → the chip in Bring in.
 *   • Phase 2 — "scene identification": the full constraint-group window sits
 *     beside the model → the card in Understand.
 */

import { html } from "lit-html";
import { rcdChipParts, rcdFootLabels, rcdIsGrounding, rcdProposalBridge, rcdStatusPaintKey } from "./rcd_model.js";
import { tr } from "./i18n.js";

/** CSS for both RCD surfaces; the shell appends this to its injected style. */
export const RCD_VIEW_CSS = `
  /* Reference Condition Data window — a read-only project-baseline card in the
     Understand pane. It exists so operators can see the data the runtime is
     grounded in ("runtime effects are based on the RCD ingested"). It is part
     of the spine's converged stage content, not a new shell region or drawer
     panel, so the UI surface budget is untouched. */
  .luxon-shell-root[data-spine="1"] .spine-rcd-card {
    background: rgba(18, 20, 26, 0.96);
    border: 1px solid #2c2f36;
    border-radius: var(--lux-r-card, 6px);
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex: 0 0 auto;
    font-size: var(--lux-fs-md, 1rem);
    color: #c9d1d9;
  }
  .luxon-shell-root[data-spine="1"] .spine-rcd-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .luxon-shell-root[data-spine="1"] .spine-rcd-title {
    font-weight: 600;
    color: #f0f4f8;
    font-size: var(--lux-fs-lg, 1.125rem);
  }
  .luxon-shell-root[data-spine="1"] .spine-rcd-status {
    font-size: var(--lux-fs-sm, 0.875rem);
    border-radius: var(--lux-r-pill, 999px);
    padding: 1px 9px;
    border: 1px solid #34465c;
    white-space: nowrap;
  }
  .luxon-shell-root[data-spine="1"] .spine-rcd-status--approved { border-color: var(--lux-go-border, #2f6b3a); color: var(--lux-go-fg, #9be6a8); }
  .luxon-shell-root[data-spine="1"] .spine-rcd-status--draft { border-color: var(--lux-check-border, #5a4524); color: var(--lux-check-fg, #f6c177); }
  .luxon-shell-root[data-spine="1"] .spine-rcd-status--none { border-color: var(--lux-idle-border, #4a3a3a); color: var(--lux-idle-fg, #c79aa0); }
  .luxon-shell-root[data-spine="1"] .spine-rcd-ground {
    font-size: var(--lux-fs-sm, 0.875rem);
    color: #9aa0a6;
    margin: 0;
  }
  .luxon-shell-root[data-spine="1"] .spine-rcd-params {
    list-style: none;
    margin: 4px 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 2px 12px;
  }
  .luxon-shell-root[data-spine="1"] .spine-rcd-param {
    display: contents;
  }
  .luxon-shell-root[data-spine="1"] .spine-rcd-param-label { color: #c9d1d9; }
  .luxon-shell-root[data-spine="1"] .spine-rcd-param-count {
    text-align: right;
    color: #9aa0a6;
    font-variant-numeric: tabular-nums;
  }
  .luxon-shell-root[data-spine="1"] .spine-rcd-param--empty .spine-rcd-param-count { color: var(--lux-text-faint, #8a9099); }
  .luxon-shell-root[data-spine="1"] .spine-rcd-empty {
    color: #9aa0a6;
    font-size: var(--lux-fs-md, 1rem);
    line-height: 1.45;
    margin: 0;
  }
  /* Compact RCD brief in the Bring in pane — phase 1 of the operator flow
     ("open the bid — RCD baseline, requirements & constraints") needs the
     baseline visible at the opening stage, not only in Understand. */
  .luxon-shell-root[data-spine="1"] .spine-rcd-foot {
    font-size: var(--lux-fs-sm, 0.875rem);
    color: #9aa0a6;
    border-top: 1px solid #2c2f36;
    padding-top: 6px;
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
  }
`;

/**
 * Read-only Reference Condition Data window — the project's design baseline,
 * shown so operators can see what the runtime guidance is grounded in. When no
 * baseline is advertised it renders an honest teaching state rather than
 * pretending one exists.
 * @param {import("./rcd_model.js").RcdDescriptor} rcd
 */
export function rcdCardTemplate(rcd) {
  const present = Boolean(rcd && rcd.present);
  // Cold / absent: collapse the Understand teaching card — Welcome + Start here
  // own first-enter guidance; the Bring-in RCD chip still shows "none ingested".
  if (!present) return html``;
  const paintKey = rcdStatusPaintKey(rcd);
  const statusClass = paintKey === "approved_hollow" ? "draft" : paintKey || "draft";
  const statusLabel = rcd.status || "unversioned";
  const groundLine = rcdIsGrounding(rcd)
    ? "Runtime guidance is grounded in this project baseline."
    : rcd.status === "approved"
      ? "Approved flag — tables empty (not grounding yet)."
      : "Runtime guidance is not grounded in this baseline yet.";
  return html`
    <section class="spine-rcd-card" data-spine-rcd="" data-rcd-present="1">
      <div class="spine-rcd-head">
        <span class="spine-rcd-title">Reference Condition Data</span>
        <span class=${`spine-rcd-status spine-rcd-status--${statusClass}`} data-rcd-status=""
          >${statusLabel}</span
        >
      </div>
      <p class="spine-rcd-ground">${groundLine}</p>
      <ul class="spine-rcd-params">
        ${rcd.params.map(
          (p) => html`<li
            class=${p.count > 0 ? "spine-rcd-param" : "spine-rcd-param spine-rcd-param--empty"}
          >
            <span class="spine-rcd-param-label">${p.label}</span>
            <span class="spine-rcd-param-count">${p.count}</span>
          </li>`,
        )}
      </ul>
      <div class="spine-rcd-foot">
        ${rcdFootLabels(rcd).map((label) => html`<span>${label}</span>`)}
      </div>
    </section>
  `;
}

/**
 * Compact RCD chip for the Bring in pane. Read-only mirror of the window
 * above: status pill + weight summary; "View baseline" jumps to the full
 * window in Understand. Honest when nothing is ingested.
 * @param {import("./rcd_model.js").RcdDescriptor} rcd
 * @param {() => void} onOpen
 */
export function rcdChipTemplate(rcd, onOpen) {
  const present = Boolean(rcd && rcd.present);
  const paintKey = rcdStatusPaintKey(rcd);
  const statusKey = present ? (paintKey === "approved_hollow" ? "draft" : paintKey || "draft") : "none";
  const statusLabel = present ? (rcd.status || "unversioned") : "none ingested";
  const bridge = present ? null : rcdProposalBridge(rcd);
  return html`
    <section
      class="spine-rcd-brief"
      data-spine-rcd-chip=""
      data-rcd-present=${present ? "1" : "0"}
    >
      <span class="spine-rcd-title">${tr("RCD baseline")}</span>
      <span class=${`spine-rcd-status spine-rcd-status--${statusKey}`}>${tr(statusLabel)}</span>
      ${rcdChipParts(rcd).map(
        (part) => html`<span class="spine-rcd-brief-part">${part}</span>`,
      )}
      ${present
        ? html`<button
            type="button"
            class="spine-open-btn"
            data-spine-rcd-open=""
            @click=${onOpen}
          >
            ${tr("View baseline")}
          </button>`
        : bridge
          ? html`<button
              type="button"
              class="spine-open-btn luxon-pathway-btn"
              data-spine-rcd-pathway=${bridge.panelId}
              data-pathway=${bridge.panelId}
              @click=${() => {
                try {
                  globalThis.window?.eventBus?.publish?.("request:open_panel", { id: bridge.panelId });
                } catch {
                  /* best-effort */
                }
              }}
            >
              ${tr(bridge.buttonLabel)}
            </button>`
          : html``}
    </section>
  `;
}
