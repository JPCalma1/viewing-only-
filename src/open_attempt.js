/**
 * Client Open observation. A click stores an attempt. Usable content is a
 * later report. Failure here does not stop Open. This is not a server fact
 * and it does not start Pull or Process.
 */
import { isProcessableBidPrefix } from "./bid_prefix.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { resolveGatewayAuth } from "./gateway_settings.js";

const STORAGE = "luxon-open-attempt";

function manifestKeyFromHref(href) {
  try {
    const url = new URL(String(href || ""), "https://www.mdcc.online");
    const raw = url.searchParams.get("manifest") || "";
    const path = decodeURIComponent(raw.split("?")[0]);
    const marker = "/_manifests/";
    const at = path.indexOf(marker);
    if (at < 0) return "";
    const root = path.search(/(?:^|\/)(?:luxon|luxon-bids)\//);
    if (root < 0) return "";
    return path.slice(root).replace(/^\/+/, "");
  } catch {
    return "";
  }
}

function prefixOf(manifestKey) {
  const key = String(manifestKey || "");
  const dryrun = key.indexOf("/_dryrun/");
  if (dryrun > 0) return key.slice(0, dryrun);
  const at = key.indexOf("/_manifests/");
  return at > 0 ? key.slice(0, at) : "";
}

function readRecord() {
  try {
    const raw = sessionStorage.getItem(STORAGE);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && parsed.id && parsed.manifestKey ? parsed : null;
  } catch {
    return null;
  }
}

function writeRecord(record) {
  try {
    sessionStorage.setItem(STORAGE, JSON.stringify(record));
  } catch {
    /* private mode still Opens */
  }
}

const settled = new Set();

function abandonRecord(record) {
  if (!record || !record.id || settled.has(record.id)) return;
  settled.add(record.id);
  void postOpenReport({
    phase: "outcome",
    content: "abandoned",
    artifacts_usable: false,
    attempt_id: record.id,
    manifest_key: record.manifestKey,
    started_at: record.started || "",
  });
}

export function beginOpenAttempt(href) {
  const manifestKey = manifestKeyFromHref(href);
  if (!manifestKey) return "";
  const previous = readRecord();
  if (previous && previous.manifestKey) abandonRecord(previous);
  const id = `open_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  writeRecord({ id, manifestKey, started: new Date().toISOString() });
  void postOpenReport({ phase: "start", attempt_id: id, manifest_key: manifestKey });
  return id;
}

export function hrefWithOpenAttempt(href, attemptId) {
  const id = String(attemptId || "").trim();
  if (!id) return String(href || "");
  try {
    const url = new URL(String(href), "https://www.mdcc.online");
    url.searchParams.set("open_attempt", id);
    return url.toString();
  } catch {
    return String(href || "");
  }
}

export function rememberOpenAttemptFromLocation(href) {
  if (readRecord()) return;
  try {
    const url = new URL(String(href || ""), "https://www.mdcc.online");
    const id = String(url.searchParams.get("open_attempt") || "").trim();
    const manifestKey = manifestKeyFromHref(href);
    if (id && manifestKey) writeRecord({ id, manifestKey, started: "" });
  } catch {
    /* reload without the query stays unmeasured */
  }
}

/**
 * Settle the stored attempt when this page's manifest is that attempt.
 * A dashboard URL, or another bid's canvas, does not take the result.
 * Empty geometry is not document content.
 * @param {"ready"|"failed"|"empty"|string} state
 */
export function noteGeometryState(state) {
  const href = typeof location !== "undefined" ? location.href : "";
  rememberOpenAttemptFromLocation(href);
  const record = readRecord();
  if (!record || settled.has(record.id)) return;
  const here = manifestKeyFromHref(href);
  if (!here || here !== record.manifestKey) return;
  // No geometry says nothing about document content still loading. Leave this
  // attempt pending; a rendered document or an explicit failure can settle it.
  if (state === "empty") return;
  const content = state === "ready" || state === "failed" ? "geometry" : "";
  if (!content) return;
  settled.add(record.id);
  void postOpenReport({
    phase: "outcome",
    content,
    artifacts_usable: state !== "failed",
    attempt_id: record.id,
    manifest_key: record.manifestKey,
    started_at: record.started || "",
    absent: state === "failed" ? ["geometry"] : [],
  });
  // §28 R1 — an Open that settled with no usable content reports itself,
  // so the loop is seen before a person is asked to Open again.
  if (state === "failed") {
    try {
      void import("./viewer_failures.js").then((m) =>
        m.reportViewerFailure({
          surface: "open_loop",
          reason: "the Open ended without usable content",
          bid: record.manifestKey ? record.manifestKey.split("/_manifests/")[0] : "",
        }),
      );
    } catch {
      /* the report never disturbs Open */
    }
  }
  clearRecord();
}

/**
 * Named documents on the attempt already stored for this page.
 * An empty list does not post a success. Does not start Open.
 * @param {string[]} names
 */
export function noteUsableDocuments(names, context = null) {
  const href = typeof location !== "undefined" ? location.href : "";
  rememberOpenAttemptFromLocation(href);
  const record = readRecord();
  if (!record || settled.has(record.id)) return;
  if (context && (context.manifestKey !== record.manifestKey || context.attemptId !== record.id)) return;
  const here = manifestKeyFromHref(href);
  if (!here || here !== record.manifestKey) return;
  const documents = (Array.isArray(names) ? names : [])
    .map((name) => String(name || "").trim())
    .filter((name) => name && !name.includes("://") && !name.includes("?") && !name.includes(".."))
    .slice(0, 8);
  if (!documents.length) return;
  settled.add(record.id);
  void postOpenReport({
    phase: "outcome",
    content: "document",
    artifacts_usable: true,
    documents,
    attempt_id: record.id,
    manifest_key: record.manifestKey,
    started_at: record.started || "",
    absent: [],
  });
  clearRecord();
}

function clearRecord() {
  try {
    sessionStorage.removeItem(STORAGE);
  } catch {
    /* the duplicate outcome collapses on the server */
  }
}

/**
 * Named missing pieces on the attempt already stored for this page.
 * Does nothing when no attempt is waiting. Does not start Open.
 * @param {string[]} absent
 */
export function noteMissingArtifacts(absent) {
  const href = typeof location !== "undefined" ? location.href : "";
  rememberOpenAttemptFromLocation(href);
  const record = readRecord();
  if (!record || settled.has(record.id)) return;
  const here = manifestKeyFromHref(href);
  if (!here || here !== record.manifestKey) return;
  const names = (Array.isArray(absent) ? absent : []).map((name) => String(name || "").trim()).filter(Boolean).slice(0, 8);
  settled.add(record.id);
  void postOpenReport({
    phase: "outcome",
    content: names.length ? "absent" : "abandoned",
    artifacts_usable: false,
    absent: names,
    attempt_id: record.id,
    manifest_key: record.manifestKey,
    started_at: record.started || "",
  });
  try {
    sessionStorage.removeItem(STORAGE);
  } catch {
    /* observation must not block Open */
  }
}

async function postOpenReport(fields) {
  const manifestKey = String(fields.manifest_key || "");
  const prefix = prefixOf(manifestKey);
  // A 2-segment flat-run prefix (luxon/20260502T074918Z) is not a bid the
  // reliability ledger can hold — posting it only earns a 400.
  if (!prefix || !isProcessableBidPrefix(prefix)) return;
  try {
    const auth = await resolveGatewayAuth();
    if (!auth || !auth.configured || !auth.gatewayUrl || !auth.authorization) return;
    await fetchWithDeadline(`${auth.gatewayUrl}/v1/reliability/open?prefix=${encodeURIComponent(prefix)}`, {
      method: "POST",
      keepalive: true,
      headers: {
        Authorization: auth.authorization,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        phase: fields.phase,
        attempt_id: fields.attempt_id,
        manifest_key: manifestKey,
        content: fields.content || "",
        artifacts_usable: fields.artifacts_usable === true,
        evidence_level: "client",
        started_at: fields.started_at || "",
        absent: Array.isArray(fields.absent) ? fields.absent : [],
        documents: Array.isArray(fields.documents) ? fields.documents : [],
        release: "",
      }),
    });
  } catch {
    /* observation must not block Open */
  }
}
