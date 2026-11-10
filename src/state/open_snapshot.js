/**
 * What "open" means — PHASE_40_ONE_PATH.md §4. One answer, held in src/state/:
 *
 *   openSnapshot = { kind, prefix, run }
 *     none       nothing is loaded (no Open stamps, no review pin)
 *     selected   a bid is picked, no snapshot on the canvas — not open ("Open a version")
 *     published  an approved run is loaded (Open stamps: manifestUrl · version · computeRunId)
 *     review     an unapproved review run is loaded (the review pin, or a `_dryrun` manifest that
 *                maps to its owner bid) — open, never "approved"
 *     legacy     a flat `_legacy` run is loaded (Open stamps on a `_legacy` prefix)
 *
 * The review pin (`review=unapproved` · `prefix` · `run`) is state, not decoration: it is held here
 * and seeded once from the URL at boot (§4 rule 3). `bidIsOpened` (open_stamps.js) stays a pure
 * function of its argument; callers move here one by one, each with a unit test (rule 4).
 * `active_bid_prefix.js` imports this module so it rides the `bid_api_prefix` chunk, not the entry.
 */
import { atom, computed } from "nanostores";
import { bidIsOpened, prefixFromBidContext, sameBidIdentity } from "../open_stamps.js";
import { pinnedReviewContext } from "../review_preview_face.js";
import { snapshotIdFromBid } from "../snapshot_ref.js";
import { bidContext } from "./stores.js";

/** The kinds that count as an open bid (§4 table). */
export const OPEN_KINDS = Object.freeze(["published", "review", "legacy"]);

/** `…/<bid>/_dryrun/<run>` names its owner bid `…/<bid>`. */
function _owner(raw) {
  const p = String(raw || "").trim().replace(/^\/+|\/+$/g, "");
  const cut = p.indexOf("/_dryrun/");
  return cut > 0 ? p.slice(0, cut) : p;
}

const _dryRun = (url) => /\/_dryrun\/([^/?#]+)\//.exec(String(url || ""))?.[1] || "";

/** `{ prefix, run, manifest }` of a `?review=unapproved&prefix=&run=` URL, else null. */
export function reviewPinFromUrl(href) {
  const pin = pinnedReviewContext(href);
  const prefix = _owner(pin?.prefix);
  return prefix ? { prefix, run: String(pin.run || ""), manifest: String(pin.manifest || "") } : null;
}

/** The pinned unapproved review, or null. */
export const reviewPin = atom(/** @type {{ prefix: string, run: string, manifest: string }|null} */ (null));

let _seeded = false;

/** Seed the pin from the URL once per page (boot). Later calls are no-ops. */
export function seedReviewPin(href = typeof location !== "undefined" ? location.href : "") {
  if (_seeded) return reviewPin.get();
  _seeded = true;
  reviewPin.set(reviewPinFromUrl(href));
  return reviewPin.get();
}

/** The pin no longer names the open bid (a switch): drop it with the URL's. */
export function clearReviewPin() {
  if (reviewPin.get()) reviewPin.set(null);
}

/** Test hook: forget the boot seed. */
export function resetReviewPinForTests() {
  _seeded = false;
  reviewPin.set(null);
}

/** True when the pin names the bid `prefix` (or no bid is named yet, as at boot). */
export function pinNamesBid(pin, prefix) {
  const p = _owner(prefix);
  return Boolean(pin?.prefix) && (!p || sameBidIdentity({ prefix: pin.prefix }, { prefix: p }));
}

/**
 * Pure: the open snapshot for a context and a pin.
 * @param {object|null|undefined} ctx  a `bidContext` value
 * @param {{ prefix: string, run?: string }|null} [pin]
 * @returns {{ kind: "none"|"selected"|"published"|"review"|"legacy", prefix: string, run: string }}
 */
export function openSnapshotOf(ctx, pin = reviewPin.get()) {
  const c = ctx && typeof ctx === "object" ? ctx : null;
  const prefix = _owner(prefixFromBidContext(c));
  const stamped = bidIsOpened(c);
  if (pinNamesBid(pin, prefix)) {
    return { kind: "review", prefix: _owner(pin.prefix), run: String(pin.run || "") || (stamped ? snapshotIdFromBid(c) : "") };
  }
  if (stamped) {
    const dry = _dryRun(c.manifestUrl);
    if (dry) return { kind: "review", prefix, run: dry };
    const legacy = String(c.bid || "").trim() === "_legacy" || prefix.split("/").includes("_legacy");
    return { kind: legacy ? "legacy" : "published", prefix, run: snapshotIdFromBid(c) };
  }
  if (prefix || String(c?.bid || "").trim()) return { kind: "selected", prefix, run: "" };
  return { kind: "none", prefix: "", run: "" };
}

/** The live answer: recomputes when the bid context or the pin changes. */
export const openSnapshot = computed([bidContext, reviewPin], (ctx, pin) => openSnapshotOf(ctx, pin));

/**
 * Does a snapshot count as open? With no argument, the live answer; with a context, that
 * context read against the held pin (explicit payloads stay readable in tests).
 * @param {object|null|undefined} [ctx]
 */
export function snapshotIsOpen(ctx) {
  const snap = ctx === undefined ? openSnapshot.get() : openSnapshotOf(ctx);
  return OPEN_KINDS.includes(snap.kind);
}

/** The open bid's owner prefix, or "" when nothing counts as open. */
export function openSnapshotPrefix() {
  const snap = openSnapshot.get();
  return OPEN_KINDS.includes(snap.kind) ? snap.prefix : "";
}

/**
 * "project/bid" for a snapshot: the context's own names, else the prefix's segments.
 * @param {{ prefix: string }} snap
 * @param {object|null|undefined} [ctx]
 */
export function openSnapshotName(snap, ctx = bidContext.get()) {
  const project = String(ctx?.project || "").trim();
  const bid = String(ctx?.bid || "").trim();
  if (project && bid && snap?.kind !== "review") return `${project}/${bid}`;
  const segs = String(snap?.prefix || "").split("/").filter(Boolean);
  if (segs.length >= 3) return `${segs[1]}/${segs.slice(2).join("/")}`;
  return project && bid ? `${project}/${bid}` : String(snap?.prefix || "");
}

/** Snapshot words for a line: "Unapproved review · run R" or "Snapshot: R" ("" when not open). */
export function openSnapshotWords(snap) {
  if (snap?.kind === "review") return `Unapproved review · run ${snap.run || "?"}`;
  if (OPEN_KINDS.includes(snap?.kind)) return snap.run ? `Snapshot: ${snap.run}` : "";
  return "";
}

/**
 * The Menu's bid words: the review is named as one; otherwise the plain "project/bid".
 * @param {string} plain  `bidLabel` value
 */
export function openBidMenuLabel(plain) {
  const snap = openSnapshot.get();
  if (snap.kind !== "review") return String(plain || "");
  return `${openSnapshotName(snap)} · ${openSnapshotWords(snap)}`;
}

/**
 * Action gates (§4 rule 5). Release, issue, approve and PO actions are published-only: a review run
 * is never releasable because a button is hidden — the server refuses it — and the screen does not
 * offer it either. Everything else on the path is review-allowed.
 */
export const PUBLISHED_ONLY_ACTIONS = Object.freeze(["release", "issue", "approve", "po"]);

/**
 * @param {string} action  one of PUBLISHED_ONLY_ACTIONS, or any review-allowed action
 * @param {{ kind: string }} [snap]
 * @returns {boolean}
 */
export function actionAllowedOn(action, snap = openSnapshot.get()) {
  if (!OPEN_KINDS.includes(snap?.kind)) return false;
  return snap.kind !== "review" || !PUBLISHED_ONLY_ACTIONS.includes(String(action || ""));
}

seedReviewPin();
