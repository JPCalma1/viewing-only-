/**
 * Project-governance seals (PROJECT_GOVERNANCE.md). Kept out of sos_doctrine.js on
 * purpose: that file is frozen at the budget line. Same sealing discipline:
 * the spec locks the words.
 */

export const PROJECT_GOVERNANCE_FACE =
  "Project governance: every project has one stage — Sandbox, Pilot or Live — an owner, and named approvers. The stage decides who may approve, whether its outcomes count, and how strict the gates are; every gate reads it on the server. A person approves by name, never a role; at Live the person who approves is never the person who decided. Machines read the stage; they never change it.";

export const GOVERNANCE_STAGES_FACE =
  "Stages: Sandbox is testing — any project member may approve, by name, and nothing counts as delivery. Pilot names its approvers and counts apart. Live names its approvers, holds a bid's first publish for one of them, requires four eyes, and alone counts toward Returned N / 20. A project that cannot be read is Sandbox, never Live. Only an admin changes a stage, with a reason.";

export default { PROJECT_GOVERNANCE_FACE, GOVERNANCE_STAGES_FACE };
