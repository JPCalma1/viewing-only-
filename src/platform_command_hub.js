/**
 * Platform Command Hub — glance strip for the Shared problem board (SOS ⑤).
 *
 * One job: answer where the project is and what is blocked at a glance.
 * The sibling Shared problem board owns all action pathways. Null counts
 * render as “not available”.
 */

import { tr } from "./i18n.js";
import { processNextPointer } from "./process_next_pointer.js";
import { doorHasWork, EMPTY_CONTENT_HONEST } from "./door_has_work.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";
import {
  FFF_GRAMMAR_FACE,
  FFF_OFFSITE_SCOPE_FACE,
  FFF_OFFSITE_SCOPE_BRIDGE,
  FFF_ID_MEP_FACE,
  FFF_LUXON_LAYERS_FACE,
  FFF_STRUCTURAL_FORM_INSIGHT,
  READY_FOR_APPROVE_FACE,
  PLATFORM_COMMAND_LIVE_CADENCE_FACE,
  FORMED_FORMLESS_OPT_FACE,
} from "./sos_doctrine.js";
import { COMMAND_SOS_RUNGS } from "./production_command_model.js";
import { sosClimbProgress } from "./sos_climb.js";
import {
  fffWipFaceLine,
  fffWipStillOwedFromCache,
  optimizationSecondGearLine,
  readFffWipStreams,
} from "./platform_fff_wip.js";
import { formatLiveCadenceCue } from "./platform_command_live_cadence.js";
import { noteDeliverablesAwaiting } from "./ready_for_approve_signal.js";
import { fffDepthStageColor } from "./fff_depth_stages.js";
import { ensurePlatformCommandStyles } from "./platform_command_chrome.js";
import {
  buildStamp,
  buildStampLine,
  fetchDeployedVersion,
  isStaleBuild,
  reloadPastStaleCache,
} from "./build_stamp.js";
import { climbSuggestedFallbackPanel } from "./opened_climb_pathways.js";
import { hooks } from "./viewer_main_hooks.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.dataset) {
    for (const [k, v] of Object.entries(opts.dataset)) node.dataset[k] = String(v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

function text(value) {
  return String(value == null ? "" : value).trim();
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function countLabel(value) {
  if (value == null || !Number.isFinite(Number(value))) return tr("not available");
  return String(Number(value));
}

/**
 * Count draft/pending deliverables from a list payload. Deterministic count;
 * also notes the witnessed count so the day-one strip can be honest about
 * checkpoint 8 without its own fetch — noteDeliverablesAwaiting ignores null.
 * @param {object|null|undefined} payload
 * @returns {number|null} null when payload missing / disabled
 */
export function countDeliverablesAwaiting(payload) {
  if (payload == null) return null;
  if (payload.disabled === true) return null;
  const rows = asArray(payload.deliverables);
  const n = rows.filter((row) => {
    const status = text(row?.approval?.status || row?.status).toLowerCase();
    return status === "draft" || status === "pending";
  }).length;
  noteDeliverablesAwaiting(n);
  return n;
}

/**
 * Count draft POs from procurement list payload. Pure for tests.
 * @param {object|null|undefined} orders
 * @returns {number|null}
 */
export function countDraftPurchaseOrders(orders) {
  if (orders == null) return null;
  if (orders.disabled === true) return null;
  return asArray(orders.orders).filter(
    (order) => text(order?.status).toLowerCase() === "draft",
  ).length;
}

/**
 * @param {object} [input]
 * @param {object|null} [input.platformGlance] API platform_glance
 * @param {object|null} [input.commandModel] buildProductionCommandModel result
 * @param {object|null} [input.waiting] waitingOnViewModel result
 * @param {object|null} [input.sosLadder] active bid / dfma SOS ladder for climb line
 * @param {boolean} [input.liveArmed] poll is running while panel open
 * @param {number|null} [input.onlineCount]
 * @param {number|null} [input.deliverablesAwaiting]
 * @returns {object}
 */
export function buildPlatformGlanceModel(input = {}) {
  const api =
    input.platformGlance && typeof input.platformGlance === "object"
      ? input.platformGlance
      : {};
  const model =
    input.commandModel && typeof input.commandModel === "object" ? input.commandModel : null;
  const waiting =
    input.waiting && typeof input.waiting === "object" ? input.waiting : null;

  const active = model?.activeBid || null;
  const blocker =
    (api.first_blocker && typeof api.first_blocker === "object" && api.first_blocker) ||
    (active?.sos?.first_blocker && typeof active.sos.first_blocker === "object"
      ? active.sos.first_blocker
      : null);

  const rungId = text(blocker?.rung_id) || "";
  const rung =
    COMMAND_SOS_RUNGS.find((item) => item.id === rungId) ||
    (blocker ? COMMAND_SOS_RUNGS[0] : null);

  const totalBids =
    Number(api.total_bids) || Number(model?.summary?.totalBids) || 0;
  const zeroHold =
    Number(api.zero_hold_point_bids) || Number(model?.summary?.zeroHoldPointBids) || 0;

  const sosLadder =
    (input.sosLadder && typeof input.sosLadder === "object" && input.sosLadder) ||
    (active?.sos && typeof active.sos === "object" ? active.sos : null);
  const climb = sosLadder
    ? sosClimbProgress(sosLadder, {
        bidOpened: Boolean(model?.activeBid || input.waiting?.pathway),
      })
    : null;

  let sosLine = "";
  let sosPanelId = "loop_monitor";
  let climbPass = null;
  let climbLine = "";
  if (!totalBids) {
    const alreadyOpen = snapshotAlreadyOpen();
    sosLine = alreadyOpen
      ? tr("No progress recorded yet · open Loop Monitor")
      : tr("No bids yet — open Versions to Request reprocess / Open.");
    sosPanelId = alreadyOpen ? "loop_monitor" : processNextPointer("manufacturing", "absent").panelId;
  } else if (climb && climb.climbLine) {
    // Include "no evidence yet" — never invent a Zero Hold Points climb line.
    sosLine = climb.climbLine;
    climbLine = climb.climbLine;
    climbPass = climb.pass;
    sosPanelId = climb.pathway?.id || (blocker && rung ? rung.panelId : "loop_monitor");
    const noEvidence = /no evidence yet/i.test(climb.climbLine);
    if (
      !noEvidence &&
      blocker &&
      rung &&
      text(blocker.notes) &&
      !sosLine.includes(text(blocker.notes))
    ) {
      sosLine += ` — ${text(blocker.notes)}`;
    }
  } else if (blocker && rung) {
    sosLine = tr("Build progress") + `: ${rung.label} · ${text(blocker.state) || "blocked"}`;
    if (text(blocker.notes)) sosLine += ` — ${text(blocker.notes)}`;
    sosPanelId = rung.panelId;
  } else {
    sosLine = tr("No progress recorded yet · open Loop Monitor");
    sosPanelId = "loop_monitor";
  }

  const firstRisk = asArray(model?.risks)[0] || null;
  let suggestedNextLine = "";
  let suggestedNextPanelId = sosPanelId;
  // Prefer sealed Ready for Approve face when waiting chip says so.
  if (waiting && waiting.signal === "ready_for_approve") {
    suggestedNextLine = `Next: ${READY_FOR_APPROVE_FACE}`;
    suggestedNextPanelId = text(waiting.pathway?.id) || "withdraw";
  } else if (waiting && waiting.signal === "fff_wip" && text(waiting.shortLine)) {
    suggestedNextLine = text(waiting.shortLine);
    suggestedNextPanelId = text(waiting.pathway?.id) || "manufacturing";
  } else if (waiting && waiting.state !== "quiet" && text(waiting.shortLine)) {
    suggestedNextLine = text(waiting.shortLine);
    suggestedNextPanelId = text(waiting.pathway?.id) || sosPanelId;
  } else if (fffWipStillOwedFromCache()) {
    const cached = readFffWipStreams();
    suggestedNextLine = `Next: ${fffWipFaceLine(cached.streams, {
      patternGreen: Boolean(cached.patternGreen),
    })}`;
    suggestedNextPanelId = "manufacturing";
  } else if (firstRisk) {
    suggestedNextLine = `Next: ${text(firstRisk.title)}`;
    suggestedNextPanelId = text(firstRisk.panelId) || sosPanelId;
  } else {
    // Stay on Platform Command — do not bounce Opened operators back to Versions.
    suggestedNextLine = tr("Next: follow the yellow waiting chip (Suggested next).");
    suggestedNextPanelId =
      text(waiting?.pathway?.id) ||
      climbSuggestedFallbackPanel({ bidOpened: true });
  }
  if (suggestedNextPanelId && !doorHasWork(suggestedNextPanelId)) {
    suggestedNextLine = tr(EMPTY_CONTENT_HONEST);
    suggestedNextPanelId = "bid_upload";
  }

  const openDecisions =
    model?.decisions != null && typeof model.decisions === "object"
      ? Number(model.decisions.open_count) || 0
      : null;

  const cachedFff = readFffWipStreams();
  const secondGearLine = !Boolean(input.fffWipOwed)
    ? optimizationSecondGearLine({
        streams: cachedFff.streams || model?.streams || null,
        patternGreen:
          cachedFff.patternGreen !== undefined
            ? Boolean(cachedFff.patternGreen)
            : Boolean(model?.patternGreen),
        partTypes:
          Number(api.formed_families ?? model?.summary?.totalFormedFamilies) > 0 ||
          Number(api.formless_kits ?? model?.summary?.totalFormlessKits) > 0
            ? 1
            : 0,
        waitingSignal: waiting?.signal || "",
        approveCorridorOwed:
          waiting?.signal === "onm_climb" ||
          waiting?.signal === "create_draft" ||
          waiting?.signal === "ready_for_approve" ||
          waiting?.signal === "pattern_climb",
      })
    : null;

  return {
    focusBidId: text(api.focus_bid_id) || text(model?.activeBidId),
    totalBids,
    zeroHoldPointBids: zeroHold,
    sosLine,
    sosPanelId,
    climbPass,
    climbLine: climbLine || sosLine,
    climbPathwayId: sosPanelId,
    liveArmed: Boolean(input.liveArmed),
    fffWipOwed: Boolean(input.fffWipOwed),
    secondGearLine,
    suggestedNextLine,
    suggestedNextPanelId,
    openDecisions,
    draftPurchaseOrders: countDraftPurchaseOrders(model?.procurement),
    deliverablesAwaiting:
      input.deliverablesAwaiting == null
        ? null
        : Number(input.deliverablesAwaiting) || 0,
    onlineCount:
      input.onlineCount == null ? null : Number(input.onlineCount) || 0,
    formedFamilies:
      api.formed_families == null && model?.summary?.totalFormedFamilies == null
        ? null
        : Number(api.formed_families ?? model?.summary?.totalFormedFamilies) || 0,
    formlessKits:
      api.formless_kits == null && model?.summary?.totalFormlessKits == null
        ? null
        : Number(api.formless_kits ?? model?.summary?.totalFormlessKits) || 0,
    fixingOnlyReady:
      api.fixing_only_present || model?.summary?.bidsWithFixingOnly
        ? Number(api.fixing_only_ready ?? model?.summary?.totalFixingOnlyReady) || 0
        : api.fixing_only_ready == null && model?.summary?.totalFixingOnlyReady == null
          ? null
          : Number(api.fixing_only_ready ?? model?.summary?.totalFixingOnlyReady) || 0,
    fixingOnlyPresent: Boolean(
      api.fixing_only_present || model?.summary?.bidsWithFixingOnly,
    ),
    stepDrawerCount:
      api.step_drawer_count == null ? null : Number(api.step_drawer_count) || 0,
    stepReviewPending:
      api.step_review_pending == null ? null : Number(api.step_review_pending) || 0,
  };
}

/**
 * @param {HTMLElement|null} host
 * @param {ReturnType<typeof buildPlatformGlanceModel>} glance
 */
export function renderPlatformCommandHub(host, glance) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.platformCommandHub = "1";

  const g = glance && typeof glance === "object" ? glance : buildPlatformGlanceModel();

  if (g.liveArmed) {
    ensurePlatformCommandStyles(host.ownerDocument || document);
    const cue = formatLiveCadenceCue({
      liveArmed: true,
      fffWipOwed: g.fffWipOwed,
      depthStage: g.depthStage,
    });
    const hue = fffDepthStageColor(g.depthStage);
    host.appendChild(
      el("div", {
        cls: "platform-command-live-cue",
        dataset: {
          role: "platform-command-live",
          live: "1",
          depthStage: String(g.depthStage || ""),
          ...(g.fffWipOwed ? { fffOwed: "1" } : {}),
        },
        style:
          "margin:0 0 var(--lux-sp-2, 8px);font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;letter-spacing:0.06em;" +
          "text-transform:uppercase" +
          (hue ? `;color:${hue.fg}` : ""),
        title: tr(PLATFORM_COMMAND_LIVE_CADENCE_FACE),
        text: cue || tr("Live while open"),
      }),
    );
  }

  const strip = el("div", {
    cls: "platform-command-hub-strip",
    style:
      "display:flex;flex-wrap:wrap;gap:0;margin:0 0 var(--lux-sp-3, 12px);border:1px solid var(--lux-border,#30343c);" +
      "border-radius:var(--lux-r-card, 6px);background:var(--lux-surface-raised,#1f232b);overflow:hidden",
  });

  // Hub cell fallback — never bounce to Versions once Suggested next is empty.
  const nextPanel =
    g.suggestedNextPanelId ||
    climbSuggestedFallbackPanel({
      bidOpened: true, // glance is painted on Platform Command after open work
    });
  /** @type {Array<{ key: string, label: string, value: string, panelId: string, detail?: string }>} */
  const cells = [
    {
      key: "sos",
      label: tr("Build progress"),
      value: g.sosLine || tr("not available"),
      panelId: g.sosPanelId || "loop_monitor",
      detail: g.focusBidId ? `bid ${g.focusBidId}` : "",
    },
    {
      key: "next",
      label: tr("Suggested next"),
      value: g.suggestedNextLine || tr("not available"),
      panelId: nextPanel,
    },
    {
      key: "decisions",
      label: tr("Open decisions"),
      value: countLabel(g.openDecisions),
      panelId: "decision_space",
    },
    {
      key: "pos",
      label: tr("Draft POs"),
      value: countLabel(g.draftPurchaseOrders),
      panelId: "procurement",
    },
    {
      key: "deliverables",
      label: tr("Deliverables awaiting"),
      value: countLabel(g.deliverablesAwaiting),
      panelId: "withdraw",
    },
    {
      key: "online",
      label: tr("Online now"),
      value: countLabel(g.onlineCount),
      panelId: "live_board",
    },
  ];

  cells.forEach((cell) => {
    const climbTone =
      cell.key === "sos" && g.climbPass != null
        ? Number(g.climbPass) > 0
          ? "true"
          : "false"
        : "";
    const box = el("div", {
      cls: "platform-command-hub-cell",
      dataset: {
        glance: cell.key,
        ...(climbTone ? { climbPass: climbTone } : {}),
      },
      style:
        "flex:1 1 140px;min-width:120px;padding:var(--lux-sp-3, 12px);border-right:1px solid #3a4658",
    });
    const labelColor =
      cell.key === "next" ? "var(--pc-next,#d6a84b)" : "var(--lux-text-muted,#9aa1ad)";
    const valueColor =
      cell.key === "next" ? "#f5ecd0" : "var(--lux-text,#e5e7eb)";
    box.appendChild(
      el("div", {
        text: cell.label,
        style:
          `font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;letter-spacing:0.05em;font-weight:700;color:${labelColor}`,
      }),
    );
    box.appendChild(
      el("div", {
        text: cell.value,
        style:
          `font-size:var(--lux-fs-md, 1rem);font-weight:650;color:${valueColor};margin-top:var(--lux-sp-1, 4px);line-height:1.4`,
      }),
    );
    if (cell.detail) {
      box.appendChild(
        el("div", {
          text: cell.detail,
          style: "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad);margin-top:var(--lux-sp-1, 4px)",
        }),
      );
    }
    strip.appendChild(box);
  });
  host.appendChild(strip);
  // Real use (WAY_FORWARD push 1): how far people took the organization's bids — read when shown.
  const realUse = el("div", {
    cls: "vlink-why",
    dataset: { realUse: "1" },
    style: "margin:var(--lux-sp-2, 8px) 0;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600",
    text: tr("Real use: reading…"),
  });
  host.appendChild(realUse);
  void import("./real_use_face.js")
    .then((m) => m.paintRealUse(realUse))
    .catch(() => {
      realUse.textContent = tr("Real use: could not be read just now. Reload the page to retry.");
    });

  const arcEvidence = el("div", {
    cls: "vlink-why",
    dataset: { arcEvidence: "1" },
    style: "margin:var(--lux-sp-2, 8px) 0;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600",
    text: tr("Arc evidence: reading…"),
  });
  host.appendChild(arcEvidence);
  void import("./arc_evidence_face.js")
    .then((m) => m.paintArcEvidence(arcEvidence))
    .catch(() => {
      arcEvidence.textContent = tr("Arc evidence: not available");
    });

  const fixingBit =
    g.fixingOnlyPresent || g.fixingOnlyReady != null
      ? String(g.fixingOnlyReady ?? 0)
      : tr("not available");
  const formBit = g.formedFamilies == null ? tr("not available") : String(g.formedFamilies);
  const formlessBit = g.formlessKits == null ? tr("not available") : String(g.formlessKits);
  const streams = el("div", {
    cls: "vlink-why",
    style: "margin:0;font-size:var(--lux-fs-xs, 0.8rem)",
    text:
      `${tr("Form")}: ${formBit} · ${tr("Formless")}: ${formlessBit} · ` +
      `${tr("Fix")} (${tr("placement")}): ${fixingBit}` +
      ` · ${tr("Approve stays in-panel — silence is not consent.")}`,
  });
  host.appendChild(streams);
  if (g.secondGearLine) {
    host.appendChild(
      el("div", {
        cls: "vlink-why",
        dataset: { secondGear: "1" },
        style:
          "margin:var(--lux-sp-2, 8px) 0 0;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.35;color:var(--lux-text-muted,#9aa1ad)",
        text: tr(g.secondGearLine),
        title: tr(FORMED_FORMLESS_OPT_FACE),
      }),
    );
  }
  // Phase 31 W4: sealed doctrine faces fold behind More for non-admins —
  // the text is moved into the disclose, never edited. Admins see it inline.
  const canAdmin =
    glance.canAdmin ??
    (typeof hooks.hasRole === "function" && Boolean(hooks.hasRole("admin")));
  const doctrineHost = canAdmin
    ? host
    : el("details", {
        cls: "vlink-why",
        dataset: { doctrineMore: "1" },
        style:
          "margin:var(--lux-sp-1, 4px) 0 0;font-size:var(--lux-fs-xs, 0.8rem)",
      });
  if (!canAdmin) {
    const summary = el("summary", {
      style: "cursor:pointer;font-weight:600;color:#e8eef8",
      text: tr("More — the doctrine behind this board"),
    });
    doctrineHost.appendChild(summary);
    host.appendChild(doctrineHost);
  }
  doctrineHost.appendChild(
    el("div", {
      cls: "vlink-why",
      dataset: { fffGrammar: "1" },
      style: "margin:var(--lux-sp-1, 4px) 0 0;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;color:#e8eef8",
      text: tr(FFF_GRAMMAR_FACE),
      title: tr(FFF_LUXON_LAYERS_FACE),
    }),
  );
  doctrineHost.appendChild(
    el("div", {
      cls: "vlink-why",
      dataset: { fffOffsiteScope: "1" },
      style: "margin:var(--lux-sp-1, 4px) 0 0;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;color:#e8eef8",
      text: tr(FFF_OFFSITE_SCOPE_FACE),
      title: tr(FFF_OFFSITE_SCOPE_BRIDGE),
    }),
  );
  doctrineHost.appendChild(
    el("div", {
      cls: "vlink-why",
      dataset: { fffIdMep: "1" },
      style: "margin:var(--lux-sp-1, 4px) 0 0;font-size:var(--lux-fs-xs, 0.8rem)",
      text: tr(FFF_ID_MEP_FACE),
    }),
  );
  doctrineHost.appendChild(
    el("div", {
      cls: "vlink-why",
      dataset: { fffStructuralInsight: "1" },
      style: "margin:var(--lux-sp-1, 4px) 0 0;font-size:var(--lux-fs-xs, 0.8rem);font-style:italic;opacity:0.9",
      text: tr(FFF_STRUCTURAL_FORM_INSIGHT),
    }),
  );
  // Deploy verification: mismatched stamp vs latest push ⇒ hard refresh.
  const stampEl = el("div", {
    cls: "vlink-why",
    dataset: { buildStamp: "1" },
    style: "margin:var(--lux-sp-1, 4px) 0 0;font-size:var(--lux-fs-xs, 0.8rem);opacity:0.65",
    title: tr("This tab's deploy sha. If ops shipped newer, hard refresh (Cmd/Ctrl+Shift+R)."),
    text: buildStampLine(),
  });
  host.appendChild(stampEl);
  // Self-heal stale CDN-cached HTML: compare against version.json (cache-busted)
  // and offer one-click Reload — no CDN config, no team refresh ritual.
  void offerReloadWhenStale(host, stampEl);
}

async function offerReloadWhenStale(host, stampEl) {
  const running = buildStamp();
  if (!running.sha) return; // dev / tests — never invent staleness
  const latest = await fetchDeployedVersion();
  if (!isStaleBuild(running, latest) || !host.isConnected) return;
  const strip = el("div", {
    cls: "vlink-why",
    dataset: { staleBuild: "1" },
    style:
      "margin:var(--lux-sp-1, 4px) 0 0;padding:var(--lux-sp-1, 4px) var(--lux-sp-2, 8px);border:1px solid var(--lux-next-border,#c9a227);" +
      "border-radius:var(--lux-r-card, 6px);font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-next-text,#f0e6c0);" +
      "background:var(--lux-next-strip,rgba(201,162,39,0.12))",
    text:
      tr("New build {sha} is deployed — this tab is on an older one.").replace(
        "{sha}",
        latest.sha,
      ) + " ",
  });
  const btn = el("button", {
    text: tr("Reload to latest →"),
    style:
      "margin-left:var(--lux-sp-2, 8px);cursor:pointer;font-family:inherit;font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;" +
      "border:1px solid var(--lux-next-border,#c9a227);border-radius:var(--lux-r-ctl, 4px);padding:var(--lux-sp-1, 4px) var(--lux-sp-2, 8px);" +
      "background:transparent;color:inherit",
  });
  btn.type = "button";
  btn.addEventListener("click", () => reloadPastStaleCache({ sha: latest.sha }));
  strip.appendChild(btn);
  stampEl.after(strip);
}
