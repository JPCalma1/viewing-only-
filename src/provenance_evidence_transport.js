/** Read recorded provenance through the existing authorized gateway doors. */
import { bidScopedFetch } from "./bid_scoped_fetch.js";
import { parseBidPrefixForViewer } from "./versions_bid_helpers.js";
import { getSpacesPublicBase } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";

function stillCurrent(options) {
  if (options.isCurrent && !options.isCurrent()) throw new Error("The review changed. Open evidence from the current review.");
}

function scope(pin) {
  const prefix = String(pin?.prefix || pin?.key_prefix || "");
  const parsed = parseBidPrefixForViewer(prefix);
  if (!parsed?.project || !parsed.bid || parsed.bid === "_legacy" || /(?:^|\/)\.\.?($|\/)|[\\?#]/.test(prefix)) {
    throw new Error("A named project and bid are required. Open Versions for that bid.");
  }
  return { prefix, project: encodeURIComponent(parsed.project), bid: encodeURIComponent(parsed.bid) };
}

async function checkedResponse(path, pin, options, init = {}) {
  stillCurrent(options);
  const response = await bidScopedFetch(path, { method: "GET", ...init }, () => options.getCurrentPrefix?.() || pin.prefix);
  stillCurrent(options);
  if (!response.ok) {
    const fixes = {
      401: "Sign in with the account that can read this project.",
      403: "This evidence is not available to your project role or is not in Outputs. Open Outputs to inspect accessible files.",
      404: "This evidence is unavailable. Refresh the review or open Outputs.",
      503: "The evidence store could not confirm this read. Retry the evidence read.",
    };
    throw new Error(fixes[response.status] || `Evidence read failed (HTTP ${response.status}). Retry the evidence read.`);
  }
  return response;
}

export async function readMcpReceipt({ receipt_id, pin }, options = {}) {
  const selected = scope(pin);
  const id = String(receipt_id || "");
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error("No valid MCP receipt is recorded for this result.");
  const response = await checkedResponse(`/v1/mcp/receipts/${id}?prefix=${encodeURIComponent(selected.prefix)}`, selected, options);
  const receipt = await response.json();
  stillCurrent(options);
  if (receipt.invocation_id !== id || receipt.key_prefix !== selected.prefix ||
      ["run", "instance_id"].some((key) => pin?.[key] && receipt[key] !== pin[key]) ||
      ["case_id", "entry_id"].some((key) => pin?.[key] && receipt[key] && receipt[key] !== pin[key])) {
    throw new Error("The MCP receipt does not belong to this exact review. Refresh Versions for the named run.");
  }
  return receipt;
}

export async function openRecordedEvidence({ kind, spaces_key, sha256, pin }, options = {}) {
  const selected = scope(pin);
  const key = String(spaces_key || "");
  if (!key.startsWith(selected.prefix + "/") || /(?:^|\/)\.\.?($|\/)|[\\?#]/.test(key)) {
    throw new Error("This file is outside the selected bid. Open Outputs for this bid.");
  }
  const path = `/v1/projects/${selected.project}/bids/${selected.bid}/drawer/file?key=${encodeURIComponent(key)}&prefix=${encodeURIComponent(selected.prefix)}`;
  let response;
  if (kind === "source") {
    // Authored uploads use Files' existing key-scoped signer, not the output index.
    const signed = await checkedResponse("/v1/downloads/sign", selected, options, {
      method: "POST", body: JSON.stringify({key, max_ttl_seconds: 60}),
    });
    const target = await signed.json();
    stillCurrent(options);
    const url = new URL(String(target.url || ""));
    const configured = new URL(getSpacesPublicBase());
    const local = typeof location !== "undefined" && url.origin === location.origin;
    if (target.key !== key || url.username || url.password ||
        !(url.protocol === "https:" || (local && url.protocol === "http:")) ||
        !(local || url.origin === configured.origin || url.hostname.endsWith(".digitaloceanspaces.com"))) {
      throw new Error("The signed source target does not match the recorded file. Open Files to inspect it.");
    }
    // Never forward the gateway bearer to Spaces or persist this short-lived URL.
    response = await fetchWithDeadline(url, {method:"GET",cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
    stillCurrent(options);
    if (!response.ok) throw new Error("The source bytes could not be read. Retry or open Files.");
  } else response = await checkedResponse(path, selected, options);
  const blob = await response.blob();
  stillCurrent(options);
  if (sha256) {
    if (!/^[a-f0-9]{64}$/i.test(String(sha256)) || !globalThis.crypto?.subtle) throw new Error("The recorded file hash cannot be verified here. Open Outputs to inspect it.");
    const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
    const actual = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    stillCurrent(options);
    if (actual !== String(sha256).toLowerCase()) throw new Error("These bytes differ from the recorded evidence hash. The historical record is unchanged; inspect the revision in Outputs.");
  }
  stillCurrent(options);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = key.split("/").pop();
  document.body.append(anchor);
  try { anchor.click(); } finally { anchor.remove(); URL.revokeObjectURL(url); }
  return { spaces_key: key, hash_verified: Boolean(sha256) };
}
