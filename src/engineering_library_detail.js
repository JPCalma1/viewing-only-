import { tr } from "./i18n.js";
import { appendLibraryCases } from "./engineering_library_case_face.js";
import { pathwayButton } from "./pathway_button.js";
import { paintProductReading } from "./engineering_product_reading.js";

export function libraryText(parent, tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  parent.append(node);
  return node;
}

export function libraryButton(parent, label, action) {
  const button = libraryText(parent, "button", tr(label));
  button.type = "button";
  button.addEventListener("click", action);
  return button;
}

/**
 * Product face: a product-only structured reading (UX PUSH 3) — supplier,
 * identity, engineering properties, commercial basis, fabrication,
 * provenance, component files, and the exact record behind disclosure.
 * Presentation seam only; the workspace and the supply face keep this
 * import path, so PS-owned callers are untouched.
 */
export function paintLibraryProduct(host, profile, product) {
  paintProductReading(host, profile, product);
}

export function paintLibraryCase(host, item, candidate) {
  host.replaceChildren();
  libraryText(host, "h4", tr("Assess against this project case"));
  if (candidate) {
    libraryText(host, "p", `${candidate.vendor_id} · ${candidate.sku} · ${candidate.revision ?? tr("Unknown")}`);
    libraryText(host, "p", tr("Compare the supplier claims above with this pinned basis. Save and assess a candidate explicitly below."));
  }
  appendLibraryCases(host, { version: 1, cases: [item], gaps: [] }, { methodDevelopment: false });
  host.append(pathwayButton("Open this case in Decision Space", {
    id: "decision_space", prefix: item.context.key_prefix, entry_id: item.entry_id,
  }));
  libraryText(host, "p", tr("Decision Space opens the existing project entry. Review its current applicability before acting; this navigation does not transfer the catalog product or approve it."));
}