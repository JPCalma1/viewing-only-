/**
 * Phase 14 — pin the active three-pane scope, card, or picked object into
 * the Co-Pilot. Look-only: focuses the chat input and never submits.
 */
import { atom } from "nanostores";
import { tr } from "./i18n.js";
import { prefixFromBidContext } from "./open_stamps.js";
import { panesLeftScope } from "./panes_left_control.js";
import { bidContext } from "./state/stores.js";
import { selectBidPrefix } from "./state/prefix_selector.js";

export const panesGlmPin = atom(null);

/** Prefix the live pin was taken on. Null means nothing is pinned. */
let _pinnedBidPrefix = null;

/** Matches three_pane_glm_context._CARD_TOOLS for the cards this banner names. */
export const CARD_COMPASS_TOOLS = {
  priced_boq_moved: ["what_changed", "where_from"],
  production_handoff_ready: ["pack_contents", "waiting_on_me"],
  mai_reuse_pending: ["engineering_case", "where_from"],
  revision_stale_reconcile: ["what_changed", "engineering_case"],
  return_pack_ready: ["pack_contents", "bid_status"],
  vendor_catalog_fit: ["engineering_case", "bid_status", "component_families"],
  osm_unbound_interface: ["engineering_case", "where_from"],
  fix_datum_lock: ["engineering_case", "where_from"],
  parts_bank_reuse: ["engineering_case", "where_from", "component_families"],
  rcd_proposals: ["engineering_case", "what_changed"],
  step_leaf_minting: ["engineering_case", "where_from"],
  document_control_review: ["where_from", "what_changed"],
  decision_interpret: ["engineering_case", "waiting_on_me"],
  tolerance_gap_formless: ["engineering_case", "where_from"],
  reprocess_diff: ["what_changed", "waiting_on_me"],
  component_family_ready: ["component_families", "bid_status"],
  mai_blocker_focus: ["bid_status", "waiting_on_me"],
};

const PICK_TOOLS = ["engineering_case", "where_from"];

function toolLabel(tool) {
  if (tool === "where_from") return tr("Where from?");
  if (tool === "engineering_case") return tr("Engineering case");
  if (tool === "what_changed") return tr("What changed?");
  if (tool === "waiting_on_me") return tr("Waiting on me?");
  if (tool === "pack_contents") return tr("Pack contents");
  if (tool === "bid_status") return tr("Bid status");
  if (tool === "component_families") return tr("Component families");
  return tool;
}

function appendTool(tools, name) {
  if (name && !tools.includes(name)) tools.push(name);
}

/** Deduplicated compass reads for the pinned card and, when present, the picked object. */
export function recommendCompassToolsForPin(pin = panesGlmPin.get()) {
  const tools = [];
  const kind = pin?.card?.kind;
  const named = kind && Object.prototype.hasOwnProperty.call(CARD_COMPASS_TOOLS, kind)
    ? CARD_COMPASS_TOOLS[kind]
    : null;
  if (Array.isArray(named)) {
    for (const name of named) appendTool(tools, name);
  }
  if (pin?.pickedEntity) {
    for (const name of PICK_TOOLS) appendTool(tools, name);
  }
  return tools;
}

function pinSubject(pin) {
  return clean(pin?.pickedEntity?.mark || pin?.pickedEntity?.entityId || pin?.card?.title || "");
}

/** A question the compass tool loop accepts for this pin. */
export function buildCompassPromptForTool(toolName, pin = panesGlmPin.get()) {
  const subject = pinSubject(pin);
  if (toolName === "where_from") {
    return subject ? `Where did ${subject} come from?` : "Where did this value come from?";
  }
  if (toolName === "engineering_case") {
    return subject
      ? `What is the engineering case for ${subject}?`
      : "What is the engineering case?";
  }
  if (toolName === "what_changed") return "What changed on this bid?";
  if (toolName === "waiting_on_me") return "What is waiting on me?";
  if (toolName === "pack_contents") return "What is in the pack?";
  if (toolName === "bid_status") return "What is the bid status?";
  if (toolName === "component_families") {
    return subject
      ? `Which component families and vendor SKUs fit ${subject}?`
      : "Which component families and vendor SKUs fit this bid?";
  }
  return "";
}

function clean(value) {
  return String(value ?? "").trim();
}

function liveScope() {
  const scope = panesLeftScope.get() || {};
  return {
    modality: clean(scope.modality) || "all",
    source: clean(scope.source) || "all",
    place: clean(scope.place) || "all",
    sheet: clean(scope.sheet) || "all",
  };
}

function sanitizeCard(card) {
  if (!card || typeof card !== "object") return null;
  const count = Number(card.count);
  const targetIds = Array.isArray(card.objectIds) && card.objectIds.length
    ? card.objectIds
    : Array.isArray(card.targetIds)
      ? card.targetIds
      : [];
  return {
    kind: clean(card.kind || card.id),
    title: clean(card.title || card.label),
    count: Number.isFinite(count) && count > 0 ? count : null,
    targetIds: targetIds.map((id) => clean(id)).filter(Boolean),
    panelId: clean(card.panelId),
  };
}

function sanitizePick(entity) {
  if (typeof entity === "string" || typeof entity === "number") {
    return { entityId: clean(entity), mark: "", modality: "", place: "", sheet: "", familyId: "" };
  }
  if (!entity || typeof entity !== "object") return null;
  return {
    entityId: clean(entity.entityId || entity.objectId || entity.id),
    mark: clean(entity.mark),
    modality: clean(entity.layers?.fff?.modality || entity.modality),
    place: clean(entity.layers?.fff?.place || entity.place),
    sheet: clean(entity.layers?.sheetBox?.sheet || entity.layers?.drawing?.sheet || entity.sheet),
    familyId: clean(entity.layers?.familyVendor?.familyId || entity.familyId),
  };
}

/** JSON-serializable summary of the live left scope plus the pinned card or entity. */
export function buildPanesGlmContextPayload() {
  const pin = panesGlmPin.get();
  return {
    prefix: clean(pin?.prefix),
    scope: liveScope(),
    card: pin?.card || null,
    pickedEntity: pin?.pickedEntity || null,
  };
}

const CHAT_INPUT_SELECTOR = "#llm_input, [data-chat-input], #chat_panel .llm-input, .llm-input";

function focusChatInput(doc) {
  const input = doc?.querySelector?.(CHAT_INPUT_SELECTOR);
  if (input && typeof input.focus === "function") input.focus();
}

export function pinToGlmCopilot(payload = {}, doc = typeof document !== "undefined" ? document : null) {
  const body = payload && typeof payload === "object" ? payload : {};
  const prefix = clean(body.prefix || selectBidPrefix());
  _pinnedBidPrefix = prefix;
  panesGlmPin.set({
    prefix,
    scope: liveScope(),
    card: body.card ? sanitizeCard(body.card) : null,
    pickedEntity: body.pickedEntity ? sanitizePick(body.pickedEntity) : null,
  });
  focusChatInput(doc);
  return buildPanesGlmContextPayload();
}

export function clearGlmCopilotPin() {
  _pinnedBidPrefix = null;
  panesGlmPin.set(null);
  return null;
}

bidContext.subscribe((ctx) => {
  if (_pinnedBidPrefix == null) return;
  const next = prefixFromBidContext(ctx);
  if (!ctx || next !== _pinnedBidPrefix) clearGlmCopilotPin();
});

function pinSummary(pin) {
  if (!pin) return "";
  const bits = [];
  if (pin.card && (pin.card.title || pin.card.kind)) {
    const countBit = pin.card.count ? ` (${pin.card.count})` : "";
    bits.push(`${pin.card.title || pin.card.kind}${countBit}`);
  }
  if (pin.pickedEntity?.entityId) bits.push(pin.pickedEntity.entityId);
  return bits.join(" · ");
}

function renderBanner(banner, doc) {
  const pin = panesGlmPin.get();
  banner.replaceChildren();
  const summary = pinSummary(pin);
  banner.hidden = !summary;
  if (!summary) return;
  const QUIET = "luxon-pathway-btn luxon-pathway-btn--quiet";
  const mkBtn = (attr, val, label, onClick) => {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = QUIET;
    b.setAttribute(attr, val);
    b.textContent = label;
    b.addEventListener("click", onClick);
    return b;
  };
  const text = doc.createElement("span");
  text.dataset.panesGlmPinSummary = "";
  text.textContent = summary;
  banner.append(text, mkBtn("data-panes-glm-clear", "1", tr("Clear pin"), clearGlmCopilotPin));
  const tools = recommendCompassToolsForPin(pin);
  if (!tools.length) return;
  const box = doc.createElement("div");
  box.setAttribute("data-panes-glm-tools", "1");
  for (const tool of tools) {
    box.appendChild(
      mkBtn("data-panes-glm-tool", tool, toolLabel(tool), () => {
        const input = doc.querySelector(CHAT_INPUT_SELECTOR);
        if (!input) return;
        input.value = buildCompassPromptForTool(tool, panesGlmPin.get());
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.focus?.();
      }),
    );
  }
  banner.appendChild(box);
}

export function paintPanesGlmPinBanner(host, doc = host?.ownerDocument || document) {
  if (!host || !doc) return null;
  let banner = host.querySelector("[data-panes-glm-pin]");
  if (!banner) {
    banner = doc.createElement("div");
    banner.setAttribute("data-panes-glm-pin", "1");
    host.appendChild(banner);
    const draw = () => renderBanner(banner, doc);
    draw();
    panesGlmPin.subscribe(draw);
  } else {
    renderBanner(banner, doc);
  }
  return banner;
}
