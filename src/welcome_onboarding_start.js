/** Quiet Start / Resume on Welcome — never a second primary. */

import { tr } from "./i18n.js";

export const WELCOME_ONBOARDING_START_LABEL = "Start / Resume onboarding →";

export const WELCOME_ONE_COACH_TITLE =
  "One coach: your role's journey. The generic guided run is folded in — Help keeps the map.";

export function appendWelcomeOnboardingStart(el, opts = {}) {
  if (!el) return el;
  const start =
    typeof opts.start === "function"
      ? opts.start
      : () =>
          import("./role_specific_onboarding.js").then((m) =>
            m.startRoleSpecificOnboarding?.(),
          );
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = tr(WELCOME_ONBOARDING_START_LABEL);
  b.title = tr(WELCOME_ONE_COACH_TITLE);
  b.dataset.role = "welcome-onboarding-start";
  b.setAttribute(
    "style",
    "display:inline;background:none;border:none;color:#8ab4f8;cursor:pointer;" +
      "font:inherit;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;padding:4px 0 0;" +
      "text-decoration:underline;text-underline-offset:2px",
  );
  b.addEventListener("click", () => {
    try {
      void start();
    } catch {
      /* journey start is best-effort */
    }
  });
  el.appendChild(document.createElement("br"));
  el.appendChild(b);
  return el;
}

/**
 * Fold the generic guided run away when the role coach is the door. Hides the
 * link and the separator before it; marks the card with the door it shows.
 * Idempotent; no-op when there is no guided-run link (guest mode).
 * @param {HTMLElement|null|undefined} card
 */
export function foldGuidedRunIntoRoleCoach(card) {
  if (!card) return false;
  card.dataset.coachDoor = "role";
  const link = card.querySelector('[data-role="welcome-guided-run"]');
  if (!link) return false;
  link.hidden = true;
  const prev = link.previousElementSibling;
  if (prev && prev.getAttribute("aria-hidden") === "true") prev.hidden = true;
  return true;
}
