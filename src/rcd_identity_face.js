/**
 * "Which bid and which evidence produced this?" on the RCD¹ panel.
 * Server lines stay as the server wrote them. Fixed chrome is translated.
 */

import { tr } from "./i18n.js";

export function rcdIdentityText(rcd) {
  if (!rcd || typeof rcd !== "object") return "";
  const evidence = rcd.evidence && typeof rcd.evidence === "object" ? rcd.evidence : null;
  if (evidence?.state === "needs_selection") return String(evidence.line || "");
  const prefix = String(rcd.keyPrefix || "").trim();
  if (!prefix && !evidence?.line) return "";
  const bits = [];
  if (prefix) bits.push(prefix);
  const snapshot = String(rcd.snapshot || "").trim();
  if (snapshot) bits.push(`snapshot ${snapshot}`);
  const asOf = String(rcd.asOf || rcd.version || "").trim();
  if (asOf) bits.push(`as of ${asOf}`);
  const binding = String(rcd.revisionBinding || "").trim();
  if (binding === "latest_extraction") bits.push("latest extraction on this bid");
  if (binding === "snapshot_record") bits.push("recorded in this snapshot");
  if (binding === "snapshot_unscoped") bits.push("snapshot has no bid-scoped RCD¹");
  const sources = Array.isArray(evidence?.sources) ? evidence.sources.filter(Boolean) : [];
  if (!sources.length && Array.isArray(rcd.paramRows)) {
    for (const row of rcd.paramRows) {
      const name = String(row?.source_ref || "").trim();
      if (name && !sources.includes(name)) sources.push(name);
    }
  }
  if (sources.length) bits.push(`source ${sources.slice(0, 4).join(", ")}`);
  if (evidence?.state) bits.push(evidence.state.replaceAll("_", " "));
  return bits.join(" · ");
}

/**
 * @param {HTMLElement} host
 * @param {object|null} rcd
 * @param {(tag: string, opts?: object) => HTMLElement} el
 */
export function appendRcdBidContext(host, rcd, el) {
  if (!host || typeof el !== "function") return null;
  const text = rcdIdentityText(rcd);
  const evidence = rcd?.evidence && typeof rcd.evidence === "object" ? rcd.evidence : null;
  if (!text && !evidence?.line) return null;
  const node = el("p", { cls: "rcd-bid-context", text: text || String(evidence?.line || "") });
  node.dataset.rcdBidContext = "1";
  if (evidence?.state) node.dataset.rcdEvidence = evidence.state;
  if (rcd?.keyPrefix) node.dataset.rcdKeyPrefix = String(rcd.keyPrefix);
  if (evidence?.line && evidence.line !== text) {
    const why = el("p", { cls: "rcd-evidence-line", text: String(evidence.line) });
    why.dataset.rcdEvidenceLine = "1";
    host.appendChild(node);
    host.appendChild(why);
    return node;
  }
  host.appendChild(node);
  if (evidence?.origin === "project_package") {
    host.appendChild(
      el("p", {
        cls: "rcd-evidence-line",
        text: tr("Project library — not this bid's extraction."),
      }),
    );
  }
  return node;
}
