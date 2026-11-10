/**
 * Shared vacant-chrome renderer for the EA panel — always carries a pathway.
 * Extracted so the frozen ea_panel.js can shrink instead of grow.
 */

import { pathwayButton } from "./pathway_button.js";
import { appendStoppedMe } from "./stopped_me.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

/** Purpose lines so Governance tabs don't look identical when empty (Feedback 5.0). */
const PURPOSE_BY_HINT = {
  "No routing anchors or proposed routes in this publish.":
    "Routing — MEPF connection points and proposed routes between scenes.",
  "No scenes or support groups in this publish.":
    "Scenes & Groups — published scene tree and support-structure groups.",
  "No L1/L2/L3 build-layer rows in this publish.":
    "Build Layers — L1/L2/L3 layer rows from this publish.",
};

/**
 * @param {HTMLElement} host
 * @param {string} [reason]
 * @param {string} [hint]
 * @param {(reason: string) => string} [describeReason]
 */
export function renderEaEmpty(host, reason, hint, describeReason) {
  host.innerHTML = "";
  const wrap = el("div", { cls: "ea-empty" });
  const purpose = PURPOSE_BY_HINT[String(hint || "").trim()];
  if (purpose) {
    wrap.appendChild(el("div", { cls: "ea-empty-purpose", text: purpose }));
  }
  wrap.appendChild(el("strong", { text: hint || "Nothing to show yet" }));
  const described =
    typeof describeReason === "function" ? describeReason(reason || "") : "";
  if (described) {
    wrap.appendChild(el("div", { cls: "ea-empty-reason", text: `(${described})` }));
  }
  const r = String(reason || "").toLowerCase();
  if (/401|403|unauthorized|forbidden|not configured|gateway/.test(r)) {
    wrap.appendChild(pathwayButton("Open Chat settings →", { id: "chat" }));
  } else {
    wrap.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
    wrap.appendChild(
      pathwayButton("Do this: Create draft in Withdraw → Approve", { id: "withdraw" }, {
        next: true,
        primary: true,
      }),
    );
  }
  // The honest empty asks one question back — aggregate, no name (FRICTION_EVIDENCE.md v3).
  appendStoppedMe(wrap, { face: `ea_empty_${String(hint || "none").trim().toLowerCase().slice(0, 24)}`, panel: "ea" });
  host.appendChild(wrap);
}

// D3 · correction speed rides through this small leaf so the frozen ea_panel.js adds no import line.
export { mountCorrectionSpeed } from "./ea_correction_speed.js";
