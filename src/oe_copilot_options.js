/**
 * OE Co-Pilot decision option boxes — higher cadence, not a second One Move.
 *
 * Pattern (not verbatim): a few boxed pathways the operator can pick.
 * GPS · Decide (Accept/Reject/Defer) · Approve (Withdraw, navigate only).
 * Never auto-click Approve. Feed never offers Withdraw as a live choice.
 */

import { pathwayButton } from "./pathway_button.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import { tr } from "./i18n.js";
import { stageColor } from "./spine_stage_colors.js";
import { oeStagingHue } from "./oe_copilot_staging.js";
import { readyForApproveSignal } from "./ready_for_approve_signal.js";
import {
  climbFocusBidKey,
  readClimbFocus,
} from "./platform_climb_clarity.js";
import {
  bidHasOpenable as _bidHasOpenable,
  processWaiting as _processWaiting,
  dfmaGate as _dfmaGate,
} from "./state/stores.js";

function _read(store) {
  return store && typeof store.get === "function" ? store.get() : null;
}

/** Cadence boxes stay 2–3. Never a fourth choice on the card or HUD. */
export const OE_DECISION_BOX_CAP = 3;

/**
 * @param {object} [opts]
 * @returns {{ ready: boolean, needDraft: boolean, panelId: string, evidence: string }}
 */
export function oeApproveEvidence(opts = {}) {
  const hasOpenable =
    opts.hasOpenable !== undefined
      ? Boolean(opts.hasOpenable)
      : Boolean(_read(opts.hasOpenableStore || _bidHasOpenable));
  const processWaiting =
    opts.processWaiting !== undefined
      ? Boolean(opts.processWaiting)
      : Boolean(_read(opts.processWaitingStore || _processWaiting));
  const signal = readyForApproveSignal({
    hasOpenable,
    processWaiting,
    deliverablesAwaiting:
      opts.deliverablesAwaiting !== undefined
        ? opts.deliverablesAwaiting
        : 0,
    gate: opts.gate !== undefined ? opts.gate : _read(opts.gateStore || _dfmaGate),
  });
  const injected =
    opts.deliverablesAwaiting !== undefined || opts.hasOpenable !== undefined;
  if (injected) return signal;

  const focus =
    opts.climbFocus !== undefined ? opts.climbFocus : readClimbFocus();
  const liveKey = climbFocusBidKey(opts.bidContext);
  const focusKey = String(focus?.bidKey || "").trim();
  const sameBid = !liveKey || !focusKey || focusKey === liveKey;
  const root = sameBid ? String(focus?.rootCauseId || "") : "";
  const corridorOk = hasOpenable && !processWaiting;
  if (root === "approve:ready") {
    if (!corridorOk) {
      return {
        ready: false,
        needDraft: false,
        panelId: "withdraw",
        evidence: "approve:ready-blocked",
      };
    }
    return {
      ready: true,
      needDraft: false,
      panelId: "withdraw",
      evidence: "approve:ready",
    };
  }
  if (root === "approve:create_draft") {
    if (!corridorOk) {
      return {
        ready: false,
        needDraft: false,
        panelId: "withdraw",
        evidence: "approve:create_draft-blocked",
      };
    }
    return {
      ready: false,
      needDraft: true,
      panelId: "withdraw",
      evidence: "approve:create_draft",
    };
  }
  return signal;
}

/**
 * @param {{
 *   direction?: string,
 *   pathwayId?: string,
 *   buttonLabel?: string,
 *   intent?: string,
 * }} move
 * @param {{
 *   opened?: boolean,
 *   approveReady?: boolean,
 *   needDraft?: boolean,
 * }} [evidence]
 * @returns {ReadonlyArray<{
 *   id: string,
 *   kind: "gps"|"ingest"|"gate"|"approve"|"draft"|"wait",
 *   kicker: string,
 *   hint: string,
 *   panelId: string|null,
 *   primary: boolean,
 *   next: boolean,
 *   muted: boolean,
 * }>}
 */
export function buildOeDecisionOptions(move, evidence = {}) {
  const stage = String(move?.direction || "feed");
  const intent = String(move?.intent || "");
  const gpsId = String(move?.pathwayId || "versions");
  const stayHere = Boolean(move?.stay) && stage === "formations";
  const opened = Boolean(evidence.opened);
  const ready = Boolean(evidence.approveReady);
  const needDraft = Boolean(evidence.needDraft);
  const atClearance = stage === "detail" || stage === "quiet";
  const wantApprove = intent === "approve_path" && ready && atClearance;
  const refuseSkip = intent === "refuse_skip";

  const quietEnd = stage === "quiet";
  const gps = quietEnd
    ? {
        id: "gps",
        kind: "gps",
        kicker: "That's the end",
        hint: "Operations produce (as-built). Optimization is not the next phase.",
        panelId: null,
        primary: false,
        next: false,
        muted: true,
      }
    : {
        id: "gps",
        kind: "gps",
        kicker: stayHere ? "Stay here" : "Do this",
        hint: String(move?.buttonLabel || doThisPathwayLabel(gpsId)),
        panelId: gpsId,
        primary: !wantApprove,
        next: !wantApprove,
        muted: false,
      };

  /** @type {object[]} */
  const extras = [];
  if (stage === "feed" && !opened) {
    extras.push({
      id: "ingest",
      kind: "ingest",
      kicker: "Bring in files",
      hint: "SharePoint or Live Bid Package. Chat cannot ingest.",
      panelId: "bid_upload",
      primary: false,
      next: false,
      muted: false,
    });
  } else if (stage !== "feed") {
    // Decide is Accept-after-types. Explicitly no types yet ⇒ mute the box so
    // the co-pilot cannot hop operators to Vendor Links before compression.
    const decideWaits = evidence.typesReady === false;
    extras.push(
      decideWaits
        ? {
            id: "gate",
            kind: "gate",
            kicker: "Decide waits",
            hint: "Vendor Links come after types exist. Mint / Promote first.",
            panelId: null,
            primary: false,
            next: false,
            muted: true,
          }
        : {
            id: "gate",
            kind: "gate",
            kicker: "Decide",
            hint: "Accept on Vendor Links — not Approve. Human gate.",
            panelId: "vendor_links",
            primary: false,
            next: false,
            muted: false,
          },
    );
  }

  const approveLive = ready && !refuseSkip && atClearance;
  const draftLive = needDraft && !ready && !refuseSkip && atClearance;
  if (approveLive) {
    extras.push({
      id: "approve",
      kind: "approve",
      kicker: "Ready for Approve",
      hint: "Withdraw — you still click Approve. Silence ≠ consent.",
      panelId: "withdraw",
      primary: wantApprove,
      next: true,
      muted: false,
    });
  } else if (draftLive) {
    extras.push({
      id: "draft",
      kind: "draft",
      kicker: "Create draft first",
      hint: "Withdraw — Create a fabrication pack, then Approve.",
      panelId: "withdraw",
      primary: false,
      next: true,
      muted: false,
    });
  } else {
    extras.push({
      id: "approve_wait",
      kind: "wait",
      kicker: "Approve waits",
      hint:
        stage === "feed"
          ? "Not a Feed click. Mint types first."
          : "Not ready. Approve stays human in Withdraw — later.",
      panelId: null,
      primary: false,
      next: false,
      muted: true,
    });
  }

  return Object.freeze(
    [gps, ...extras].slice(0, OE_DECISION_BOX_CAP).map((row) => Object.freeze(row)),
  );
}

function _boxHue(kind, stage) {
  if (kind === "gate") return stageColor("decide");
  if (kind === "approve" || kind === "draft") return stageColor("issue");
  if (kind === "wait") {
    return { accent: "#5c6570", tint: "rgba(92,101,112,0.14)" };
  }
  return oeStagingHue(stage);
}

/**
 * @param {HTMLElement} host
 * @param {ReturnType<typeof buildOeDecisionOptions>} options
 * @param {{ document?: Document, stage?: string }} [opts]
 */
export function paintOeDecisionOptions(host, options, opts = {}) {
  if (!host || !Array.isArray(options) || !options.length) return;
  const doc = opts.document || host.ownerDocument || document;
  const row = doc.createElement("div");
  row.dataset.oeOptions = "1";
  row.style.cssText =
    "display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-top:10px";
  for (const opt of options) {
    const hue = _boxHue(opt.kind, opts.stage);
    const box = doc.createElement("div");
    box.dataset.oeOption = opt.id;
    box.dataset.oeOptionKind = opt.kind;
    if (opt.muted) box.dataset.oeOptionMuted = "1";
    box.style.cssText = [
      "padding:8px 9px",
      "border-radius:8px",
      `border:1px solid ${hue.accent}`,
      `background:${hue.tint}`,
      opt.muted ? "opacity:0.72" : "",
    ].join(";");
    const kicker = doc.createElement("div");
    kicker.style.cssText =
      "font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;letter-spacing:.04em;text-transform:uppercase;opacity:.8;margin:0 0 4px";
    kicker.textContent = tr(opt.kicker);
    const hint = doc.createElement("div");
    hint.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);line-height:1.35;margin:0 0 8px";
    hint.textContent = tr(opt.hint);
    box.append(kicker, hint);
    if (!opt.muted && opt.panelId) {
      const btn = pathwayButton(doThisPathwayLabel(opt.panelId), { id: opt.panelId }, {
        document: doc,
        primary: Boolean(opt.primary),
        next: Boolean(opt.next),
      });
      btn.style.width = "100%";
      btn.style.margin = "0";
      box.appendChild(btn);
      box.style.cursor = "pointer";
      box.addEventListener("click", (ev) => {
        if (ev.target.closest(".luxon-pathway-btn")) return;
        btn.click();
      });
    }
    row.appendChild(box);
  }
  host.appendChild(row);
}

export default {
  OE_DECISION_BOX_CAP,
  oeApproveEvidence,
  buildOeDecisionOptions,
  paintOeDecisionOptions,
};
