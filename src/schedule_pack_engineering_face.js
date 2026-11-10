/**
 * Issued pack method, interface, and acceptance vs the live row.
 *
 * The pack text stays. A later authored value is named. Two live
 * connections name the issued interface and the disagreement, and
 * choose neither requirement. Endpoint order is not a new interface.
 * An older pack with an empty cell stays quiet. A missing or unreadable
 * live cell stays quiet. The shop fence sentence is not acceptance.
 * Never a verified method. Never a rebuild by itself.
 */

import { tr } from "./i18n.js";

const SHOP_FENCE = "Shop records completed with named evidence. AEP AI does not manufacture.";

function text(value) {
  return String(value == null ? "" : value).trim();
}

function authored(value) {
  const raw = text(value);
  if (!raw || raw === "0" || /%/.test(raw) || raw.startsWith("=")) return "";
  return raw;
}

function basis(value) {
  const raw = text(value);
  if (!raw || raw.toLowerCase() === "unread") return "";
  if (raw === "0" || /%/.test(raw) || raw.startsWith("=")) return "";
  return raw.toLowerCase() === "issued" ? "issued" : raw;
}

function methodParts(row, pack) {
  const method = pack
    ? authored(row?.pack_method).toLowerCase()
    : (authored(row?.make_or_buy) || authored(row?.method)).toLowerCase();
  const rawBasis = pack
    ? text(row?.pack_method_basis)
    : text(row?.proposal_basis) || text(row?.method_basis);
  if (method !== "make" && method !== "buy") return ["", ""];
  return [method, basis(rawBasis)];
}

function methodDisplay(method, namedBasis) {
  if (!namedBasis || namedBasis === "issued") return method;
  return `${method} · ${namedBasis}`;
}

function interfaceParts(row, pack) {
  const prefix = pack ? "pack_" : "";
  const interfaceId = authored(row?.[`${prefix}interface_id`]);
  const left = authored(row?.[`${prefix}interface_a`]);
  const right = authored(row?.[`${prefix}interface_b`]);
  const requirement = authored(row?.[`${prefix}interface_requirement`]);
  if (!interfaceId || !left || !right || left === right || !requirement) return null;
  return { interfaceId, left, right, requirement };
}

function interfaceDisplay(parts) {
  return `${parts.interfaceId} ${parts.left}–${parts.right} ${parts.requirement}`;
}

function acceptance(row, pack) {
  let value = pack
    ? authored(row?.pack_acceptance_requirement)
    : authored(row?.acceptance_requirement);
  if (!pack && !value) {
    const criteria = authored(row?.acceptance_criteria);
    if (criteria && criteria !== SHOP_FENCE) value = criteria;
  }
  if (value === SHOP_FENCE) return "";
  return value;
}

function clause(template, pack, current) {
  return tr(template).replace("{pack}", pack).replace("{current}", current);
}

/** Empty when the issued engineering still matches, or either side is unread. */
export function schedulePackEngineeringStaleLine(row) {
  if (text(row?.handoff_pack_status).toLowerCase() !== "present") return "";
  const bits = [];
  const [packMethod, packBasis] = methodParts(row, true);
  const [liveMethod, liveBasis] = methodParts(row, false);
  if (
    packMethod &&
    liveMethod &&
    (packMethod !== liveMethod || (packBasis && liveBasis && packBasis !== liveBasis))
  ) {
    bits.push(
      clause(
        "Pack method {pack} — current issued is {current} — named human must rebuild",
        methodDisplay(packMethod, packBasis),
        methodDisplay(liveMethod, liveBasis),
      ),
    );
  }
  const packIface = interfaceParts(row, true);
  const liveIface = interfaceParts(row, false);
  if (packIface && liveIface) {
    const packKey = `${packIface.interfaceId}|${[packIface.left, packIface.right].sort().join("|")}|${packIface.requirement}`;
    const liveKey = `${liveIface.interfaceId}|${[liveIface.left, liveIface.right].sort().join("|")}|${liveIface.requirement}`;
    if (packKey !== liveKey) {
      bits.push(
        clause(
          "Pack interface {pack} — current issued is {current} — named human must rebuild",
          interfaceDisplay(packIface),
          interfaceDisplay(liveIface),
        ),
      );
    }
  } else if (packIface && text(row?.interface_basis) === "conflict") {
    const detail = authored(row?.interface_conflict);
    const packText = interfaceDisplay(packIface);
    const template = detail
      ? "Pack interface {pack} — current connections disagree — {detail} — named human must rebuild"
      : "Pack interface {pack} — current connections disagree — named human must rebuild";
    bits.push(tr(template).replace("{pack}", packText).replace("{detail}", detail));
  }
  const packAccept = acceptance(row, true);
  const liveAccept = acceptance(row, false);
  if (packAccept && liveAccept && packAccept !== liveAccept) {
    bits.push(
      clause(
        "Pack acceptance {pack} — current issued is {current} — named human must rebuild",
        packAccept,
        liveAccept,
      ),
    );
  }
  return bits.join(" · ");
}
