/**
 * Back chip — the "go back is easy" half of the no-dead-ends rule.
 *
 * Deep-links jump you across panels (PO line → vendor catalog, component →
 * Docs revision…), but nothing remembered where you came from. The drawer
 * now shows one floating "← Back to <Panel>" chip after every cross-panel
 * jump. A bounded stack preserves nested panel payloads (row/tab/document),
 * stage, and bid context without adding breadcrumb chrome.
 */

import { tr } from "./i18n.js";

/**
 * @typedef {{
 *   panelId: string,
 *   label?: string,
 *   payload?: Record<string, unknown>,
 *   stage?: string|null,
 *   bidPrefix?: string,
 * }} BackContext
 *
 * @param {{
 *   document?: Document,
 *   onBack: (context: BackContext) => unknown,
 *   maxDepth?: number,
 * }} opts
 * @returns {{
 *   push(context: BackContext): void,
 *   showFor(panelId: string, label: string): void,
 *   clear(): void,
 *   depth(): number,
 *   dispose(): void,
 * }}
 */
export function createBackChip(opts = {}) {
  const doc = opts.document || document;

  const chip = doc.createElement("button");
  chip.type = "button";
  chip.setAttribute("class", "luxon-pill");
  chip.dataset.backChip = "";
  doc.body.appendChild(chip);

  const maxDepth = Math.max(1, Number(opts.maxDepth) || 5);
  /** @type {BackContext[]} */
  let stack = [];

  // UX PUSH 2 — Back stays reachable while the OS keyboard is open: the chip
  // pins above the keyboard line via the visual viewport. The lift ships
  // behind a dynamic import so the boot entry stays flat (TARGET_STATE §8);
  // the module owns the listener and the chip carries its detach hook.
  if (window.visualViewport) {
    import("./back_chip_keyboard.js").then((m) => m.attach(chip), () => {});
  }

  function paint() {
    const context = stack[stack.length - 1];
    if (!context?.panelId) {
      // Phase 7: a chip that hides under focus would strand it (the Help
      // overlay's Back); hand focus to the page so the drawer can restore it.
      chip.blur();
      chip.style.display = "none";
      delete chip.dataset.backTarget;
      delete chip.dataset.backDepth;
      return;
    }
    chip.textContent = `← ${tr("Back to")} ${tr(String(context.label || context.panelId))}`;
    chip.dataset.backTarget = context.panelId;
    chip.dataset.backDepth = String(stack.length);
    chip.style.display = "inline-block";
  }

  chip.addEventListener("click", () => {
    const context = stack.pop();
    paint();
    if (context?.panelId) opts.onBack?.(context);
  });

  function push(context) {
    const panelId = String(context?.panelId || "").trim();
    if (!panelId) return;
    const next = {
      ...context,
      panelId,
      label: String(context?.label || panelId),
      payload:
        context?.payload && typeof context.payload === "object"
          ? { ...context.payload, id: panelId }
          : { id: panelId },
    };
    const previous = stack[stack.length - 1];
    if (
      previous?.panelId === next.panelId &&
      JSON.stringify(previous.payload || {}) === JSON.stringify(next.payload || {})
    ) {
      stack[stack.length - 1] = next;
    } else {
      stack.push(next);
      if (stack.length > maxDepth) stack = stack.slice(-maxDepth);
    }
    paint();
  }

  function showFor(panelId, label) {
    push({ panelId, label, payload: { id: panelId } });
  }

  function clear() {
    stack = [];
    paint();
  }

  function depth() {
    return stack.length;
  }

  function dispose() {
    try {
      chip.detachKeyboardLine?.();
    } catch {
      /* the lift may never have attached — idempotent */
    }
    try {
      chip.remove();
    } catch {
      /* idempotent */
    }
  }

  return { push, showFor, clear, depth, dispose };
}
