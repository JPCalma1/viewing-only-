/**
 * Compact contextual location trail for runtime wayfinding.
 *
 * One existing chrome row answers: stage · SOS position · panel · snapshot.
 * It is a derived read model only; each clickable segment reuses the existing
 * stage/panel event contracts.
 */

import { sosClimbProgress } from "./sos_climb.js";
import { snapshotChipModel } from "./snapshot_ref.js";
import { tr } from "./i18n.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { bidLooksOpened, stageTabLabel } from "./stage_depth_labels.js";
import { readFffWipStreams } from "./platform_fff_wip.js";
import {
  activeStage as _activeStage,
  bidContext as _bidContext,
  dfmaState as _dfmaState,
  partsBankPartTypes as _partsBankPartTypes,
} from "./state/stores.js";

const STYLE_ID = "luxon-context-location-styles";

const CSS = `
  .luxon-context-location {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    min-width: 0;
    margin-left: 6px;
    color: var(--lux-text-faint, #9aa1ad);
    font-size: var(--lux-fs-xs, 0.8rem);
    white-space: nowrap;
  }
  .luxon-context-location[hidden] { display: none; }
  .luxon-context-location__label { opacity: 0.8; }
  .luxon-context-location__sep { opacity: 0.45; }
  .luxon-context-location__segment {
    appearance: none;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    padding: 1px 2px;
    max-width: 11rem;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
  }
  /* SOS path visibility: keep climb segment readable on laptop + PC. */
  .luxon-context-location__segment[data-context-segment="sos"] {
    max-width: 18rem;
    flex-shrink: 0;
    font-weight: 600;
    color: var(--lux-info-fg, #9ecbff);
  }
  .luxon-context-location__segment[data-context-segment="panel"],
  .luxon-context-location__segment[data-context-segment="snapshot"] {
    max-width: 9rem;
    flex-shrink: 1;
  }
  .luxon-context-location__segment:hover { color: var(--lux-move-fg, #9ecbff); }
  .luxon-context-location__segment:focus-visible {
    outline: 2px solid var(--lux-focus, #4a90e2);
    outline-offset: 1px;
  }
`;

/** @type {WeakMap<HTMLElement, () => void>} */
const mounted = new WeakMap();

function hasBidContext(bid) {
  return Boolean(
    String(bid?.project || bid?.projectSlug || "").trim() ||
      String(bid?.bid || bid?.bidSlug || "").trim() ||
      String(bid?.prefix || bid?.keyPrefix || "").trim(),
  );
}

/**
 * @param {object} [input]
 * @returns {{ visible: boolean, segments: Array<object> }}
 */
export function contextualLocationModel({
  stage = "understand",
  sosLadder = null,
  panel = null,
  bid = null,
  partTypes = undefined,
  streams = undefined,
  journey = null,
} = {}) {
  if (!hasBidContext(bid)) return { visible: false, segments: [] };
  const segments = [];
  const stageId = String(stage || "").trim();
  segments.push({
    key: "stage",
    label: stageTabLabel(stageId, {
      bidOpened: bidLooksOpened(bid),
      partTypes,
      streams,
    }),
    topic: "request:set_stage",
    payload: { stage: stageId },
  });
  if (journey?.label) segments.push(journey);

  const hasSosEvidence =
    sosLadder?.rungs && typeof sosLadder.rungs === "object" &&
    Object.keys(sosLadder.rungs).length > 0;
  if (hasSosEvidence) {
    const climb = sosClimbProgress(sosLadder);
    const sos = climb.current
      ? {
          label: `SOS ${climb.current.label}`,
          payload: climb.pathway,
        }
      : {
          label: climb.complete
            ? `SOS ${climb.total}/${climb.total} · complete`
            : `SOS ${climb.pass}/${climb.total}`,
          payload: null,
        };
    segments.push({
      key: "sos",
      label: sos.label,
      topic: sos.payload ? "request:open_panel" : null,
      payload: sos.payload,
    });
  }

  const panelId = String(panel?.panelId || "").trim();
  if (panelId) {
    segments.push({
      key: "panel",
      label: String(panel?.label || panelId),
      topic: "request:open_panel",
      payload: { ...(panel?.payload || {}), id: panelId },
    });
  }

  const snapshot = snapshotChipModel(bid);
  segments.push({
    key: "snapshot",
    label: snapshot.label,
    topic: "request:open_panel",
    payload: { id: "versions" },
  });
  return { visible: true, segments };
}

function ensureStyles(doc) {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

/**
 * Mount the trail beside the identity chips. Idempotent per host.
 * @param {HTMLElement} host
 * @param {object} [opts]
 * @returns {() => void}
 */
export function mountContextualLocation(host, opts = {}) {
  if (!host || !(host instanceof HTMLElement)) return () => {};
  mounted.get(host)?.();
  const doc = opts.document || host.ownerDocument || document;
  const activeStage = opts.activeStage || _activeStage;
  const bidContext = opts.bidContext || _bidContext;
  const dfmaState = opts.dfmaState || _dfmaState;
  const bus = opts.eventBus || eventBus;
  const initialBid = opts.bid || null;
  ensureStyles(doc);

  const nav = doc.createElement("nav");
  nav.className = "luxon-context-location";
  nav.dataset.contextLocation = "";
  nav.setAttribute("aria-label", tr("You are here"));
  host.appendChild(nav);

  let panel = null;
  let journey = null;
  const renderTrail = () => {
    const dfma = dfmaState?.get?.();
    const storedBid = bidContext?.get?.();
    const model = contextualLocationModel({
      stage: activeStage?.get?.(),
      sosLadder: dfma?.sosLadder,
      panel,
      bid: hasBidContext(storedBid) ? storedBid : initialBid,
      partTypes: _partsBankPartTypes.get?.(),
      streams: readFffWipStreams()?.streams ?? null,
      journey,
    });
    nav.hidden = !model.visible;
    nav.replaceChildren();
    if (!model.visible) return;

    const label = doc.createElement("span");
    label.className = "luxon-context-location__label";
    label.textContent = `${tr("You are here")}:`;
    nav.appendChild(label);

    model.segments.forEach((segment, index) => {
      if (index > 0) {
        const sep = doc.createElement("span");
        sep.className = "luxon-context-location__sep";
        sep.textContent = "·";
        sep.setAttribute("aria-hidden", "true");
        nav.appendChild(sep);
      }
      const el = doc.createElement(segment.topic ? "button" : "span");
      el.className = "luxon-context-location__segment";
      if (el instanceof HTMLButtonElement) el.type = "button";
      el.dataset.contextSegment = segment.key;
      el.textContent = tr(segment.label);
      if (segment.title) el.title = segment.title;
      if (segment.topic) {
        el.addEventListener("click", () => {
          bus.publish(segment.topic, segment.payload || {});
        });
      }
      nav.appendChild(el);
    });
  };

  const unsubs = [activeStage, bidContext, dfmaState, _partsBankPartTypes]
    .filter((store) => store && typeof store.subscribe === "function")
    .map((store) => store.subscribe(renderTrail));
  unsubs.push(
    bus.subscribe(TOPICS.NAVIGATION_PANEL_CHANGED, (next) => {
      panel = next && typeof next === "object" ? next : null;
      renderTrail();
    }),
  );
  unsubs.push(
    bus.subscribe(TOPICS.REQUEST_OPEN_PANEL, (payload) => {
      if (String(payload?.reason || "") === "formless_promoted") renderTrail();
    }),
  );
  renderTrail();
  // JOURNEY_SPINE S3: the open bid's stage, owner and wait, loaded lazily (the entry never rises).
  let disposed = false;
  if (opts.journey !== false) {
    void import("./journey_record_read.js").then((m) => {
      if (!disposed) unsubs.push(m.followOpenBidJourney((seg) => { journey = seg; renderTrail(); }));
    }).catch(() => {});
  }

  const dispose = () => {
    disposed = true;
    for (const unsub of unsubs) {
      try {
        unsub?.();
      } catch {
        /* idempotent */
      }
    }
    nav.remove();
    if (mounted.get(host) === dispose) mounted.delete(host);
  };
  mounted.set(host, dispose);
  return dispose;
}
