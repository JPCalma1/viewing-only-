/**
 * Semantic status for vendor fit, PDF+BOQ, unjoined BOQ, Return, provenance, and consume.
 * Template CSS stays comment-free.
 */

export const SEAM_STATUS_STYLE_ID = "luxon-seam-status";

export const SEAM_STATUS_CSS = `
.vendor-requirement-comparison {
  padding: 3px 8px; border-radius: var(--lux-r-ctl, 4px); font-size: var(--lux-fs-xs, 0.8rem); margin-top: 4px; display: inline-block;
}
.vendor-requirement-comparison[data-vendor-fit="fits"] {
  background: var(--lux-go-bg, #1f4f3a); color: var(--lux-go-fg, #b7f0d2); border: 1px solid var(--lux-go-border, #2f7a5a);
}
.vendor-requirement-comparison[data-vendor-fit="too large"] {
  background: var(--lux-act-bg, #5c2323); color: var(--lux-act-fg, #ffb4b4); border: 1px solid var(--lux-act-border, #cc5555);
}
.vendor-requirement-comparison[data-vendor-fit="envelope unread"] {
  background: var(--lux-check-bg, #3a3520); color: var(--lux-check-fg, #ffe08a); border: 1px solid var(--lux-check-border, #7a6520);
}
.pdf-boq-assembly-card {
  margin-top: 4px; padding: 4px 8px; background: var(--lux-surface, #12141a); border-left: 3px solid var(--lux-stage-formations, #4a90e2); border-radius: var(--lux-r-ctl, 4px); font-size: var(--lux-fs-xs, 0.8rem); color: var(--lux-text-2, #b9c1cc);
}
[data-boq-join-host] [data-boq-join-row] {
  display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 4px; padding: 4px 0; border-bottom: 1px solid var(--lux-border-subtle, #2c2f36);
}
[data-return-pack-manifest="1"] [data-return-pack-approved-item] {
  margin-top: 4px; padding: 2px 8px; border-left: 3px solid var(--lux-go-border, #2f7a5a); color: var(--lux-text, #e8eaed); font-size: var(--lux-fs-xs, 0.8rem);
}
[data-return-pack-manifest="1"] [data-return-pack-unresolved-item] {
  margin-top: 4px; padding: 2px 8px; border-left: 3px solid var(--lux-check-border, #7a6520); color: var(--lux-check-fg, #ffe08a); font-size: var(--lux-fs-xs, 0.8rem);
}
[data-parts-bank-provenance="1"] {
  margin-top: 4px; padding: 4px 8px; background: var(--lux-human-bg, #3a2a4a); color: var(--lux-human-fg, #d6c1ff); border: 1px solid var(--lux-human-border, #8a6acb); border-radius: var(--lux-r-ctl, 4px); font-size: var(--lux-fs-xs, 0.8rem);
}
[data-cross-bid-consume="1"] {
  font-size: var(--lux-fs-xs, 0.8rem);
}
[data-cross-bid-consume="1"][data-consume-verdict="compatible"] {
  color: var(--lux-go-fg, #b7f0d2);
}
[data-cross-bid-consume="1"][data-consume-verdict="needs_reengineering"] {
  color: var(--lux-act-fg, #ffb4b4);
}
[data-cross-bid-consume="1"][data-consume-verdict="conditions_unread"] {
  color: var(--lux-check-fg, #ffe08a);
}
`;

export function installSeamStatusStyles(doc) {
  const root = doc || (typeof document !== "undefined" ? document : null);
  if (!root || typeof root.getElementById !== "function") return;
  if (root.getElementById(SEAM_STATUS_STYLE_ID)) return;
  const style = root.createElement("style");
  style.id = SEAM_STATUS_STYLE_ID;
  style.textContent = SEAM_STATUS_CSS;
  (root.head || root.documentElement).appendChild(style);
}
