/**
 * Component-identity seals (COMPONENT_IDENTITY.md). Kept out of sos_doctrine.js on
 * purpose: that file is frozen at the budget line. Same sealing discipline:
 * the spec locks the words.
 */

export const COMPONENT_IDENTITY_FACE =
  "Component identity: one key names one physical component across the 3D scene, the drawing mark, the BOQ line, the decision, the requirement, the truth stream and the as-built record. Every surface resolves through that key; none joins by a guess. A component the key cannot resolve says unresolved — with what is missing — and is never matched by position, first-unused, or a mesh id standing in for a decision.";

export default { COMPONENT_IDENTITY_FACE };
