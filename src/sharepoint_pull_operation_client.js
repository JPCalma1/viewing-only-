import { owningBidApiPrefix } from "./bid_api_prefix.js";
import { isBidBoundPrefix } from "./bid_prefix.js";
/**
 * Employee Pull receipt — destination bid, source, and the transfer's own state.
 *
 * A lost response stays completion-unknown until GET …/sharepoint/operation
 * or the pulled manifest reconciles it. Pull completion is not Process or Open.
 */

import { tr } from "./i18n.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { currentAuthEpoch } from "./credential_session.js";
import { supportIdBit } from "./sharepoint_bind_client.js";
import { paintPullReceiptGroups } from "./sharepoint_pull_receipt_layout.js";

export const PULL_WORKING = "Pulling into {bid} from {source}.";
export const PULL_ACCEPTED = "Pull accepted for {bid} from {source}. Transfer is running.";
export const PULL_UNKNOWN =
  "Pull completion is unknown for {bid} from {source}. The response did not come back. This does not mean nothing transferred.";
export const PULL_DONE =
  "Pull complete — {n} files are in {bid} from {source}. Process has not run.";
export const PULL_PARTIAL =
  "Pull partial for {bid} from {source}. Transferred: {ok}. Failed: {bad}.";
export const PULL_UNREAD =
  "Pull partial for {bid} from {source}. Transferred: {ok}. Left unread: {bad}.";
export const PULL_OUTSIDE =
  "Pull partial for {bid} from {source}. Transferred: {ok}. Outside the bound folder: {bad}.";
export const PULL_FAILED = "Pull failed for {bid} from {source}. Failed: {bad}.";
export const PULL_CHECK = "Check the transfer";
export const PULL_AGAIN = "Pull again";
export const PULL_RUNNING_RETRY =
  "A Pull is already running for this bid. It frees when that Pull finishes, or 45 seconds after its last update. Pull again.";
export const PULL_SIGN_IN = "Sign in again";
export const PULL_BIND = "Open the bid to bind the folder";
export const PULL_NONE = "No Pull is recorded for {bid}.";
export const PULL_UPDATED = "Last confirmed update {when}.";
export const PULL_OTHER_BID =
  "That transfer belongs to {bid}. Switch back to that bid to see it. This screen is a different bid.";

const MEMORY_KEY = "luxon.pull.operation.v1";

function fill(template, vars) {
  return tr(template).replace(/\{(bid|source|n|ok|bad|when)\}/g, (_, key) => String(vars[key] ?? ""));
}

export function sourceLabel(items) {
  const names = (Array.isArray(items) ? items : [])
    .map((it) => String(it?.name || it?.id || "").trim())
    .filter(Boolean);
  if (!names.length) return "the selected SharePoint files";
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 3).join(", ")} +${names.length - 3}`;
}

export function bidLabel(prefix) {
  const clean = String(prefix || "").trim();
  if (!clean) return "this bid";
  const parts = clean.split("/").filter(Boolean);
  return parts.length ? parts[parts.length - 1] : clean;
}

export function pullWorkingLine(prefix, items) {
  return fill(PULL_WORKING, { bid: bidLabel(prefix), source: sourceLabel(items) });
}

export function pullOtherBidLine(prefix) {
  return fill(PULL_OTHER_BID, { bid: bidLabel(prefix) });
}

function namesOf(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((row) => String(row?.name || row?.id || "").trim())
    .filter(Boolean)
    .slice(0, 8)
    .join(", ");
}

/** Name an in-flight 409 and when the lease frees. The running lease stays. */
export function pullConflictLine(err) {
  const msg = String(err?.message || "");
  if (/frees when that Pull finishes/i.test(msg)) return msg;
  const when = String(err?.operation?.updated_at || "").trim();
  const line = tr(PULL_RUNNING_RETRY);
  if (!when) return line;
  return `${line} ${fill(PULL_UPDATED, { when })}`;
}

/**
 * @param {object|null|undefined} op
 * @param {{ prefix?: string, items?: object[] }} [fallback]
 */
export function pullOperationLine(op, fallback = {}) {
  const dest = String(op?.destination || fallback.prefix || "").trim();
  const bid = bidLabel(dest);
  const source = namesOf(op?.source) || sourceLabel(fallback.items);
  const state = String(op?.state || "").trim();
  const ok = namesOf(op?.transferred);
  const bad = namesOf(op?.failed);
  const n = Array.isArray(op?.transferred) ? op.transferred.length : 0;
  const support = supportIdBit(op?.support_id);
  const when = String(op?.updated_at || "").trim();
  const updated = when ? ` ${fill(PULL_UPDATED, { when })}` : "";
  if (state === "running" || state === "accepted") {
    return fill(PULL_ACCEPTED, { bid, source }) + updated + support;
  }
  if (state === "unknown") return fill(PULL_UNKNOWN, { bid, source }) + updated + support;
  const unread = namesOf(op?.unread);
  const outside = namesOf(op?.unsupported);
  if (state === "partial" && !bad && unread) {
    return fill(PULL_UNREAD, { bid, source, ok: ok || "0", bad: unread }) + updated + support;
  }
  if (state === "partial" && !bad && outside) {
    return fill(PULL_OUTSIDE, { bid, source, ok: ok || "0", bad: outside }) + updated + support;
  }
  if (state === "partial") return fill(PULL_PARTIAL, { bid, source, ok: ok || "0", bad: bad || "0" }) + updated + support;
  if (state === "failed") return fill(PULL_FAILED, { bid, source, bad: bad || "the transfer" }) + updated + support;
  if (state === "completed") return fill(PULL_DONE, { bid, source, n }) + updated + support;
  if (state === "none") return fill(PULL_NONE, { bid });
  return fill(PULL_UNKNOWN, { bid, source }) + updated + support;
}

export function isUncertainTransport(err) {
  if (!err || err.code) return false;
  const name = String(err.name || "");
  const msg = String(err.message || err || "");
  return (
    name === "TypeError" ||
    name === "SyntaxError" ||
    name === "AbortError" ||
    /failed to fetch|network|abort|timeout|timed out|connection/i.test(msg)
  );
}

function memoryMap() {
  try {
    const raw = sessionStorage.getItem(MEMORY_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || parsed.epoch !== currentAuthEpoch()) return {};
    return parsed.byPrefix && typeof parsed.byPrefix === "object" ? parsed.byPrefix : {};
  } catch {
    return {};
  }
}

export function rememberPullOperation(prefix, op) {
  const dest = String(prefix || op?.destination || "").trim();
  if (!dest || !op) return;
  try {
    const byPrefix = memoryMap();
    byPrefix[dest] = op;
    sessionStorage.setItem(MEMORY_KEY, JSON.stringify({ epoch: currentAuthEpoch(), byPrefix }));
  } catch {
    /* private mode */
  }
}

export function recallPullOperation(prefix) {
  const dest = String(prefix || "").trim();
  if (!dest) return null;
  const row = memoryMap()[dest];
  return row && typeof row === "object" ? row : null;
}

const PROCESS_RECEIPT_RE =
  /Process ticket|Approve on Platform Command writes live|Process when ready|Request reprocess starts a dry|Next: Upload & Process/;

function processReceiptOwns(text) {
  return PROCESS_RECEIPT_RE.test(String(text || ""));
}

export function paintPullFiles(doc, op, opts = {}) {
  if (!doc?.querySelector) return null;
  const status =
    doc.querySelector("#bid_panel .bid-sp-status") || doc.querySelector(".bid-sp-status");
  const host = status?.parentElement || doc.getElementById("bid_panel");
  if (!host) return null;
  let list = host.querySelector("[data-pull-files]");
  if (!list) {
    list = doc.createElement("ul");
    list.setAttribute("data-pull-files", "1");
    status?.insertAdjacentElement("afterend", list) || host.appendChild(list);
  }
  const dest = String(op?.destination || "").trim();
  list.setAttribute("data-pull-destination", dest);
  list.replaceChildren();
  paintPullReceiptGroups(list, op);
  // A Process receipt already on this bid stays. Pull complete is not Process.
  if (status && opts.status !== false && !processReceiptOwns(status.textContent)) {
    status.textContent = pullOperationLine(op);
  }
  return list;
}

function publishTransferred(op) {
  const rows = Array.isArray(op?.transferred) ? op.transferred : [];
  if (!rows.length || op._published) return;
  op._published = true;
  import("./event_bus.js")
    .then(({ publish }) => {
      for (const row of rows) {
        publish("ingest:row_added", {
          source: "sharepoint",
          rowId: `sp:${row.id || row.name || "file"}`,
          filename: String(row.name || ""),
          provenance: {
            source: "sharepoint",
            transfer: "server",
            itemId: String(row.id || ""),
            name: String(row.name || ""),
          },
        });
      }
      publish("workspace:files_pulled", { count: rows.length, source: "sharepoint" });
    })
    .catch(() => {
      /* listing still paints from the operation record */
    });
}

export async function readPullOperation(prefix, hooks = {}) {
  const dest = owningBidApiPrefix(prefix);
  // Bare roots / _legacy umbrellas are not bids — the route 422's on them.
  if (!dest || !isBidBoundPrefix(dest)) return null;
  const auth = await (hooks.resolveAuth || resolveGatewayAuth)();
  if (!auth?.configured || !auth.authorization) return recallPullOperation(dest);
  const doFetch = hooks.fetchImpl || fetch;
  const path = `/v1/bids/${encodeURIComponent(dest).replace(/%2F/g, "/")}/sharepoint/operation`;
  const url = hooks.gatewayUrl ? hooks.gatewayUrl(path) : gatewayUrl(path);
  try {
    const response = await doFetch(url, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!response?.ok) return recallPullOperation(dest);
    const body = await response.json();
    if (!body || typeof body !== "object") return recallPullOperation(dest);
    if (String(body.destination || dest) !== dest) return recallPullOperation(dest);
    rememberPullOperation(dest, body);
    return body;
  } catch {
    return recallPullOperation(dest);
  }
}

/**
 * Lost response: poll until the bid record leaves running/unknown.
 * Simulated network stops at fetchImpl; this does not call Graph.
 * @param {{ prefix: string, items?: object[], fetchImpl?: Function, resolveAuth?: Function, doc?: Document, rounds?: number, wait?: Function }} opts
 */
export async function reconcilePullOperation(opts) {
  const prefix = owningBidApiPrefix(opts?.prefix);
  const doc = opts?.doc;
  const rounds = Number.isFinite(opts?.rounds) ? opts.rounds : 8;
  const wait = opts?.wait || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let latest = recallPullOperation(prefix) || {
    state: "unknown",
    destination: prefix,
    source: (opts?.items || []).map((it) => ({ id: it.id, name: it.name, kind: it.kind })),
  };
  rememberPullOperation(prefix, latest);
  if (doc) paintPullFiles(doc, latest);
  for (let i = 0; i < rounds; i += 1) {
    const row = await readPullOperation(prefix, opts);
    if (row && String(row.destination || prefix) === prefix) latest = row;
    const state = String(latest?.state || "");
    if (state === "completed" || state === "partial" || state === "failed") {
      if (state !== "failed") publishTransferred(latest);
      rememberPullOperation(prefix, latest);
      if (doc) paintPullFiles(doc, latest);
      return latest;
    }
    if (i < rounds - 1) await wait(250);
  }
  latest = { ...latest, state: latest.state === "running" ? "running" : "unknown", destination: prefix };
  rememberPullOperation(prefix, latest);
  if (doc) paintPullFiles(doc, latest);
  return latest;
}

let _restored = false;

export function resetPullOperationClientForTests() {
  _restored = false;
  try {
    sessionStorage.removeItem(MEMORY_KEY);
  } catch {
    /* private mode */
  }
}

/** Reload and bid switch paint only that bid's Pull. */
export function installPullOperationRestore(doc) {
  if (_restored || !doc) return;
  _restored = true;
  let generation = 0;
  const paint = (prefix) => {
    const requestGeneration = ++generation;
    const dest = owningBidApiPrefix(prefix);
    const remembered = recallPullOperation(dest);
    if (remembered) paintPullFiles(doc, remembered);
    else {
      const list = doc.querySelector("[data-pull-files]");
      list?.setAttribute("data-pull-destination", dest);
      list?.replaceChildren();
    }
    void readPullOperation(dest).then((row) => {
      if (requestGeneration !== generation || !row || String(row.destination || dest) !== dest) return;
      const current = String(doc.querySelector("[data-pull-files]")?.getAttribute("data-pull-destination") || "");
      if (current && current !== dest) return;
      paintPullFiles(doc, row);
    });
  };
  try {
    import("./event_bus.js").then(({ subscribe }) => {
      subscribe("bid:context_changed", (payload) => {
        paint(payload?.keyPrefix || payload?.prefix || "");
      });
    });
  } catch {
    /* bus optional */
  }
  paint("");
}

const UNREAD_ERRORS = new Set(["depth_capped", "file_cap", "id_not_read"]);
const FENCE_SKIP = "outside the bound folders";

/** Same accounts as the gateway walk. A cap or a fence is not a failed transfer. */
export function pullRowAccount(row) {
  if (!row || typeof row !== "object") return "ignored";
  const code = String(row.error || row.pullError || "").trim();
  const account = String(row.account || row.pullAccount || "").trim();
  if (account === "unread" || UNREAD_ERRORS.has(code)) return "unread";
  if (account === "unsupported" || String(row.skipped || "").trim() === "fence" || code === FENCE_SKIP) {
    return "unsupported";
  }
  if (row.ok === false || row.pullError || account === "failed") return "failed";
  return "transferred";
}

function namedPullRow(row) {
  return {
    id: String(row.id || ""),
    name: String(row.name || row.id || ""),
    error: String(row.error || row.pullError || ""),
    spacesKey: String(row.spacesKey || row.key || ""),
  };
}

export function partitionPullResults(results) {
  const transferred = [];
  const failed = [];
  const unread = [];
  const unsupported = [];
  for (const row of Array.isArray(results) ? results : []) {
    if (!row || typeof row !== "object") continue;
    const named = namedPullRow(row);
    const account = pullRowAccount(row);
    if (account === "unread") unread.push(named);
    else if (account === "unsupported") unsupported.push(named);
    else if (account === "failed") failed.push(named);
    else transferred.push(named);
  }
  return { transferred, failed, unread, unsupported };
}

function listed(op, key, fallback) {
  if (op && typeof op === "object" && Array.isArray(op[key])) return op[key];
  return fallback;
}

/** Server operation lists win when present. Otherwise the result rows are split. */
export function pullOutcomeLists(body, results) {
  const split = partitionPullResults(Array.isArray(results) ? results : body?.results);
  const op = body?.operation;
  const transferred = listed(op, "transferred", split.transferred);
  return {
    transferred: transferred.length ? transferred : split.transferred,
    failed: listed(op, "failed", split.failed),
    unread: listed(op, "unread", split.unread),
    unsupported: listed(op, "unsupported", split.unsupported),
  };
}

/** Nothing stored is a failure only when a real denial exists, or nothing was accounted. */
export function zeroLandedIsFailure(lists) {
  const landed = Array.isArray(lists?.transferred) ? lists.transferred.length : 0;
  const hard = Array.isArray(lists?.failed) ? lists.failed.length : 0;
  const held = (lists?.unread?.length || 0) + (lists?.unsupported?.length || 0);
  if (landed > 0) return false;
  if (hard > 0) return true;
  if (held > 0) return false;
  return true;
}

export function operationFromResults(prefix, items, results, supportId = "") {
  const split = partitionPullResults(results);
  const held = split.unread.length + split.unsupported.length;
  const state = split.transferred.length
    ? split.failed.length || held
      ? "partial"
      : "completed"
    : split.failed.length || !held
      ? "failed"
      : "partial";
  const brief = (rows) => rows.map((row) => ({ id: row.id, name: row.name, error: row.error }));
  return {
    state,
    destination: String(prefix || ""),
    source: (Array.isArray(items) ? items : []).map((it) => ({
      id: String(it?.id || ""),
      name: String(it?.name || ""),
      kind: String(it?.kind || ""),
    })),
    transferred: split.transferred.map((row) => ({ id: row.id, name: row.name, spacesKey: row.spacesKey })),
    failed: brief(split.failed),
    unread: brief(split.unread),
    unsupported: brief(split.unsupported),
    support_id: String(supportId || ""),
    accepted: state !== "failed",
  };
}
