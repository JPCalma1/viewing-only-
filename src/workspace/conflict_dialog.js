/**
 * Send-back conflict dialog — the "a file with that name already exists" choice.
 *
 * Same family as the workspace picker: hand-rolled, dependency-free, lazy-loaded
 * by the host (out of the entry chunk), append-to-body (no shell/drawer surface),
 * token-styled through `--lux-*`. It is pure presentation: it resolves a single
 * choice and disposes — the host performs the actual governed write-back.
 *
 * Resolves "overwrite" | "keep-both" | "cancel". Backdrop click + Escape +
 * Cancel all resolve "cancel" so a stray dismissal never clobbers a file.
 */

export const CONFLICT_STYLE_ID = "luxon-workspace-conflict-styles";

// Above the picker band (2147482000), below the coach band (2147483000).
const Z_BASE = 2147482500;

const CONFLICT_CSS = `.luxon-wsc-backdrop{position:fixed;inset:0;background:rgba(8,10,14,.55);z-index:${Z_BASE};display:flex;align-items:center;justify-content:center;padding:24px}.luxon-wsc-dialog{box-sizing:border-box;width:min(440px,calc(100vw - 32px));display:flex;flex-direction:column;gap:12px;background:var(--lux-surface-raised);color:var(--lux-text);border:1px solid var(--lux-border);border-radius:12px;box-shadow:0 18px 48px rgba(0,0,0,.6);padding:18px 18px 16px;z-index:${Z_BASE + 1};font:13px/1.5 sans-serif}.luxon-wsc-title{font-weight:650;font-size:var(--lux-fs-md, 1rem)}.luxon-wsc-body{color:var(--lux-text-2)}.luxon-wsc-body b{color:var(--lux-text)}.luxon-wsc-meta{color:var(--lux-text-muted);font-size:var(--lux-fs-xs, 0.8rem)}.luxon-wsc-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:4px}.luxon-wsc-btn{appearance:none;border:1px solid transparent;border-radius:8px;padding:7px 14px;font:inherit;font-weight:600;cursor:pointer}.luxon-wsc-btn:focus-visible{outline:2px solid var(--lux-focus);outline-offset:2px}.luxon-wsc-btn--primary{background:var(--lux-move-strong);color:var(--lux-move-on)}.luxon-wsc-btn--primary:hover{background:var(--lux-move-strong-hover)}.luxon-wsc-btn--danger{background:transparent;color:var(--lux-warn-on);border-color:var(--lux-warn)}.luxon-wsc-btn--danger:hover{background:var(--lux-warn-surface)}.luxon-wsc-btn--ghost{background:transparent;color:var(--lux-text-muted)}.luxon-wsc-btn--ghost:hover{color:var(--lux-text);border-color:var(--lux-border)}`;

/**
 * @param {{
 *   name?: string,
 *   existing?: { path?: string, revisionTag?: string } | null,
 *   doc?: Document, win?: Window,
 * }} [opts]
 * @returns {Promise<"overwrite"|"keep-both"|"cancel">}
 */
export function openConflictDialog(opts = {}) {
  const doc = opts.doc || (typeof document !== "undefined" ? document : null);
  const win = opts.win || (typeof window !== "undefined" ? window : null);
  if (!doc) return Promise.resolve("cancel");

  return new Promise((resolve) => {
    let done = false;
    let backdrop = null;

    function ensureStyle() {
      if (doc.getElementById(CONFLICT_STYLE_ID)) return;
      const style = doc.createElement("style");
      style.id = CONFLICT_STYLE_ID;
      style.textContent = CONFLICT_CSS;
      (doc.head || doc.documentElement).appendChild(style);
    }

    function finish(choice) {
      if (done) return;
      done = true;
      if (win) win.removeEventListener("keydown", onKey, true);
      if (backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      backdrop = null;
      resolve(choice);
    }

    function onKey(e) {
      if (e.key === "Escape") {
        e.stopPropagation();
        finish("cancel");
      }
    }

    ensureStyle();
    backdrop = doc.createElement("div");
    backdrop.className = "luxon-wsc-backdrop";
    backdrop.setAttribute("data-workspace-conflict", "1");
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) finish("cancel");
    });

    const dialog = doc.createElement("div");
    dialog.className = "luxon-wsc-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-label", "File already exists");

    const name = String(opts.name || "this file");
    const existing = opts.existing || {};

    const title = doc.createElement("div");
    title.className = "luxon-wsc-title";
    title.textContent = "A file with that name already exists";

    const body = doc.createElement("div");
    body.className = "luxon-wsc-body";
    const nameB = doc.createElement("b");
    nameB.textContent = name;
    body.append(nameB, doc.createTextNode(" is already in your workspace. How should AEP AI write it back?"));

    const meta = doc.createElement("div");
    meta.className = "luxon-wsc-meta";
    const where = existing.path ? existing.path : "";
    const rev = existing.revisionTag ? `current revision ${existing.revisionTag}` : "";
    meta.textContent = [where, rev].filter(Boolean).join(" · ");

    const actions = doc.createElement("div");
    actions.className = "luxon-wsc-actions";
    const mkBtn = (label, variant, choice) => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = `luxon-wsc-btn luxon-wsc-btn--${variant}`;
      b.setAttribute("data-conflict-choice", choice);
      b.textContent = label;
      b.addEventListener("click", () => finish(choice));
      return b;
    };
    const cancelBtn = mkBtn("Cancel", "ghost", "cancel");
    const overwriteBtn = mkBtn("Overwrite (new revision)", "danger", "overwrite");
    const keepBtn = mkBtn("Keep both", "primary", "keep-both");
    actions.append(cancelBtn, overwriteBtn, keepBtn);

    dialog.append(title, body, meta, actions);
    backdrop.appendChild(dialog);
    (doc.body || doc.documentElement).appendChild(backdrop);

    if (win) win.addEventListener("keydown", onKey, true);
    try {
      keepBtn.focus();
    } catch {
      /* focus is best-effort */
    }
  });
}

