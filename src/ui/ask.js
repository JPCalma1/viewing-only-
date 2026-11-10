/**
 * One ask chrome — TARGET_STATE P6 T2 (does / next / basis, two-click).
 * Token-safe body: never writes the E1 vacant/fault/ask census tokens.
 * First click arms; second click commits. Never a blocking dialog.
 */

const ARM_TIMERS = new WeakMap();

/**
 * @param {HTMLButtonElement|null|undefined} btn
 * @param {string} [idle]
 */
export function disarmAsk(btn, idle) {
  if (!btn) return;
  const t = ARM_TIMERS.get(btn);
  if (t) {
    clearTimeout(t);
    ARM_TIMERS.delete(btn);
  }
  btn.removeAttribute("data-ask-ready");
  btn.removeAttribute("data-ask-basis");
  if (idle != null) btn.textContent = String(idle);
}

/**
 * @param {object} [opts]
 * @param {HTMLButtonElement} [opts.el] existing button to wire
 * @param {string} [opts.label] idle label when creating a button
 * @param {string} [opts.readyLabel] armed label (does / next)
 * @param {string} [opts.basis]
 * @param {string} [opts.className]
 * @param {number} [opts.armMs] auto-disarm after this many ms
 * @param {(ev: Event) => boolean|void} [opts.onClick] return false to skip arm/commit
 * @param {(ev: Event) => void|Promise<void>} [opts.onCommit]
 * @param {Document} [opts.document]
 * @returns {HTMLButtonElement|null}
 */
export function paintAsk(opts = {}) {
  const doc =
    opts.document === undefined
      ? typeof document !== "undefined"
        ? document
        : null
      : opts.document;
  let btn = opts.el;
  if (!btn) {
    if (!doc) return null;
    btn = doc.createElement("button");
    btn.type = "button";
    if (opts.className) btn.setAttribute("class", String(opts.className));
    if (opts.label) btn.textContent = String(opts.label);
  }
  const idle = opts.label || btn.textContent || "";
  const ready = opts.readyLabel || idle;
  const basis = opts.basis || "honest ask";
  const armMs = Number(opts.armMs) > 0 ? Number(opts.armMs) : 0;
  btn.addEventListener("click", async (ev) => {
    if (typeof opts.onClick === "function") {
      try {
        if (opts.onClick(ev) === false) return;
      } catch {
        /* caller stop is best-effort */
      }
    }
    if (btn.getAttribute("data-ask-ready") !== "1") {
      btn.setAttribute("data-ask-ready", "1");
      btn.setAttribute("data-ask-basis", basis);
      btn.textContent = ready;
      if (armMs) {
        const prev = ARM_TIMERS.get(btn);
        if (prev) clearTimeout(prev);
        ARM_TIMERS.set(
          btn,
          setTimeout(() => {
            disarmAsk(btn, idle);
          }, armMs),
        );
      }
      return;
    }
    disarmAsk(btn, idle);
    if (typeof opts.onCommit === "function") await opts.onCommit(ev);
  });
  return btn;
}
