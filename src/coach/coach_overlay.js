/**
 * Coach overlay — the interactive coachmark renderer for the first-run journey.
 *
 * This is the *host-side* DOM half of the coaching primitives the pure tour
 * runner delegates to (`tour.js` → `spotlight` / `awaitAction`). It is:
 *
 *  - **Hand-rolled + dependency-free** so it adds nothing to the entry chunk
 *    beyond what it is lazily imported with (guard G2). No Shoelace, no deps.
 *  - **Append-to-body**, like the existing toasts — it renders *no* shell
 *    region, drawer panel, pill, or strip, so it never touches the UI surface
 *    budget (`UI_SURFACE_INVENTORY.md` §1/§2). Coachmarks are overlays.
 *  - **Non-blocking.** The dim is a pure box-shadow on a `pointer-events:none`
 *    ring, so the real control under the spotlight (and the rest of the page)
 *    stays fully clickable. Only the narration bubble captures pointer events.
 *  - **Token-styled.** Every colour routes through the `--lux-*` design tokens
 *    (with hex fallbacks) so the coach matches the rest of the colour language.
 *
 * Lifecycle: `createCoachOverlay()` returns a controller. Each `spotlight()` /
 * `awaitAction()` call returns a promise that settles when the step advances:
 *
 *    "next"     — the user clicked Next on the bubble
 *    "event"    — the awaited event-bus topic fired (the user did the thing)
 *    "skip"     — the user clicked Skip (step left un-done)
 *    "timeout"  — the await timed out (auto-advance so nobody is trapped)
 *    "aborted"  — the user clicked Exit / the overlay was disposed
 *
 * Once aborted, every later call resolves "aborted" immediately, so a tour
 * driven through `runTour` unwinds quickly without special early-exit support.
 */

import * as defaultBus from "../event_bus.js";
import { tr, translateAnnouncement } from "../i18n.js";

export const COACH_STYLE_ID = "luxon-coach-overlay-styles";

// Above the spine shell (z≈7) and most app chrome, in the toast band.
const Z_BASE = 2147483000;

const COACH_CSS = `.luxon-coach-ring{position:fixed;box-sizing:border-box;border-radius:10px;border:2px solid var(--lux-focus,#4a90e2);box-shadow:0 0 0 3px rgba(74,144,226,.45),0 0 0 9999px rgba(8,10,14,.55);pointer-events:none;z-index:${Z_BASE};transition:top 160ms ease,left 160ms ease,width 160ms ease,height 160ms ease}.luxon-coach-bubble{position:fixed;box-sizing:border-box;width:min(320px,calc(100vw - 24px));background:var(--lux-surface-raised,#1f232b);color:var(--lux-text,#e8eaed);border:1px solid var(--lux-border,#3a3f48);border-radius:10px;padding:13px 15px 12px;box-shadow:0 10px 30px rgba(0,0,0,.55);pointer-events:auto;z-index:${Z_BASE + 1};font:13px/1.5 sans-serif}.luxon-coach-bubble__caret{position:absolute;width:0;height:0;margin-left:-8px;border:8px solid transparent;pointer-events:none;display:none}.luxon-coach-bubble--below .luxon-coach-bubble__caret{display:block;top:-16px;border-bottom-color:var(--lux-surface-raised,#1f232b)}.luxon-coach-bubble--below .luxon-coach-bubble__caret::after{content:"";position:absolute;left:-8px;top:1px;border:8px solid transparent;border-bottom-color:var(--lux-border,#3a3f48);z-index:-1}.luxon-coach-bubble--above .luxon-coach-bubble__caret{display:block;bottom:-16px;border-top-color:var(--lux-surface-raised,#1f232b)}.luxon-coach-bubble--above .luxon-coach-bubble__caret::after{content:"";position:absolute;left:-8px;bottom:1px;border:8px solid transparent;border-top-color:var(--lux-border,#3a3f48);z-index:-1}.luxon-coach-bubble__head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:6px}.luxon-coach-bubble__title{font-weight:650;font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text,#e8eaed)}.luxon-coach-bubble__count{font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;letter-spacing:.02em;color:var(--lux-text-muted,#9aa0a6);white-space:nowrap}.luxon-coach-bubble__body{margin:0 0 11px;color:var(--lux-text-2,#b9c1cc)}.luxon-coach-bubble__row{display:flex;align-items:center;gap:8px}.luxon-coach-bubble__spacer{flex:1 1 auto}.luxon-coach-btn{appearance:none;border:1px solid transparent;border-radius:7px;padding:6px 13px;font:inherit;font-weight:600;cursor:pointer;transition:background 120ms ease,border-color 120ms ease,color 120ms ease}.luxon-coach-btn:focus-visible{outline:2px solid var(--lux-focus,#4a90e2);outline-offset:2px}.luxon-coach-btn--next{background:var(--lux-move-strong,#2c5fb8);color:var(--lux-move-on,#fff)}.luxon-coach-btn--next:hover{background:var(--lux-move-strong-hover,#3771d6)}.luxon-coach-btn--ghost{background:transparent;color:var(--lux-text-muted,#9aa0a6)}.luxon-coach-btn--ghost:hover{color:var(--lux-text,#e8eaed);border-color:var(--lux-border,#3a3f48)}@media (prefers-reduced-motion:reduce){.luxon-coach-ring{transition:none}}`;

/**
 * Decide whether the bubble sits below or above the target, and clamp it inside
 * the viewport. Pure so it is unit-testable without layout.
 *
 * @returns {{top:number,left:number,placement:"below"|"above"}}
 */
export function placeBubble(rect, vw, vh, bubble = {}) {
  const bw = bubble.width || 320;
  const bh = bubble.height || 132;
  const gap = 12;
  const margin = 12;
  const below = rect.bottom + gap;
  const fitsBelow = below + bh <= vh - margin;
  // Above placement: keep the whole bubble on-screen — never below the bottom
  // margin (which would overlap the target) nor above the top margin.
  const aboveTop = Math.min(
    Math.max(margin, rect.top - gap - bh),
    Math.max(margin, vh - margin - bh),
  );
  const top = fitsBelow ? below : aboveTop;
  // Left-align with the target, then clamp into the viewport.
  let left = rect.left;
  if (left + bw > vw - margin) left = vw - margin - bw;
  if (left < margin) left = margin;
  return { top, left, placement: fitsBelow ? "below" : "above" };
}

/** Clamp caret anchor to stay inside the bubble horizontal padding. */
export function caretOffset(rect, bubbleLeft, bubbleWidth, pad = 16) {
  const cx = rect.left + rect.width / 2;
  const w = bubbleWidth || 320;
  return Math.max(pad, Math.min(w - pad, cx - bubbleLeft));
}

export function createCoachOverlay(opts = {}) {
  const bus = opts.bus || defaultBus;
  const doc = opts.doc || (typeof document !== "undefined" ? document : null);
  const win =
    opts.win || (typeof window !== "undefined" ? window : null) || null;

  let root = null;
  let ring = null;
  let bubble = null;
  let caretEl = null;
  let titleEl = null;
  let countEl = null;
  let bodyEl = null;
  let nextBtn = null;
  let skipBtn = null;
  let exitBtn = null;

  let pending = null; // { settle: (value) => void }
  let aborted = false;
  let shown = 0;
  let total = 0;
  let targetEl = null;
  let repositionBound = null;

  function ensureStyle() {
    if (!doc || doc.getElementById(COACH_STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = COACH_STYLE_ID;
    style.textContent = COACH_CSS;
    (doc.head || doc.documentElement).appendChild(style);
  }

  function ensureDom() {
    if (!doc || root) return;
    ensureStyle();
    root = doc.createElement("div");
    root.className = "luxon-coach-root";
    root.setAttribute("data-luxon-coach", "1");

    ring = doc.createElement("div");
    ring.className = "luxon-coach-ring";
    ring.style.display = "none";

    bubble = doc.createElement("div");
    bubble.className = "luxon-coach-bubble";
    bubble.setAttribute("role", "dialog");
    bubble.setAttribute("aria-live", "polite");
    bubble.setAttribute("aria-label", tr("Guided run"));

    caretEl = doc.createElement("span");
    caretEl.className = "luxon-coach-bubble__caret";
    caretEl.setAttribute("aria-hidden", "true");
    bubble.appendChild(caretEl);

    const arriveEl = doc.createElement("p");
    arriveEl.dataset.role = "coach-arrive";
    arriveEl.style.margin = "0 0 6px";
    arriveEl.textContent = tr("Arrive — this screen is the guided run, not a bid");
    bubble.appendChild(arriveEl);

    const head = doc.createElement("div");
    head.className = "luxon-coach-bubble__head";
    titleEl = doc.createElement("span");
    titleEl.className = "luxon-coach-bubble__title";
    countEl = doc.createElement("span");
    countEl.className = "luxon-coach-bubble__count";
    head.appendChild(titleEl);
    head.appendChild(countEl);

    bodyEl = doc.createElement("p");
    bodyEl.className = "luxon-coach-bubble__body";
    const resultEl = doc.createElement("p");
    resultEl.dataset.role = "coach-q4";
    resultEl.hidden = true;

    const row = doc.createElement("div");
    row.className = "luxon-coach-bubble__row";
    exitBtn = doc.createElement("button");
    exitBtn.type = "button";
    exitBtn.className = "luxon-coach-btn luxon-coach-btn--ghost";
    exitBtn.setAttribute("data-coach-exit", "1");
    exitBtn.textContent = tr("Exit");
    const spacer = doc.createElement("span");
    spacer.className = "luxon-coach-bubble__spacer";
    skipBtn = doc.createElement("button");
    skipBtn.type = "button";
    skipBtn.className = "luxon-coach-btn luxon-coach-btn--ghost";
    skipBtn.textContent = tr("Skip");
    nextBtn = doc.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "luxon-coach-btn luxon-coach-btn--next";
    nextBtn.textContent = tr("Next");
    row.appendChild(exitBtn);
    row.appendChild(spacer);
    row.appendChild(skipBtn);
    row.appendChild(nextBtn);

    bubble.appendChild(head);
    bubble.appendChild(bodyEl);
    bubble.appendChild(resultEl);
    bubble.appendChild(row);

    nextBtn.addEventListener("click", () => {
      paintCoachLiteracy();
      settle("next");
    });
    skipBtn.addEventListener("click", () => settle("skip"));
    exitBtn.addEventListener("click", () => {
      aborted = true;
      settle("aborted");
      hide();
    });

    root.appendChild(ring);
    root.appendChild(bubble);
    (doc.body || doc.documentElement).appendChild(root);

    repositionBound = () => position(targetEl);
    if (win && win.addEventListener) {
      win.addEventListener("scroll", repositionBound, true);
      win.addEventListener("resize", repositionBound);
    }
  }

  function viewport() {
    const vw =
      (win && (win.innerWidth || win.document?.documentElement?.clientWidth)) ||
      1280;
    const vh =
      (win && (win.innerHeight || win.document?.documentElement?.clientHeight)) ||
      800;
    return { vw, vh };
  }

  function setCaret(rect, place, bubbleWidth) {
    if (!bubble || !caretEl) return;
    bubble.classList.remove("luxon-coach-bubble--below", "luxon-coach-bubble--above");
    if (!rect || !place) return;
    bubble.classList.add(
      place.placement === "below" ? "luxon-coach-bubble--below" : "luxon-coach-bubble--above",
    );
    caretEl.style.left = `${caretOffset(rect, place.left, bubbleWidth)}px`;
  }

  function position(el) {
    if (!ring || !bubble) return;
    const { vw, vh } = viewport();
    let rect = null;
    if (el && typeof el.getBoundingClientRect === "function") {
      rect = el.getBoundingClientRect();
    }
    const hasRect = rect && (rect.width || rect.height);
    if (hasRect) {
      const pad = 6;
      ring.style.display = "block";
      ring.style.top = `${rect.top - pad}px`;
      ring.style.left = `${rect.left - pad}px`;
      ring.style.width = `${rect.width + pad * 2}px`;
      ring.style.height = `${rect.height + pad * 2}px`;
      const bb = bubble.getBoundingClientRect
        ? bubble.getBoundingClientRect()
        : { width: 320, height: 132 };
      const place = placeBubble(rect, vw, vh, {
        width: bb.width || 320,
        height: bb.height || 132,
      });
      bubble.style.top = `${place.top}px`;
      bubble.style.left = `${place.left}px`;
      setCaret(rect, place, bb.width || 320);
    } else {
      // No resolvable target → centre the bubble, no ring. The step still
      // narrates (defensive: a renamed/removed control never traps the user).
      // Measure the real bubble box (width is min(320, 100vw-24)) and clamp so
      // narrow viewports stay centred and fully on-screen.
      ring.style.display = "none";
      setCaret(null, null);
      const bb = bubble.getBoundingClientRect
        ? bubble.getBoundingClientRect()
        : { width: 320, height: 132 };
      const bw = bb.width || 320;
      const bh = bb.height || 132;
      const margin = 12;
      let left = Math.round(vw / 2 - bw / 2);
      let top = Math.round(vh / 2 - bh / 2);
      if (left + bw > vw - margin) left = vw - margin - bw;
      if (left < margin) left = margin;
      if (top + bh > vh - margin) top = vh - margin - bh;
      if (top < margin) top = margin;
      bubble.style.top = `${top}px`;
      bubble.style.left = `${left}px`;
    }
  }

  function resolveTarget(target) {
    if (target && target.nodeType === 1) return target;
    if (typeof target !== "string" || !target || !doc) return null;
    let els;
    try {
      els = doc.querySelectorAll(target);
    } catch {
      return null;
    }
    if (!els || !els.length) return null;
    // A target is a selector *list* spanning shell modes (e.g. the spine
    // command-bar button OR the classic drawer toggle). Prefer the match that
    // is actually laid out, on-screen, AND not the whole viewport — anchoring
    // to an off-screen or full-screen container is what produces a giant ring
    // around an empty box (the failure mode behind the empty-box report). If
    // nothing is ideal, degrade gracefully rather than trap the user.
    const { vw, vh } = viewport();
    const rectOf = (el) => (el.getBoundingClientRect ? el.getBoundingClientRect() : null);
    const hasBox = (r) => !!r && (r.width || r.height);
    const onScreen = (r) =>
      hasBox(r) && r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
    // "Oversized" means it covers nearly the whole viewport in BOTH dimensions,
    // so a tall-narrow flyout or a wide-short toolbar still counts as a good,
    // tight anchor — only a full-screen container is rejected.
    const oversized = (r) => hasBox(r) && r.width >= vw * 0.9 && r.height >= vh * 0.9;

    let firstOnScreen = null;
    let firstBoxed = null;
    for (const el of els) {
      const r = rectOf(el);
      if (!hasBox(r)) continue;
      if (firstBoxed == null) firstBoxed = el;
      if (!onScreen(r)) continue;
      if (firstOnScreen == null) firstOnScreen = el;
      if (!oversized(r)) return el; // ideal: laid out, on-screen, tightly sized
    }
    // Degrade: an on-screen (even if oversized) anchor beats an off-screen one;
    // a boxed off-screen anchor beats nothing; finally fall back to the first
    // match (preserves the prior no-layout/jsdom behaviour where rects are 0).
    return firstOnScreen || firstBoxed || els[0];
  }

  function present(target, o = {}) {
    ensureDom();
    if (!root) return;
    shown += 1;
    if (Number(o.total) > 0) total = Number(o.total);
    targetEl = resolveTarget(target);
    if (titleEl) titleEl.textContent = tr(String(o.label || "Guided run"));
    if (countEl) {
      countEl.textContent = translateAnnouncement(
        total ? `Step ${shown} of ${total}` : `Step ${shown}`,
      );
    }
    if (bodyEl) bodyEl.textContent = translateAnnouncement(String(o.text || ""));
    if (nextBtn) {
      nextBtn.textContent = tr("Next");
    }
    paintCoachLiteracy();
    root.style.display = "block";
    position(targetEl);
  }

  function paintCoachLiteracy() {
    if (!bubble || !nextBtn) return;
    for (const n of bubble.querySelectorAll("[data-luxon-highlight]")) {
      n.removeAttribute("data-luxon-highlight");
    }
    nextBtn.setAttribute("data-luxon-highlight", "1");
    const resultEl = bubble.querySelector("[data-role='coach-q4']");
    if (resultEl) {
      resultEl.hidden = false;
      resultEl.textContent = tr("You are being sent to the guided run.");
    }
  }

  function hide() {
    if (root) root.style.display = "none";
    if (ring) ring.style.display = "none";
  }

  function settle(value) {
    const p = pending;
    pending = null;
    if (p) p.settle(value);
  }

  function matches(payload, where) {
    if (!where || typeof where !== "object") return true;
    try {
      return payload != null && payload[where.key] === where.equals;
    } catch {
      return false;
    }
  }

  function awaitResolution({ topic, topics, timeoutMs, where, advanceOnTargetClick } = {}) {
    if (aborted) return Promise.resolve("aborted");
    // A fresh wait supersedes any prior one (defensive; shouldn't overlap).
    if (pending) settle("aborted");
    // Snapshot the element now so a later reposition can't swap it out.
    const clickEl = advanceOnTargetClick ? targetEl : null;
    return new Promise((resolve) => {
      let done = false;
      let busUnsubs = [];
      let timer = null;
      let onClick = null;
      const cleanup = () => {
        for (const u of busUnsubs) {
          try {
            u();
          } catch {
            /* ignore */
          }
        }
        busUnsubs = [];
        if (timer != null && win && win.clearTimeout) {
          win.clearTimeout(timer);
          timer = null;
        }
        if (onClick && clickEl && clickEl.removeEventListener) {
          clickEl.removeEventListener("click", onClick, true);
          onClick = null;
        }
      };
      const finish = (value) => {
        if (done) return;
        done = true;
        cleanup();
        resolve(value);
      };
      pending = { settle: finish };

      // A step may advance on any of several topics (e.g. send-back completes
      // on push OR download). Subscribe to each; the first match wins.
      const topicList = [];
      if (Array.isArray(topics)) {
        for (const tt of topics) {
          const s = String(tt || "").trim();
          if (s) topicList.push(s);
        }
      }
      const single = String(topic || "").trim();
      if (single && !topicList.includes(single)) topicList.push(single);
      if (topicList.length && bus && typeof bus.subscribe === "function") {
        for (const t of topicList) {
          busUnsubs.push(
            bus.subscribe(t, (payload) => {
              if (matches(payload, where)) finish("event");
            }),
          );
        }
      }
      // Some steps complete the moment the user clicks the very control we
      // pointed at (e.g. "open Docs"). Listen in capture so we still see it
      // even though the ring sits on top with pointer-events:none.
      if (clickEl && typeof clickEl.addEventListener === "function") {
        onClick = () => finish("event");
        clickEl.addEventListener("click", onClick, true);
      }
      const ms = Number(timeoutMs) || 0;
      if (ms > 0 && win && win.setTimeout) {
        timer = win.setTimeout(() => finish("timeout"), ms);
      }
    });
  }

  return {
    /**
     * Highlight a real control and narrate it, then wait for the step to
     * advance. `opts` may carry: text, label, total, awaitTopic, timeoutMs,
     * awaitWhere ({key, equals} filter on the bus payload).
     */
    spotlight(target, o = {}) {
      if (aborted || !doc) return Promise.resolve("aborted");
      present(target, o);
      return awaitResolution({
        topic: o.awaitTopic || "",
        topics: o.awaitTopics || null,
        timeoutMs: o.timeoutMs || 0,
        where: o.awaitWhere || null,
        advanceOnTargetClick: !!o.advanceOnTargetClick,
      });
    },

    /**
     * Wait until an event-bus `topic` fires (the user did the thing), or the
     * user clicks Next / Skip / Exit, or the await times out. Reuses whatever
     * bubble a preceding `spotlight` left on screen; if there is none, it shows
     * a centred narration bubble so the controls still exist.
     */
    awaitAction(topic, o = {}) {
      if (aborted || !doc) return Promise.resolve("aborted");
      if (!root || root.style.display === "none") present(null, o);
      else if (o.text && bodyEl) bodyEl.textContent = translateAnnouncement(String(o.text));
      return awaitResolution({
        topic,
        topics: o.awaitTopics || o.topics || null,
        timeoutMs: o.timeoutMs || 0,
        where: o.where || o.awaitWhere || null,
      });
    },

    /** Programmatically end the run (e.g. the user navigates away). */
    exit() {
      aborted = true;
      settle("aborted");
      hide();
    },

    isAborted() {
      return aborted;
    },

    /** Tear everything down: listeners, DOM, pending wait. */
    dispose() {
      settle("aborted");
      if (win && win.removeEventListener && repositionBound) {
        win.removeEventListener("scroll", repositionBound, true);
        win.removeEventListener("resize", repositionBound);
      }
      repositionBound = null;
      if (root && root.parentNode) root.parentNode.removeChild(root);
      root = ring = bubble = caretEl = null;
      titleEl = countEl = bodyEl = null;
      nextBtn = skipBtn = exitBtn = null;
      targetEl = null;
    },
  };
}

export default { createCoachOverlay, placeBubble, caretOffset, COACH_STYLE_ID };
