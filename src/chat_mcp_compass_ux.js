/**
 * Compass portal URLs in a Co-Pilot reply become an in-app door and,
 * when the link names a confirmed invocation, a receipt the operator can open.
 * The door reuses compass arrival. It does not reload the page.
 */

import { bidScopedFetch } from "./bid_scoped_fetch.js";
import { arriveFromCompassLink, compassLinkTarget } from "./compass_arrival.js";
import { tr } from "./i18n.js";
import { isAutoSteerEnabled } from "./runtime_driver.js";

const COMPASS_URL_RE = /https:\/\/www\.mdcc\.online\/\?[^\s<>")]+/g;

export const FORBIDDEN_COMPASS_ACTIONS = Object.freeze([
  "approve",
  "verify",
  "decide",
  "accept",
  "issue",
  "return",
  "confirm_po",
  "override",
  "spend",
]);

const FORBIDDEN_VERB_RE =
  /\b(approve|verify|decide|accept|issue|return|confirm_po|confirm\s+po|override|spend)\b/i;

const DOOR_LABEL = {
  decision_space: "Open Decision Space →",
  versions: "Open Versions →",
  manufacturing: "Open Platform Command →",
  withdraw: "Open Deliverables →",
  vendor_catalog: "Open Vendors →",
};

/**
 * True when an action kind or label names an approval/decision/spend verb that
 * must never be rendered as a navigation pill or auto-steered (R5).
 * @param {unknown} value
 * @returns {boolean}
 */
export function isForbiddenCompassAction(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw) return false;
  if (FORBIDDEN_COMPASS_ACTIONS.includes(raw)) return true;
  if (/^open\s+decision\s+space\b/i.test(raw)) return false;
  return FORBIDDEN_VERB_RE.test(raw);
}

/**
 * Map a safe compass `next_click` string or panel id to its registered panel id.
 * Returns "" when the input is unknown or matches a forbidden approval/decision verb.
 * @param {unknown} nextClick
 * @param {unknown} [kind]
 * @returns {string}
 */
export function resolveCompassNextClickPanel(nextClick, kind = "") {
  if (isForbiddenCompassAction(kind) || isForbiddenCompassAction(nextClick)) return "";
  const raw = String(nextClick || "").trim();
  if (!raw) return "";
  if (Object.prototype.hasOwnProperty.call(DOOR_LABEL, raw)) return raw;
  const lower = raw.toLowerCase();
  for (const [panel, label] of Object.entries(DOOR_LABEL)) {
    if (lower === label.toLowerCase() || lower.includes(label.replace(/\s*→$/, "").toLowerCase())) {
      return panel;
    }
  }
  return "";
}

export const MCP_COMPASS_CITE_CSS =
  "[data-mcp-compass-cite]{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px;font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text, #e8eaed)}" +
  "[data-mcp-receipt-detail]{flex-basis:100%;font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted, #9aa0a6)}";

function doorLabel(panel) {
  const key = Object.prototype.hasOwnProperty.call(DOOR_LABEL, panel) ? DOOR_LABEL[panel] : "";
  return key ? tr(key) : panel;
}

/**
 * Pull validated compass URLs out of assistant prose.
 * A URL whose query is not a compass target stays in the prose.
 * @param {string} text
 * @returns {{ cleanText: string, links: Array<{ url: string, search: string, target: object }> }}
 */
export function extractCompassLinksFromText(text) {
  const raw = String(text || "");
  const links = [];
  let clean = "";
  let last = 0;
  COMPASS_URL_RE.lastIndex = 0;
  let match;
  while ((match = COMPASS_URL_RE.exec(raw)) !== null) {
    let url = match[0];
    let end = match.index + url.length;
    while (/[.,;:]$/.test(url)) {
      url = url.slice(0, -1);
      end -= 1;
    }
    let search = "";
    try {
      search = new URL(url).search;
    } catch {
      continue;
    }
    const target = compassLinkTarget(search);
    if (!target) continue;
    let start = match.index;
    if (start > last && raw[start - 1] === " " && (end >= raw.length || /\s/.test(raw[end]))) {
      start -= 1;
    }
    clean += raw.slice(last, start);
    links.push({ url, search, target });
    last = end;
  }
  clean += raw.slice(last);
  if (!links.length) return { cleanText: raw, links };
  clean = clean.replace(/(?:[ \t]*\n)+$/g, "").replace(/[ \t]+$/g, "");
  return { cleanText: clean, links };
}

async function fetchMcpReceipt(target) {
  const path =
    `/v1/mcp/receipts/${encodeURIComponent(target.invocation_id)}` +
    `?prefix=${encodeURIComponent(target.prefix)}`;
  const response = await bidScopedFetch(path);
  if (!response?.ok) throw new Error("receipt");
  return response.json();
}

function paintReceipt(row, target, doc, opts) {
  if (!target.invocation_id || !/^[a-f0-9]{32}$/.test(target.invocation_id)) return;
  row.dataset.mcpReceiptId = target.invocation_id;
  const toggle = doc.createElement("button");
  toggle.type = "button";
  toggle.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
  toggle.setAttribute("data-mcp-receipt-toggle", target.invocation_id);
  toggle.textContent = `${tr("Receipt")} · ${target.invocation_id.slice(0, 8)}`;
  toggle.setAttribute("aria-expanded", "false");
  const detail = doc.createElement("div");
  detail.setAttribute("data-mcp-receipt-detail", target.invocation_id);
  detail.hidden = true;
  let loaded = false;
  toggle.addEventListener("click", () => {
    const opening = detail.hidden;
    detail.hidden = !opening;
    toggle.setAttribute("aria-expanded", opening ? "true" : "false");
    if (!opening || loaded) return;
    loaded = true;
    const job = Promise.resolve()
      .then(() =>
        typeof opts.fetchReceipt === "function" ? opts.fetchReceipt(target) : fetchMcpReceipt(target),
      )
      .then((rec) => {
        const tool = rec?.tool || "compass";
        const outcome = rec?.outcome || "succeeded";
        const sha = String(rec?.result_sha256 || "").slice(0, 12);
        detail.textContent = `${tool} · ${outcome} · sha256:${sha}`;
      })
      .catch(() => {
        loaded = false;
        detail.textContent = tr("Receipt unavailable");
      });
    toggle._luxonReceipt = job;
  });
  row.append(toggle, detail);
}

/**
 * Paint one door (and receipt toggle) per validated compass link.
 * @param {HTMLElement} bodyEl
 * @param {Array<{ search: string, target: object }>} links
 * @param {{ document?: Document, publish?: Function, fetchReceipt?: Function, storage?: Storage, autoSteer?: boolean }} [opts]
 */
export function paintMcpCompassCitations(bodyEl, links, opts = {}) {
  const doc = opts.document || bodyEl?.ownerDocument || null;
  if (!bodyEl || !doc || !Array.isArray(links)) return bodyEl;
  let steered = false;
  const steerOn =
    typeof opts.autoSteer === "boolean"
      ? opts.autoSteer
      : opts.storage
        ? isAutoSteerEnabled(opts.storage)
        : false;
  for (const link of links) {
    const target = link?.target;
    if (!target?.panel || !target?.prefix) continue;
    if (isForbiddenCompassAction(target.action || target.kind || link?.kind)) continue;
    const row = doc.createElement("div");
    row.setAttribute("data-mcp-compass-cite", target.panel);
    row.setAttribute("data-mcp-prefix", target.prefix);
    const door = doc.createElement("button");
    door.type = "button";
    door.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
    door.setAttribute("data-mcp-compass-open", target.panel);
    door.textContent = doorLabel(target.panel);
    door.addEventListener("click", () => {
      arriveFromCompassLink({ search: link.search, publish: opts.publish });
    });
    row.appendChild(door);
    paintReceipt(row, target, doc, opts);
    bodyEl.appendChild(row);
    if (steerOn && !steered) {
      steered = true;
      arriveFromCompassLink({ search: link.search, publish: opts.publish });
    }
  }
  return bodyEl;
}

/**
 * Paint a navigate-only pill for a compass `next_click` recommendation.
 * Forbidden verbs (approve/verify/decide/accept/issue/return/confirm_po/override/spend)
 * never render a button or auto-open a panel.
 * @param {HTMLElement} bodyEl
 * @param {string} nextClick
 * @param {{ kind?: string, document?: Document, publish?: Function, storage?: Storage, autoSteer?: boolean }} [opts]
 * @returns {HTMLButtonElement | null}
 */
export function paintCompassNextClickPill(bodyEl, nextClick, opts = {}) {
  const doc = opts.document || bodyEl?.ownerDocument || null;
  if (!bodyEl || !doc) return null;
  const panel = resolveCompassNextClickPanel(nextClick, opts.kind);
  if (!panel) return null;
  const row = doc.createElement("div");
  row.setAttribute("data-mcp-compass-cite", panel);
  const pill = doc.createElement("button");
  pill.type = "button";
  pill.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
  pill.setAttribute("data-mcp-next-click", panel);
  pill.textContent = doorLabel(panel);
  const openPanel = () => {
    if (typeof opts.publish === "function") {
      opts.publish("request:open_panel", { id: panel, source: "compass_next_click" });
    }
  };
  pill.addEventListener("click", openPanel);
  row.appendChild(pill);
  bodyEl.appendChild(row);
  const steerOn =
    typeof opts.autoSteer === "boolean"
      ? opts.autoSteer
      : opts.storage
        ? isAutoSteerEnabled(opts.storage)
        : false;
  if (steerOn) openPanel();
  return pill;
}
