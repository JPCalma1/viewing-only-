/**
 * Canonical registry of the 26 addressable viewer surfaces and their stage addresses (03 §2.2, §2.6, §2.9; 18 §2.3, §4.2, §4.4; NS-24, NS-190, NS-196).
 * Pure kernel data (no window or DOM).
 */

import { SPINE_TAB_BY_STAGE, SURFACE_SIX_STAGE } from "./stage_map.js";

export { SPINE_TAB_BY_STAGE, SURFACE_SIX_STAGE };

export const SURFACE_IDS = Object.keys(SURFACE_SIX_STAGE);

export const SURFACES = SURFACE_IDS.map((id) => ({ id }));

export const SURFACE_STAGE = {
  bid_upload: "arrive",
  versions: "climb",
  docs: "climb",
  archive: "climb",
  files: "climb",
  components: "climb",
  loop_monitor: "climb",
  onm: "climb",
  rcd: "climb",
  data: "climb",
  reuse_galaxy: "climb",
  decision_space: "decide",
  vendor_links: "decide",
  vendor_catalog: "decide",
  ea: "decide",
  cpc_dashboard: "decide",
  factories: "arrive",
  live_board: "arrive",
  manufacturing: "return",
  outputs: "return",
  procurement: "return",
  step_decisions: "return",
  withdraw: "return",
  project_admin: "return",
  factory_onboarding: "return",
  vendor_self_register: "return",
  withdraw_queue_jumper: "return",
  help: "help",
  chat: "help",
};

export function surfaceAddress(id) {
  const s = SURFACE_STAGE[id];
  return s ? `?stage=${s}&panel=${id}` : `?panel=${id}`;
}
