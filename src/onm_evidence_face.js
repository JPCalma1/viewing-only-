/**
 * ONM empty is an evidence state, not a bare zero.
 * Project-library families stay labelled reuse.
 */

export function onmEvidenceText(evidence) {
  if (!evidence || typeof evidence !== "object") return "";
  const line = String(evidence.line || "").trim();
  const state = String(evidence.state || "").trim().replaceAll("_", " ");
  if (line && state) return `${state}. ${line}`;
  return line || state;
}

/**
 * @param {HTMLElement} host
 * @param {object|null} evidence
 * @param {object[]|null} reuse
 */
export function paintOnmEvidence(host, evidence, reuse) {
  if (!host) return;
  const prev = host.querySelector("[data-onm-evidence]");
  if (prev) prev.remove();
  const text = onmEvidenceText(evidence);
  const reuseCount = Array.isArray(reuse) ? reuse.length : 0;
  if (!text && !reuseCount) return;
  const node = document.createElement("p");
  node.className = "luxon-onm-evidence";
  node.dataset.onmEvidence = String(evidence?.state || (reuseCount ? "reuse" : ""));
  const bits = [];
  if (text) bits.push(text);
  if (reuseCount) {
    bits.push(
      `Project library has ${reuseCount} famil${reuseCount === 1 ? "y" : "ies"} — not this bid's extraction.`,
    );
  }
  node.textContent = bits.join(" ");
  host.prepend(node);
}
