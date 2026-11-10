/** Original identity styles, loaded with the workspace disclosure. */
let _stylesInjected = false;

export function injectIdentityHeaderStyles() {
  if (_stylesInjected) return;
  _stylesInjected = true;
  const style = document.createElement("style");
  style.id = "identity-header-styles";
  style.textContent = `
    .id-header-root {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem 0.5rem;
      padding: 0.3rem 0.55rem;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #e8eaed;
      background: rgba(18, 20, 26, 0.96);
      border-bottom: 1px solid #3a3d44;
      min-height: 1.75rem;
    }
    .id-header-subject {
      font-weight: 600;
      color: #fff;
      max-width: 14rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    /* Signed-in emphasis: the MDCC email reads at a glance across the room. */
    .id-header-subject--on {
      font-size: var(--lux-fs-md, 1rem);
      font-weight: 700;
      letter-spacing: 0.01em;
      color: #eaf4ff;
      max-width: 26rem;
    }
    .id-header-avatar {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 1.6rem;
      height: 1.6rem;
      border-radius: 50%;
      background: linear-gradient(135deg, #2c4a6b, #4a90e2);
      color: #fff;
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 700;
      flex: 0 0 auto;
      box-shadow: 0 0 0 2px rgba(74, 144, 226, 0.35);
      position: relative;
    }
    .id-header-avatar::after {
      content: "";
      position: absolute;
      right: -1px;
      bottom: -1px;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      background: #3ddc84;
      border: 2px solid rgba(18, 20, 26, 0.96);
    }
    .id-header-chips {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 0.25rem;
    }
    .id-header-run--clickable {
      cursor: pointer;
    }
    .id-header-action {
      cursor: pointer;
    }
    [data-id-header-signout] {
      appearance: none;
      background: transparent;
      color: #c9d1d9;
      border: 1px solid #3a3f48;
      border-radius: 6px;
      padding: 2px 8px;
      font: inherit;
      line-height: 1.2;
    }
    .id-header-run--clickable:hover {
      border-color: var(--lux-move, #4a90e2);
    }
    .id-header-action:hover {
      border-color: var(--lux-move, #4a90e2);
      color: #cfe6ff;
    }
    /* BP-0: restore a real focus ring (was outline:none, fighting the global
       --lux-focus ring -- keyboard users lost the indicator). */
    .id-header-run--clickable:focus-visible,
    .id-header-action:focus-visible {
      outline: 2px solid var(--lux-focus, #4a90e2);
      outline-offset: 1px;
    }
    .id-header-role-viewer { border-color: #3a4a5a; color: #9bd3ff; }
    .id-header-role-operator { border-color: #3a5a3a; color: #9bf0b3; }
    .id-header-role-approver { border-color: #5a4a2a; color: #f6c177; }
    .id-header-role-admin { border-color: #5a2a4a; color: #f0a8d8; }
    /* Functional role class chips (the 4 MDCC clusters). */
    .id-header-classes { display: inline-flex; flex-wrap: wrap; gap: 0.25rem; }
    .id-header-class { font-weight: 600; letter-spacing: 0.01em; }
    .id-header-class-design_director { border-color: #5a4a2a; color: #f6c177; background: #2a2415; }
    .id-header-class-procurement { border-color: #2c4a6b; color: #9bd3ff; background: #14202e; }
    .id-header-class-commercial { border-color: #4a3a5a; color: #d6b8f0; background: #221a2a; }
    .id-header-class-production { border-color: #3a5a3a; color: #9bf0b3; background: #15241a; }
    .id-header-exec-dry_run { background: #1a2a4a; border-color: #2c4a6b; color: #9bd3ff; }
    .id-header-exec-llm { background: #4a3a18; border-color: #6a5520; color: #f6c177; }
    .id-header-gate-pass { background: #1f4a2f; border-color: #2f5a3a; color: #9bf0b3; }
    .id-header-gate-warn { background: #4a3a1f; border-color: #5a4524; color: #f6c177; }
    .id-header-gate-fail { background: #4a1f1f; border-color: #5a2f2f; color: #ff9a9a; }
    .id-header-cost-meter { font-size: var(--lux-fs-xs, 0.8rem); color: #b9c1cc; }
    .id-header-ground-rule-absorbed { margin: 0; }
    /* Project switcher styles - positioned near end of header */
    .project-switcher {
      margin-left: 0.5rem;
      position: relative;
    }
    .project-switcher-wrapper {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }
    .project-switcher-dropdown {
      appearance: none;
      background: var(--lux-surface-raised, #1f232a);
      border: 1px solid var(--lux-border, #3a3f48);
      color: var(--lux-text, #e8eaed);
      border-radius: 6px;
      font-size: var(--lux-fs-xs, 0.8rem);
      padding: 0.25rem 0.5rem;
      cursor: pointer;
      transition: border-color 0.2s;
      min-width: 150px;
    }
    .project-switcher-dropdown:hover {
      border-color: var(--lux-move, #4a90e2);
    }
    .project-switcher-dropdown:focus {
      outline: 2px solid var(--lux-focus, #4a90e2);
      outline-offset: 1px;
    }
    .project-switcher-current-label {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: var(--lux-text-muted, #9aa1ad);
      margin-right: 0.5rem;
      white-space: nowrap;
    }
  `;
  document.head.appendChild(style);
}
