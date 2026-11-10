/** Record one retained connection on the Decision Space entry. It does not approve it. */
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { keyForRetryableWrite, settleRetryableWrite, withIdempotencyKey } from "./idempotency_header.js";
import { tr } from "./i18n.js";
import { ownerPrefix } from "./bid_prefix.js";

export async function selectPrototypingCandidate({ prefix, entryId, candidateId }, transport) {
  const path = `/v1/decision-space/entries/${encodeURIComponent(entryId)}?prefix=${encodeURIComponent(ownerPrefix(prefix))}`;
  const body = {
    payload: { prototyping_selection: { candidate_id: candidateId } },
    note: "connection candidate",
  };
  if (transport) return transport(path, body);
  const { gatewayUrl, authorization } = await resolveGatewayAuth();
  if (!gatewayUrl || !authorization) throw new Error(tr("Sign in to select a connection."));
  const fingerprint = `ps-select:${prefix}:${entryId}:${candidateId}`;
  const key = keyForRetryableWrite(fingerprint, `ps-select:${prefix}:${entryId}`);
  const response = await fetchWithDeadline(`${gatewayUrl.replace(/\/$/, "")}${path}`, {
    method: "PATCH",
    headers: withIdempotencyKey({
      Authorization: authorization,
      "Content-Type": "application/json",
    }, key),
    body: JSON.stringify(body),
  }, 15000);
  settleRetryableWrite(fingerprint, response.status);
  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  if (!response.ok) {
    throw new Error(typeof data.detail === "string"
      ? data.detail
      : tr("The connection was not selected. Choose a retained candidate, then validate it in Decision Space."));
  }
  return data;
}
