/**
 * Employee Graph assertion for Bind · Pull · Return.
 *
 * The gateway must call Microsoft as the signed-in account, not the
 * gateway app. This header carries the delegated Graph token already
 * used by the picker. Never log the token.
 */

import { getAccessToken } from "./auth.js";
import { DELEGATED_GRAPH_SCOPES } from "./workspace/delegated_graph_provider.js";

export const GRAPH_ASSERTION_HEADER = "X-Luxon-Graph-Assertion";

export const DELEGATED_GRAPH_WRITE_SCOPES = Object.freeze([
  "User.Read",
  "Sites.Read.All",
  "Files.ReadWrite.All",
]);

export async function graphAssertionHeaders(hooks = {}) {
  const get = hooks.getAccessToken || getAccessToken;
  const scopes = hooks.write
    ? [...DELEGATED_GRAPH_WRITE_SCOPES]
    : [...DELEGATED_GRAPH_SCOPES];
  try {
    const token = await get(scopes);
    const value = String(token || "").trim();
    if (!value) return {};
    return { [GRAPH_ASSERTION_HEADER]: value };
  } catch {
    return {};
  }
}
