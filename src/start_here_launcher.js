/**
 * Optional stage picker (Help / force). Cold land does not auto-open this
 * modal — yellow What's next + Versions (or last bid) is the door.
 *
 * Design: PURE door model (`startHereDoors`) + one defensive DOM surface
 * (`surfaceStartHere`). Self-contained DOM, one-shot per session when shown,
 * fully fail-open — it can never block boot.
 */
import { STAGE_DEFS, stageColor } from "./spine_stage_nav.js";
import { setActiveStage } from "./state/stores.js";
import { tr } from "./i18n.js";
import { stageTabLabel } from "./stage_depth_labels.js";

const SESSION_KEY = "luxon_start_here_shown";
const OVERLAY_ID = "luxon-start-here";

/**
 * The four doors, in loop order — pure view model so it unit-tests without a
 * DOM. Each door carries its step number, label, hint, and the loop colour.
 * @returns {Array<{id:string,step:number,label:string,hint:string,accent:string,tint:string}>}
 */
export function startHereDoors() {
  return STAGE_DEFS.map((s, i) => {
    const c = stageColor(s.id);
    return {
      id: s.id,
      step: i + 1,
      label: stageTabLabel(s.id, { bidOpened: false }),
      hint: s.hint,
      accent: c.accent,
      tint: c.tint,
    };
  });
}

/**
 * True when this is a cold landing — no specific bid/scene was requested via
 * the URL, so the user genuinely needs to choose where to start. Mirrors the
 * orientation nudge's guard so the two never disagree.
 * @param {string} search  location.search
 */
export function isColdLanding(search) {
  try {
    const q = new URLSearchParams(search || "");
    return !(
      q.has("manifest") ||
      q.has("xkt") ||
      q.has("bid") ||
      q.has("demo") ||
      q.has("demo_manifest")
    );
  } catch {
    return true;
  }
}

function _doorButton(doc, door, onPick) {
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.dataset.stage = door.id;
  btn.setAttribute("aria-label", `${door.label} — ${door.hint}`);
  btn.style.cssText = [
    "appearance:none",
    "text-align:left",
    "cursor:pointer",
    "display:flex",
    "flex-direction:column",
    "gap:6px",
    "flex:1 1 160px",
    "min-width:150px",
    "padding:14px",
    "border-radius:10px",
    `border:1px solid ${door.accent}`,
    `background:${door.tint}`,
    "color:var(--lux-text,#e8eaed)",
    "font:inherit",
  ].join(";");

  const top = doc.createElement("div");
  top.style.cssText = "display:flex;align-items:center;gap:8px";
  const step = doc.createElement("span");
  step.textContent = String(door.step);
  step.setAttribute("aria-hidden", "true");
  step.style.cssText = [
    "display:inline-flex",
    "align-items:center",
    "justify-content:center",
    "width:20px",
    "height:20px",
    "border-radius:50%",
    "font-size:var(--lux-fs-xs, 0.8rem)",
    "font-weight:700",
    `background:${door.accent}`,
    "color:#0b1626",
  ].join(";");
  const label = doc.createElement("strong");
  label.textContent = tr(door.label);
  label.style.cssText = `font-size:var(--lux-fs-sm, 0.875rem);color:${door.accent}`;
  top.appendChild(step);
  top.appendChild(label);

  const hint = doc.createElement("span");
  hint.textContent = tr(door.hint);
  hint.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);line-height:1.4;color:var(--lux-text-2,#b9c1cc)";

  btn.appendChild(top);
  btn.appendChild(hint);
  btn.addEventListener("click", () => onPick(door.id));
  return btn;
}

/**
 * Surface the launcher on a cold landing. Returns true if it was shown.
 *
 * @param {{
 *   roleMessage?: string,
 *   setStage?: (id:string)=>unknown,
 *   target?: any,
 *   doc?: any,
 *   force?: boolean,
 * }} [opts]
 * @returns {boolean}
 */
export function surfaceStartHere({ roleMessage, setStage, target, doc, force = false } = {}) {
  try {
    const host = target || (typeof window !== "undefined" ? window : null);
    const d = doc || (typeof document !== "undefined" ? document : null);
    if (!host || !d || !d.body) return false;

    // Never auto-open. Yellow GPS / last bid / Versions is the door.
    // Help still passes force: true.
    if (!force) return false;
    if (d.getElementById(OVERLAY_ID)) return false;
    try {
      if (host.sessionStorage) host.sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* best-effort one-shot */
    }

    const apply = typeof setStage === "function" ? setStage : setActiveStage;

    const overlay = d.createElement("div");
    overlay.id = OVERLAY_ID;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Start here");
    overlay.style.cssText = [
      "position:fixed",
      "inset:0",
      "z-index:1000",
      "display:flex",
      "align-items:center",
      "justify-content:center",
      "padding:18px",
      "background:rgba(6,10,18,0.62)",
    ].join(";");

    const card = d.createElement("div");
    card.style.cssText = [
      "width:min(720px,calc(100vw - 36px))",
      "background:var(--lux-surface-raised,#1f232b)",
      "border:1px solid var(--lux-border,#3a3f48)",
      "border-radius:12px",
      "box-shadow:0 18px 48px rgba(0,0,0,0.5)",
      "padding:18px",
      "font:13px/1.5 system-ui,sans-serif",
      "color:var(--lux-text,#e8eaed)",
    ].join(";");

    const dismiss = () => {
      try {
        overlay.remove();
      } catch {
        /* ignore */
      }
    };

    const head = d.createElement("div");
    head.style.cssText = "display:flex;align-items:flex-start;gap:10px;margin-bottom:4px";
    const title = d.createElement("h2");
    title.textContent = tr("Start here");
    title.style.cssText = "margin:0;font-size:var(--lux-fs-md, 1rem);font-weight:700;flex:1 1 auto";
    const close = d.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Dismiss");
    close.textContent = "×";
    close.style.cssText =
      "appearance:none;border:none;background:transparent;color:var(--lux-text-muted,#9aa0a6);" +
      "font-size:20px;line-height:1;cursor:pointer;padding:0 2px";
    close.addEventListener("click", dismiss);
    head.appendChild(title);
    head.appendChild(close);

    const sub = d.createElement("p");
    sub.style.cssText = "margin:0 0 12px 0;color:var(--lux-text-2,#b9c1cc);font-size:var(--lux-fs-xs, 0.8rem)";
    sub.textContent =
      (roleMessage && String(roleMessage).trim()) ||
      tr("Pick your loop beat — move among the four anytime.");

    const grid = d.createElement("div");
    grid.style.cssText = "display:flex;flex-wrap:wrap;gap:10px";
    const onPick = (id) => {
      try {
        apply(id);
      } catch {
        /* routing is best-effort */
      }
      dismiss();
    };
    for (const door of startHereDoors()) {
      grid.appendChild(_doorButton(d, door, onPick));
    }

    card.appendChild(head);
    card.appendChild(sub);
    card.appendChild(grid);
    overlay.appendChild(card);

    // Dismiss on backdrop click + Esc, so it never traps the user.
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) dismiss();
    });
    const onKey = (e) => {
      if (e.key === "Escape") {
        dismiss();
        try {
          host.removeEventListener("keydown", onKey);
        } catch {
          /* ignore */
        }
      }
    };
    try {
      host.addEventListener("keydown", onKey);
    } catch {
      /* keyboard dismiss is a nicety */
    }

    d.body.appendChild(overlay);
    return true;
  } catch {
    return false;
  }
}

export default { startHereDoors, isColdLanding, surfaceStartHere };
