/**
 * Dark Decide cards for the MAI strips. Template CSS stays comment-free.
 */

export const MAI_FACES_STYLE_ID = "luxon-mai-faces";

export const MAI_FACES_CSS = `
[data-mai-journey] {
  display: inline-flex; align-items: center; margin: 6px 8px 6px 0; padding: 4px 10px; background: var(--lux-go-bg, #1f4f3a); color: var(--lux-go-fg, #b7f0d2); border: 1px solid var(--lux-go-border, #2f7a5a); border-radius: 999px; font-size: var(--lux-fs-xs, 0.8rem);
}
[data-mai-next-action] {
  display: inline-flex; align-items: center; margin: 6px 6px 6px 0; padding: 4px 10px; background: var(--lux-move-bg, #2a3544); color: var(--lux-move-fg, #9bd3ff); border: 1px solid var(--lux-move-border, #3d5a78); border-radius: 999px; font-size: var(--lux-fs-xs, 0.8rem); font-weight: 700; cursor: pointer;
}
[data-mai-step-state="upcoming"] {
  display: inline-flex; align-items: center; margin: 6px 6px 6px 0; padding: 4px 8px; background: transparent; color: var(--lux-text-muted, #9aa0a6); border: 1px solid var(--lux-border-subtle, #2c2f36); border-radius: 999px; font-size: var(--lux-fs-xs, 0.8rem);
}
.ds-mai-priced-boq,
.ds-mai-handoff,
.ds-mai-revision-pairs,
.ds-mai-reuse {
  margin: 8px 0; padding: 8px 10px; background: var(--lux-surface-raised, #1f232b); border: 1px solid var(--lux-border-subtle, #2c2f36); border-radius: var(--lux-r-card, 6px);
}
.ds-mai-priced-boq label,
.ds-mai-reuse label {
  display: inline-flex; align-items: center; gap: 4px; margin: 4px 8px 4px 0;
}
.ds-mai-priced-boq input[type="text"],
.ds-mai-reuse input[type="text"] {
  background: var(--lux-input-bg, #14171c); color: var(--lux-text, #e8eaed); border: 1px solid var(--lux-border, #3a3f48); border-radius: var(--lux-r-ctl, 4px); padding: 3px 6px; font-size: var(--lux-fs-xs, 0.8rem);
}
.ds-mai-priced-boq button.confirm,
.ds-mai-handoff button.confirm,
.ds-mai-reuse button.confirm {
  background: var(--lux-move-bg, #2a3544); color: var(--lux-move-fg, #9bd3ff); border: 1px solid var(--lux-move-border, #3d5a78); border-radius: var(--lux-r-ctl, 4px); padding: 4px 10px; font-size: var(--lux-fs-xs, 0.8rem); cursor: pointer;
}
.ds-group {
  margin: 6px 0; padding: 6px 8px; background: var(--lux-surface-raised, #1f232b); border: 1px solid var(--lux-border-subtle, #2c2f36); border-radius: var(--lux-r-card, 6px);
}
.ds-group[data-decision-group-focused="1"] {
  border-color: var(--lux-move, #4a90e2); background: var(--lux-move-bg, #2a3544);
}
[data-decision-group-doors] {
  display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 4px 0;
}
`;

export function installMaiFaceStyles(doc) {
  const root = doc || (typeof document !== "undefined" ? document : null);
  if (!root || typeof root.getElementById !== "function") return;
  if (root.getElementById(MAI_FACES_STYLE_ID)) return;
  const style = root.createElement("style");
  style.id = MAI_FACES_STYLE_ID;
  style.textContent = MAI_FACES_CSS;
  (root.head || root.documentElement).appendChild(style);
}
