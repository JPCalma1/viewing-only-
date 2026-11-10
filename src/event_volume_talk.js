/**
 * Volume requirements — a named volume's separation readings (EVENT_VOLUME.md).
 * Seals live here so sos_doctrine.js does not grow.
 */

export const VOLUME_REQUIREMENT_ONE_LINER =
  "A requirement stated for a volume reaches the elements that bound it, with source and unit, and nowhere else.";

export const VOLUME_REQUIREMENT_TRANSFER =
  "Fire rating, acoustic STC, and partition type are separation requirements. They land only on elements that bound the volume. Contained furniture, headboards, and fittings do not inherit them. Any other property stays on the volume: not carried to elements.";

export const VOLUME_REQUIREMENT_AUTHORED =
  "An authored element requirement wins over an inherited one. Both are recited when they differ.";

export const VOLUME_REQUIREMENT_TWO_VOLUMES =
  "An element bounding two volumes with different requirements names both: Bounds KING ROOM A — 60 min · CORRIDOR 2 — 120 min — named human decides. Never pick the higher rating. Never an average.";

export const VOLUME_REQUIREMENT_READING =
  "A requirement is a reading from an RCD¹ statement or an IfcSpace property set authored in the model. Name the property set and the property. Do not map a property that has not been checked. Never verification. Never compliance.";

export const VOLUME_REQUIREMENT_UNITS =
  "STC is not millimetres. 60 min equals 1 hour. 0, %, and = stay unread.";

export const VOLUME_REQUIREMENT_PDF =
  "On a PDF-only bid a room requirement stays on the named place: no placed element on this bid. Never invent elements. Never invent millimetres.";

export const VOLUME_REQUIREMENT_MODALITY =
  "No fourth modality. No classifier. Authored dfma_modality wins. A reading is not a label.";
