/**
 * V5 — the post-validation pack chokepoint (WAY_FORWARD §21b).
 *
 * When Decision Space reads Go (open === 0 && validated >= 1), the Step 3
 * `Issue Deliverable Pack →` pathway opens Deliverables with the payload
 * `{ id: "withdraw", issueValidatedPack: true }`. The drawer re-publishes the
 * open payload as `navigation:panel_changed` AFTER the panel is mounted, so
 * the flag survives the panel's lazy first mount — the real channel for it.
 *
 * On the flag this leaf pre-selects the bid-wide fabrication_package scope
 * (the scope the release-gate verdict judges — deliverable_scope_gate: an
 * empty filter is the whole validated set) and reveals a 1-click
 * `Create & Open Pack for Approval →` that drives the panel's REAL create
 * button — not a parallel form — so the same POST, lock, error and
 * approve-focus logic applies.
 */

import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { tr } from "./i18n.js";

export const ISSUE_PACK_SCOPE = "fabrication_package";

/**
 * @param {{
 *   createForm: HTMLElement,
 *   scopeSelect: HTMLSelectElement,
 *   createBtn: HTMLButtonElement,
 *   createMsg: HTMLElement,
 *   onScope?: () => void,
 * }} ctx
 * @returns {{ activate: () => void, dispose: () => void }}
 */
export function mountIssueValidatedPack(ctx) {
  const doc = ctx?.createForm?.ownerDocument || document;
  let disposed = false;

  const block = doc.createElement("div");
  block.dataset.issuePack = "1";
  block.hidden = true;
  block.setAttribute(
    "style",
    "margin-top:8px;border:1px solid var(--lux-next-border, #c9a227);border-radius:6px;padding:8px 10px;background:var(--lux-next-strip, rgba(201, 162, 39, 0.12))",
  );

  const line = doc.createElement("div");
  line.setAttribute(
    "style",
    "color:var(--lux-next-text, #f0e6c0);font-size:var(--lux-fs-xs, 0.8rem);line-height:1.4;margin-bottom:6px",
  );
  line.textContent = tr(
    "Release Gate reads Go — every open row was validated. The validated scope is pre-selected below: one click creates the pack, an approver signs it off.",
  );
  block.appendChild(line);

  const row = doc.createElement("div");
  row.className = "panel-quick-actions";
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "panel-quick-btn panel-quick-btn--go";
  btn.dataset.issuePackCreate = "1";
  btn.textContent = tr("Create & Open Pack for Approval →");
  const msg = doc.createElement("span");
  msg.dataset.issuePackMsg = "1";
  msg.className = "ea-ops-footer";
  msg.setAttribute("style", "margin-left:8px;color:#9aa1ad");
  row.appendChild(btn);
  row.appendChild(msg);
  block.appendChild(row);
  ctx.createForm.appendChild(block);

  function activate() {
    if (ctx.scopeSelect) {
      ctx.scopeSelect.value = ISSUE_PACK_SCOPE;
      ctx.scopeSelect.dataset.scopePicked = "1";
    }
    ctx.onScope?.();
    block.hidden = false;
    try {
      scrollIntoViewRespectingMotion(ctx.createForm, { block: "start" });
    } catch {
      /* focus is best-effort */
    }
  }

  // The drawer republishes every open's payload once the panel exists, so a
  // lazy first mount still receives the flag; a non-flagged open does nothing.
  const unsub = eventBus.subscribe(TOPICS.NAVIGATION_PANEL_CHANGED, (p) => {
    if (disposed) return;
    if (String(p?.panelId || "") !== "withdraw") return;
    if (p?.payload?.issueValidatedPack !== true) return;
    activate();
  });

  btn.addEventListener("click", () => {
    if (btn.disabled) return;
    if (ctx.createBtn.disabled) {
      // Locked create (no bid / read-only role) — the panel already painted
      // the reason and its pathway; repeat it here so the click is not dead.
      msg.textContent = ctx.createBtn.title || tr("The create action is locked right now");
      return;
    }
    btn.disabled = true;
    msg.textContent = tr("Creating the pack…");
    ctx.createBtn.click();
    // Settle = the real handler replacing its "Creating…" marker with the
    // outcome (Created id · named fix). Note createBtn can stay disabled
    // after a refused create — that is its real state, not our lock.
    const started = Date.now();
    const poll = () => {
      if (disposed) return;
      if (ctx.createMsg.textContent !== "Creating…" || Date.now() - started > 120000) {
        btn.disabled = false;
        if (msg.textContent === tr("Creating the pack…")) msg.textContent = "";
        return;
      }
      setTimeout(poll, 30);
    };
    setTimeout(poll, 30);
  });

  return {
    activate,
    dispose: () => {
      disposed = true;
      unsub();
      block.remove();
    },
  };
}

export default { ISSUE_PACK_SCOPE, mountIssueValidatedPack };
