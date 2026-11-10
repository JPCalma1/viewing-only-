/**
 * Read census — reads prove the provenance (MVP_LIFT.md · DoD §12).
 *
 * Every stakeholder read the platform offers, graded on three honest bits:
 *   asOf      — the payload / face names when it was generated or which Open it is as of
 *   pulses    — the face re-reads while visible on bid:context_changed · ingest:row_added · decision:row_added
 *   namesDoor — the face names which door fed the bid (SharePoint library · local · unknown)
 *
 * A false bit must own a READ_OPEN_LEDGER item that MVP_LIFT.md names. A bit
 * flips only in the same commit as the code and the doc closure row. Not a
 * dashboard. Not a sixth API family. Never a percent.
 */

export const READ_CENSUS_KIND = "read.face.v1";

export const READ_CENSUS_FACE =
  "Stages prove the rooms · surfaces prove the paint · missions prove the paths · reads prove the provenance.";

/** @typedef {{ id: string, api: string, stakeholder: string, face: string, asOf: boolean, pulses: boolean, namesDoor: boolean }} ReadFace */

/** @type {ReadonlyArray<ReadFace>} */
export const READ_FACES = Object.freeze([
  {
    id: "planning_fleet",
    api: "GET /v1/planning/fleet",
    stakeholder: "planner",
    face: "src/planning_projector.js",
    asOf: true,
    pulses: true, // ship 5 — attachFleetPulses (bid switch · ingest · decision)
    namesDoor: true, // ship 4 `referenced` + ship 5 "Fed by" column
  },
  {
    id: "costing_fleet",
    api: "GET /v1/costing/fleet",
    stakeholder: "estimator",
    face: "src/costing_projector.js",
    asOf: true,
    pulses: true, // ship 5
    namesDoor: true, // ship 4 + 5
  },
  {
    id: "outputs",
    api: "loop_context generation glance + drawer/summary.referenced",
    stakeholder: "assembly architect",
    face: "src/outputs_panel.js",
    asOf: true,
    pulses: true,
    namesDoor: true, // ship 6 — paintFedByLine on the generation glance
  },
  {
    id: "withdraw",
    api: "Withdraw · /sharepoint-return/status (referenced + dest)",
    stakeholder: "fabricator",
    face: "src/withdraw_panel.js",
    asOf: true,
    pulses: true,
    namesDoor: true, // ship 7 — withdraw_doors_face: in-door → out-door
  },
  {
    id: "files_receipts",
    api: "GET /files (source_seal receipts · door · webUrl)",
    stakeholder: "assembly architect",
    face: "src/files_panel.js",
    asOf: true,
    pulses: true,
    namesDoor: true, // ship 6 — door chip beside the Seal
  },
  {
    // BID_PASSPORT.md — six as-of lines on Platform Command, each a door.
    id: "bid_passport",
    api: "sharepoint-return/status (referenced · dest) + loop_context glances",
    stakeholder: "assembly architect",
    face: "src/bid_passport.js",
    asOf: true,
    pulses: true,
    namesDoor: true,
  },
  {
    id: "runtime_state",
    api: "GET /v1/runtime/state",
    stakeholder: "assembly architect",
    face: "src/runtime_state_face.js",
    asOf: true,
    pulses: true,
    namesDoor: true,
  },
]);

/**
 * Open ledger — CI-backed data, never a drifting table. Each item names one
 * false bit on one read face. Closes only by editing this array, the face
 * code, and the MVP_LIFT.md closure row in the same commit.
 * @type {ReadonlyArray<{ id: string, read: string, bit: "asOf"|"pulses"|"namesDoor", ship: number }>}
 */
export const READ_OPEN_LEDGER = Object.freeze([
  // planning_fleet:* · costing_fleet:* closed ship 5; outputs · files_receipts
  // closed ship 6; withdraw closed ship 7 (MVP_LIFT.md §6). Empty = every
  // stakeholder read is as-of, pulses, and names its door.
]);

/** @param {string} id */
export function readFace(id) {
  const key = String(id || "").trim();
  return READ_FACES.find((r) => r.id === key) || null;
}

/** False bits across the census, as `read:bit` ids — must equal the ledger. */
export function openReadBits() {
  const out = [];
  for (const r of READ_FACES) {
    for (const bit of ["asOf", "pulses", "namesDoor"]) {
      if (!r[bit]) out.push(`${r.id}:${bit}`);
    }
  }
  return out;
}

export default {
  READ_CENSUS_KIND,
  READ_CENSUS_FACE,
  READ_FACES,
  READ_OPEN_LEDGER,
  readFace,
  openReadBits,
};
