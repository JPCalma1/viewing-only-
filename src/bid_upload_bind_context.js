/** The upload draft can Bind before its first published snapshot exists. */
import { validateBidPrefix, isProcessableBidPrefix } from "./bid_prefix.js";
import "./bid_prefix_workspace.js";
import { owningBidApiPrefix, resolveBidApiPrefix } from "./bid_api_prefix.js";
import { tr } from "./i18n.js";
import { setOpenBid } from "./state/open_bid.js";

export const NAME_BEFORE_BIND = "Enter a bid name, then bind the folder. Your pasted link is kept.";
export const NAME_BID_PATH = "Name this bid →";

export function placeBidNameBeforeBind(panel, field) {
  panel.insertBefore(field, panel.querySelector('[data-role="tuesday-arrive-bind"]'));
}

export function focusBidName(panel) {
  const focus = () => {
    const input = panel?.querySelector(".bid-prefix-input");
    if (!input) return false;
    input.scrollIntoView?.({ block: "center" });
    input.focus();
    return true;
  };
  if (focus() || !panel) return;
  // The drawer mounts lazily. Keep the link in place while its name field arrives.
  const observer = new MutationObserver(() => {
    if (focus()) { observer.disconnect(); clearTimeout(timer); }
  });
  const timer = setTimeout(() => observer.disconnect(), 5000);
  observer.observe(panel, { childList: true, subtree: true });
}

export function bindTarget(panel, opts = {}) {
  const active = canonicalizePullPrefix(owningBidApiPrefix(opts.prefix ?? resolveBidApiPrefix(opts.getPrefix)));
  if (active) return { prefix: active, draft: false };
  const raw = String(panel?.querySelector(".bid-prefix-input")?.value || "").trim();
  if (!raw) return { prefix: "", draft: false };
  const prefix = validateBidPrefix(raw);
  if (!isProcessableBidPrefix(prefix)) throw new Error(tr(NAME_BEFORE_BIND));
  return { prefix, draft: true };
}

export function activeBidUploadPrefix(panel, getPrefix) {
  const typed = String(panel?.querySelector?.(".bid-prefix-input")?.value || "").trim();
  if (typed) return typed;
  return canonicalizePullPrefix(owningBidApiPrefix(resolveBidApiPrefix(getPrefix)));
}

export function selectBoundDraft(panel, prefix) {
  const input = panel?.querySelector(".bid-prefix-input");
  if (input) input.value = prefix;
  const [, project, ...parts] = prefix.split("/");
  // Selection is not Open: no version, manifest, or compute stamp is invented. In place: a reload
  // would lose the pasted link and the ticked files (PHASE_40 §4 rule 2 fallback).
  setOpenBid({ prefix, project, bid: parts.join("/") }, { keep: true });
}

/** A typed bid name becomes a processable Spaces prefix, or "". */
export function canonicalizePullPrefix(raw) {
  const s = String(raw || "").trim().replace(/\s+/g, "-");
  if (!s) return "";
  try {
    const prefix = validateBidPrefix(s);
    return isProcessableBidPrefix(prefix) ? prefix : "";
  } catch {
    return "";
  }
}

/**
 * Pull lands on the active prefix, or on the named draft. An empty name
 * does not invent Open. Selected files stay ticked in the picker.
 */
export function adoptPullPrefix(panel, opts = {}) {
  const raws = [owningBidApiPrefix(opts.active), opts.typed, panel?.querySelector?.(".bid-prefix-input")?.value];
  let prefix = "";
  for (const raw of raws) {
    prefix = canonicalizePullPrefix(raw);
    if (prefix) break;
  }
  if (!prefix) return { prefix: "", draft: false, needsName: true };
  const current = String(resolveBidApiPrefix(() => "") || "").trim();
  const draft = current !== prefix;
  if (draft && opts.commit !== false) selectBoundDraft(panel, prefix);
  return { prefix, draft, needsName: false };
}
