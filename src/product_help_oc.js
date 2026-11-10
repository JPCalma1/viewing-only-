/**
 * Help leaf — Offsite Components (OC) platform scope.
 * Kept out of product_help.js (near file budget).
 */

import {
  FFF_OFFSITE_SCOPE_ONE_LINER,
  FFF_OFFSITE_SCOPE_FACE,
  FFF_OFFSITE_SCOPE_BRIDGE,
  FFF_ID_MEP_FACE,
  FFF_STRUCTURAL_FORM_INSIGHT,
} from "./sos_doctrine.js";

export const OC_HELP = Object.freeze({
  id: "fff_offsite_scope",
  title: "Offsite Components (OC) — platform scope",
  keywords: Object.freeze([
    "offsite components",
    "offsite component",
    "platform scope",
    "offsite scope",
    "what is oc",
    "what is offsite",
    "what is offsite scope",
    "oc grammar",
    "oc help",
    "offsite production",
    "fff offsite",
    "not just interiors",
    "not just interior",
    "interiors only",
    "interiors-only",
    "structural mep id",
    "foundation civil",
    "foundation and civil",
    "civil out",
    "foundation out",
    "peb shells",
    "company history",
    "ano ang oc",
    "ano ang offsite",
  ]),
  answer:
    FFF_OFFSITE_SCOPE_ONE_LINER +
    "\n\n" +
    FFF_OFFSITE_SCOPE_FACE +
    "\n" +
    FFF_OFFSITE_SCOPE_BRIDGE +
    "\n\n" +
    FFF_ID_MEP_FACE +
    "\n" +
    FFF_STRUCTURAL_FORM_INSIGHT,
});
