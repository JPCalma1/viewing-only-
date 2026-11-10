import { fetchWithDeadline } from "./fetch_deadline.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { tr } from "./i18n.js";

export async function fetchArcEvidence(opts = {}) {
  const auth = await (opts.resolveGatewayAuth || resolveGatewayAuth)();
  if (!auth?.authorization) return null;
  try {
    const response = await (opts.fetch || fetchWithDeadline)((opts.gatewayUrl || gatewayUrl)("/readyz"), {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!response?.ok) return null;
    const body = await response.json();
    const line = body?.arc_evidence;
    return typeof line === "string" && line.startsWith("Arc evidence:") ? line : null;
  } catch {
    return null;
  }
}

export function arcEvidenceText(line) {
  return typeof line === "string" && line.startsWith("Arc evidence:")
    ? line
    : tr("Arc evidence: not available");
}

export async function paintArcEvidence(node, opts = {}) {
  if (node) node.textContent = arcEvidenceText(await fetchArcEvidence(opts));
}
