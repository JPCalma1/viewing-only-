/**
 * NS-24 slice 1 (03 §2.1–2.2): Single canonical stage map leaf.
 */

export const SURFACE_SIX_STAGE = {
  versions: "feed",
  files: "feed",
  bid_upload: "feed",
  vendor_catalog: "feed",
  vendor_self_register: "feed",
  factories: "feed",
  live_board: "arrival",
  components: "formations",
  loop_monitor: "formations",
  onm: "formations",
  rcd: "detail",
  data: "detail",
  reuse_galaxy: "formations",
  docs: "detail",
  archive: "detail",
  vendor_links: "decide",
  decision_space: "decide",
  ea: "decide",
  cpc_dashboard: "decide",
  manufacturing: "ship",
  outputs: "ship",
  procurement: "ship",
  step_decisions: "ship",
  withdraw: "ship",
  help: "apart",
  chat: "apart",
};

export const SPINE_TAB_BY_STAGE = {
  arrival: "bring_in",
  feed: "bring_in",
  formations: "understand",
  detail: "understand",
  decide: "decide",
  ship: "issue",
  apart: null,
};
