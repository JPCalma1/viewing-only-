/**
 * Back-chip keyboard line (UX PUSH 2).
 *
 * On iOS the layout viewport keeps its height while the OS keyboard covers
 * the bottom of the screen, so the fixed-bottom Back chip can sit under the
 * keyboard exactly when the operator is typing in a panel. This module pins
 * the chip just above the keyboard line using the visual viewport (Android
 * already resizes innerHeight with the keyboard, so the math no-ops there,
 * and desktop never fires it).
 *
 * It ships behind a dynamic import from drawer_back_chip.js — the boot
 * entry never rises (TARGET_STATE §8 rule) — and owns the listener lifetime:
 * the chip carries the detach hook so dispose() can release it.
 */

/**
 * Attach the keyboard-line sync to a Back chip.
 *
 * @param {HTMLElement|null} chip the Back chip element
 * @param {Window|{innerHeight?: number, visualViewport?: object}} [win]
 * @returns {(() => void)|null} detach function, or null when unsupported
 */
export function attach(chip, win = typeof window !== "undefined" ? window : null) {
  const vv = win && win.visualViewport;
  if (!chip || !vv) return null;
  function sync() {
    const covered =
      (Number(win.innerHeight) || 0) - (Number(vv.height) || 0) - (Number(vv.offsetTop) || 0);
    if (covered > 96) {
      // Pin just above the keyboard line — but never higher than the lower
      // half of the layout viewport: a native select picker also shrinks the
      // visual viewport, and Back must not fly up into panel headers.
      chip.dataset.keyboard = "1";
      const maxUp = Math.round((Number(win.innerHeight) || 0) * 0.45);
      chip.style.bottom = `${Math.min(Math.round(covered + 8), Math.max(96, maxUp))}px`;
    } else {
      delete chip.dataset.keyboard;
      chip.style.bottom = "";
    }
  }
  vv.addEventListener?.("resize", sync);
  sync();
  const detach = () => {
    vv.removeEventListener?.("resize", sync);
    try {
      delete chip.detachKeyboardLine;
    } catch {
      /* idempotent */
    }
  };
  chip.detachKeyboardLine = detach;
  return detach;
}