/** Evidence-backed deterministic bottleneck rail for Production Command. */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.style) node.style.cssText = opts.style;
  return node;
}

/** @param {HTMLElement} host @param {Array<object>} risks */
export function renderProductionCommandRisks(host, risks) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.productionCommandRisks = "1";
  host.appendChild(
    el("div", { cls: "po-odoo-head", text: tr("Risk Engine — bottlenecks and actions") }),
  );
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      text: tr(
        "Deterministic gates first. AI may explain this evidence; it cannot declare a gate green.",
      ),
    }),
  );

  const list = Array.isArray(risks) ? risks : [];
  if (!list.length) {
    host.appendChild(
      el("div", {
        cls: "vlink-why",
        text: tr("No evidence-backed bottleneck is visible on the active bid."),
      }),
    );
    return;
  }

  for (const risk of list) {
    const card = el("div", {
      cls: "production-command-risk",
      style:
        "padding:9px 0;border-bottom:1px solid var(--lux-border,#30343c);font-size:var(--lux-fs-xs, 0.8rem)",
    });
    card.dataset.riskId = String(risk?.id || "");
    card.dataset.riskPriority = String(risk?.priority || "p2");
    const title = el("div", {
      style: "display:flex;align-items:center;justify-content:space-between;gap:8px",
    });
    title.append(
      el("strong", { text: tr(String(risk?.title || "Bottleneck")) }),
      el("span", {
        text: String(risk?.priority || "p2").toUpperCase(),
        style:
          "padding:2px 6px;border:1px solid var(--lux-border,#30343c);border-radius:999px;" +
          "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-act,#e95c5c)",
      }),
    );
    card.append(
      title,
      el("div", {
        text: `${tr("Evidence")}: ${String(risk?.evidence || "—")}`,
        style: "color:var(--lux-text-muted,#9aa1ad);margin-top:4px",
      }),
      el("div", {
        text: `${tr("Recommended action")}: ${tr(String(risk?.recommendation || "—"))}`,
        style: "margin-top:4px",
      }),
    );
    if (risk?.panelId) {
      card.appendChild(
        pathwayButton(tr("Do recommended action →"), { id: String(risk.panelId) }),
      );
    }
    host.appendChild(card);
  }
}
