/** Tuesday Open consume — honest empty + leftover FFF. import() from rail refresh. */

import { consumeReaderLine } from "./consume_reader.js";
import { crossBidConsumeCheck } from "./cross_bid_consume_check.js";
import { tr } from "./i18n.js";
import { CONSUME_BANK_LINE, consumeBankLine, consumeBankRow } from "./open_snapshot_face.js";
import { pathwayButton } from "./pathway_button.js";

export const CONSUME_VOLUME_ATTR = "data-consume-volume";
export const CONSUME_VOLUME_EMPTY_ATTR = "data-consume-volume-empty";
export const CONSUME_VOLUME_PLACE_ATTR = "data-consume-volume-place";
export const CONSUME_VOLUME_CODES_ATTR = "data-consume-volume-codes";

export const CONSUME_EMPTY_LINE = "no consume until Approve writes this walk's bank";
export const CONSUME_EMPTY_PATH = "Open Decision Space →";
export const CONSUME_EMPTY_WHY = "no_walk_bank";
export const CONSUME_EMPTY_DOES =
  "Open names a consumed assembly only from a walk bank write.";
export const CONSUME_EMPTY_NEXT = "Next: Approve writes this walk's bank.";
export const CONSUME_EMPTY_BASIS =
  "Basis: this walk's Approve — never a planted _mint-bank.";

/**
 * @param {{ catch?: { volumes?: { line?: string, present?: boolean, nodes?: object[] } } }|null|undefined} state
 */
export function consumeVolumeLine(state) {
  const catchBlock = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const vol = catchBlock && catchBlock.volumes && typeof catchBlock.volumes === "object"
    ? catchBlock.volumes
    : null;
  const issue = vol && vol.issue && typeof vol.issue === "object" ? vol.issue : null;
  const pack = issue && issue.pack && typeof issue.pack === "object" ? issue.pack : null;
  const issueLine = String((pack && pack.line) || (issue && issue.line) || "").trim();
  if (issueLine && !/%/.test(issueLine)) return issueLine;
  const line = vol && String(vol.line || "").trim() ? String(vol.line) : "";
  return line && !/%/.test(line) ? line : "";
}

/**
 * Consume recites leftover FFF on the named volume. No place — no run. Never Fit 0.
 * Sibling of the consume line — never inside the wiped consume node.
 * @param {HTMLElement|null|undefined} host
 * @param {object|null|undefined} state
 * @param {{ document?: Document }} [opts]
 */
export function paintConsumeVolume(host, state, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  if (!doc?.createElement) return null;
  const line = consumeVolumeLine(state);
  const all = [...doc.querySelectorAll(`[${CONSUME_VOLUME_ATTR}]`)];
  let el = all[0] || null;
  for (const extra of all.slice(1)) extra.remove();
  if (!line) {
    el?.remove();
    return null;
  }
  if (!el) {
    el = doc.createElement("p");
    el.setAttribute(CONSUME_VOLUME_ATTR, "1");
    host.appendChild(el);
  } else if (el.parentElement !== host) {
    host.appendChild(el);
  }
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  const issue = vol && vol.issue && typeof vol.issue === "object" ? vol.issue : null;
  const quotingIssue = Boolean(issue && String((issue.pack && issue.pack.line) || issue.line || "").trim() === line);
  if (quotingIssue) {
    const place = String(line.split("·")[0] || "").trim();
    el.setAttribute(CONSUME_VOLUME_EMPTY_ATTR, "0");
    if (place) el.setAttribute(CONSUME_VOLUME_PLACE_ATTR, place);
    else el.removeAttribute(CONSUME_VOLUME_PLACE_ATTR);
    el.removeAttribute(CONSUME_VOLUME_CODES_ATTR);
    el.textContent = line;
    return el;
  }
  const first = vol && Array.isArray(vol.nodes) ? vol.nodes[0] : null;
  const present = Boolean(vol && vol.present && first);
  el.setAttribute(CONSUME_VOLUME_EMPTY_ATTR, present ? "0" : "1");
  if (present) el.setAttribute(CONSUME_VOLUME_PLACE_ATTR, String(first.name || ""));
  else el.removeAttribute(CONSUME_VOLUME_PLACE_ATTR);
  const codes = present && Array.isArray(vol.codes)
    ? vol.codes.map((n) => String(n || "").trim()).filter(Boolean)
    : [];
  if (codes.length) el.setAttribute(CONSUME_VOLUME_CODES_ATTR, codes.join(" · "));
  else el.removeAttribute(CONSUME_VOLUME_CODES_ATTR);
  el.textContent = line;
  return el;
}

function consumeEmptyExplain() {
  return `${tr(CONSUME_EMPTY_DOES)} ${tr(CONSUME_EMPTY_NEXT)} ${tr(CONSUME_EMPTY_BASIS)}`;
}

function paintEmptyConsume(el, doc, why) {
  el.setAttribute("data-consume-empty", "1");
  el.setAttribute("data-consume-why", why);
  el.setAttribute("title", consumeEmptyExplain());
  const named =
    why === "file_count_only" ? tr("file-count bank is not consume") : tr(CONSUME_EMPTY_LINE);
  let line = el.querySelector("[data-role='tuesday-consume-line']");
  if (!line) {
    el.textContent = "";
    line = doc.createElement("span");
    line.setAttribute("data-role", "tuesday-consume-line");
    el.appendChild(line);
  }
  line.textContent = named;
  line.style.display = "block";
  let explain = el.querySelector("[data-role='tuesday-consume-explain']");
  if (!explain) {
    explain = doc.createElement("span");
    explain.setAttribute("data-role", "tuesday-consume-explain");
    el.appendChild(explain);
  }
  explain.style.display = "block";
  explain.textContent = consumeEmptyExplain();
  if (!el.querySelector("[data-consume-path]")) {
    const btn = pathwayButton(tr(CONSUME_EMPTY_PATH), { id: "decision_space" }, {
      document: doc,
      next: true,
    });
    if (btn) {
      btn.setAttribute("data-consume-path", "1");
      el.appendChild(btn);
    }
  }
}

export function paintTuesdayConsume(host, payload, opts = {}) {
  const doc = opts.document || host?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  const prefix = String(opts.prefix || "").trim();
  // One current reading, not a retained message for each previously opened bid.
  const all = [...doc.querySelectorAll("[data-role='tuesday-open-consume']")];
  let el = all[0] || null;
  for (const stale of all.slice(1)) stale.remove();
  if (el && host && el.parentElement !== host) host.appendChild(el);
  if (!el) {
    el = doc.createElement("p");
    el.setAttribute("data-role", "tuesday-open-consume");
    el.setAttribute("aria-label", tr(CONSUME_BANK_LINE));
    (host || doc.body).appendChild(el);
  }
  el.setAttribute("data-prefix", prefix);
  const pack = payload && typeof payload === "object" ? payload : {};
  const raw = Array.isArray(pack.steps) ? pack.steps : [];
  const open = raw.find((s) => s && s.id === "open") || {};
  const row = consumeBankRow(open);
  const line = consumeBankLine(open);
  if (row) {
    el.setAttribute("data-bank-consumed", "1");
    el.setAttribute("data-consume-source", row.source_prefix);
    el.setAttribute("data-consume-part", row.part_type_id);
    el.setAttribute("data-consume-basis", row.basis);
    el.setAttribute("data-consume-as-of", row.as_of);
    el.removeAttribute("data-consume-empty");
    el.removeAttribute("data-consume-why");
    el.removeAttribute("title");
    el.querySelector("[data-consume-path]")?.remove();
    el.querySelector("[data-role='tuesday-consume-explain']")?.remove();
    let said = el.querySelector("[data-role='tuesday-consume-line']");
    if (!said) {
      el.textContent = "";
      said = doc.createElement("span");
      said.setAttribute("data-role", "tuesday-consume-line");
      el.appendChild(said);
    }
    said.textContent = consumeReaderLine(open) || line;
  } else {
    el.removeAttribute("data-bank-consumed");
    el.removeAttribute("data-consume-source");
    el.removeAttribute("data-consume-part");
    el.removeAttribute("data-consume-basis");
    el.removeAttribute("data-consume-as-of");
    const why = String(open.consume_empty || "").trim() || CONSUME_EMPTY_WHY;
    paintEmptyConsume(el, doc, why);
  }
  el.querySelector("[data-cross-bid-consume]")?.remove();
  const manifest = typeof opts.getManifest === "function" ? opts.getManifest() : opts.manifest;
  const viewer = manifest?.viewer && typeof manifest.viewer === "object" ? manifest.viewer : manifest;
  const consumed = Array.isArray(open.consumed) ? open.consumed[0] : null;
  const banked = open.banked_assembly
    || consumed?.validation_conditions
    || viewer?.banked_assembly
    || viewer?.bankedAssembly
    || null;
  const target = open.target_requirement
    || consumed?.target_requirement
    || viewer?.target_requirement
    || null;
  const check = crossBidConsumeCheck(banked, target);
  if (check) {
    const fit = doc.createElement("span");
    fit.dataset.crossBidConsume = "1";
    fit.dataset.consumeVerdict = check.verdict;
    fit.textContent = check.line;
    el.appendChild(fit);
  }
  return el;
}
