/**
 * Stakeholder circuit face — SharePoint is for all stakeholders; the platform
 * is premised for the Assembly Architect (MVP_LIFT ship 8 · FABLE_2_0 §1e).
 *
 * Vendors need not use the product. They are classified by HOW THEY
 * PARTICIPATE — a reading on doors that already exist — never a seat, never a
 * rank, never a fourth modality. Fabricators tap the same project library on
 * another model (Return · Withdraw) and do not decide project workflow.
 *
 * Painted where vendors and factories already appear (Vendors · Factories) and
 * spoken by Chat / Help under How we talk. Not a dashboard. Not a new drawer.
 */

import { tr } from "./i18n.js";

export const ORG_VENDOR_PARTICIPATION_FACE =
  "SharePoint is for all stakeholders. The platform is premised for the Assembly Architect. Vendors need not use it — they are classified by how they participate: vendor drop (pending review — an MDCC human pulls), own SharePoint Catalog · Brochures (catalog connect, revision supersede), OSM (an interface into Form · Formless · Fix). Not a seat. Not a rank. Not a fourth modality.";

export const ORG_FABRICATOR_MODEL_FACE =
  "The fabricator taps the same project library on another model — Return · Withdraw: fab-ready rows and PO receipts. They do not decide project workflow and do not sit Decision Space. Unreviewed geometry is never an order. Not a factory dashboard.";

/** @typedef {{ id: string, label: string, how: string, never: string }} ParticipationClass */

/** The three ways a vendor participates today — readings on existing doors. */
export const VENDOR_PARTICIPATION_CLASSES = Object.freeze([
  Object.freeze({
    id: "pending_review",
    label: "Vendor drop",
    how: "#vendor-drop share link · quarantined · an MDCC human pulls",
    never: "Auto-catalog · a bid · a guest login as the Assembly Architect",
  }),
  Object.freeze({
    id: "catalog_connect",
    label: "Catalog connect",
    how: "Own SharePoint Catalog · Brochures · revision supersede",
    never: "A folder inside the project · platform-sorted across projects",
  }),
  Object.freeze({
    id: "osm_interface",
    label: "OSM interface",
    how: "Owner-supplied material binds into Form · Formless · Fix",
    never: "A fourth F · OSM as a user seat",
  }),
]);

/** Chat asks that land on this face (routed through the How we talk topic). */
export const STAKEHOLDER_CIRCUIT_ASKS = Object.freeze([
  "how vendors participate",
  "vendor participation",
  "vendor class",
  "vendor classes",
  "do vendors use the platform",
  "does the vendor use the platform",
  "vendor seat",
  "vendor login",
  "vendor account",
  "for all stakeholders",
  "premised for the assembly architect",
  "fabricator model",
  "factory model",
  "factory workflow",
  "does the factory decide",
  "factory decision space",
  "fabricator decision space",
  "paano sumali ang vendor",
  "vendor ba gumagamit",
]);

/**
 * @param {"vendor"|"factory"} kind
 * @returns {string}
 */
export function stakeholderCircuitFace(kind) {
  return kind === "factory" ? tr(ORG_FABRICATOR_MODEL_FACE) : tr(ORG_VENDOR_PARTICIPATION_FACE);
}

/**
 * Append the face (and, for vendors, the three participation classes as a
 * compact legend) to a panel host. Idempotent per host.
 * @param {HTMLElement|null} host
 * @param {{ kind: "vendor"|"factory", document?: Document }} opts
 */
export function appendStakeholderCircuitFace(host, opts) {
  if (!host) return null;
  const kind = opts?.kind === "factory" ? "factory" : "vendor";
  const doc = opts?.document || host.ownerDocument || document;
  let wrap = host.querySelector(`[data-stakeholder-circuit="${kind}"]`);
  if (wrap) return wrap;
  wrap = doc.createElement("div");
  wrap.dataset.stakeholderCircuit = kind;
  wrap.style.cssText =
    "font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-muted, #9aa1ad);margin:4px 0 8px;line-height:1.4";
  const face = doc.createElement("p");
  face.style.margin = "0 0 4px";
  face.textContent = stakeholderCircuitFace(kind);
  wrap.appendChild(face);
  if (kind === "vendor") {
    const legend = doc.createElement("ul");
    legend.style.cssText = "margin:0;padding-left:16px";
    for (const cls of VENDOR_PARTICIPATION_CLASSES) {
      const li = doc.createElement("li");
      li.dataset.participationClass = cls.id;
      li.textContent = `${tr(cls.label)} — ${tr(cls.how)}`;
      li.title = `${tr("Never:")} ${tr(cls.never)}`;
      legend.appendChild(li);
    }
    wrap.appendChild(legend);
  }
  host.appendChild(wrap);
  return wrap;
}

/** Plain text for Chat / docs lock. */
export function formatStakeholderCircuit() {
  const classes = VENDOR_PARTICIPATION_CLASSES.map(
    (c) => `${c.label} — ${c.how}. Never: ${c.never}.`,
  ).join("\n");
  return [ORG_VENDOR_PARTICIPATION_FACE, "", classes, "", ORG_FABRICATOR_MODEL_FACE].join("\n");
}

export default {
  ORG_VENDOR_PARTICIPATION_FACE,
  ORG_FABRICATOR_MODEL_FACE,
  VENDOR_PARTICIPATION_CLASSES,
  STAKEHOLDER_CIRCUIT_ASKS,
  stakeholderCircuitFace,
  appendStakeholderCircuitFace,
  formatStakeholderCircuit,
};
