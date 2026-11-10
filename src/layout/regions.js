/**
 * NS-19 (03 §2.5, §2.6): Canonical 10 shell regions and 8 z-index tokens.
 * Pure kernel data (no window or document references).
 */

export const Z_TOKENS = Object.freeze({
  "--lux-z-canvas": 0,
  "--lux-z-canvas-ui": 1,
  "--lux-z-pane": 2,
  "--lux-z-chrome": 3,
  "--lux-z-sheet": 4,
  "--lux-z-overlay": 5,
  "--lux-z-toast": 6,
  "--lux-z-modal": 7,
});

export const Z_TOKEN_NAMES = Object.freeze(Object.keys(Z_TOKENS));

export const BANNER_PRIORITY = Object.freeze([
  "disclaimer",
  "incident",
  "upload",
  "after_open",
]);

function freezeRegion(spec) {
  return Object.freeze({
    ...spec,
    slots: spec.slots ? Object.freeze([...spec.slots]) : null,
  });
}

export const REGIONS = Object.freeze({
  header: freezeRegion({
    id: "header",
    pane: "header",
    occupancy: "slots",
    maxVisible: 3,
    replaceOnShow: false,
    slots: ["brand", "bid_chip", "account"],
    zToken: "--lux-z-chrome",
    zIndex: Z_TOKENS["--lux-z-chrome"],
    acts: false,
    heightPx: 44,
    desktop: "44 px row",
    tablet: "44 px row",
    phone: "44 px row",
  }),
  rail: freezeRegion({
    id: "rail",
    pane: "left",
    occupancy: "fixed_list",
    maxVisible: 8,
    replaceOnShow: false,
    slots: [
      "arrival",
      "feed",
      "formations",
      "detail",
      "decide",
      "ship",
      "manufacturing",
      "help",
    ],
    zToken: "--lux-z-pane",
    zIndex: Z_TOKENS["--lux-z-pane"],
    acts: false,
    minWidthPx: 220,
    collapsedWidthPx: 56,
    desktop: "220 / 56 px",
    tablet: "56 px",
    phone: "tab Stages",
  }),
  band: freezeRegion({
    id: "band",
    pane: "middle",
    occupancy: "slots",
    maxVisible: 3,
    maxBanners: 1,
    replaceOnShow: false,
    slots: ["next", "journey", "banner"],
    zToken: "--lux-z-chrome",
    zIndex: Z_TOKENS["--lux-z-chrome"],
    acts: false,
    desktop: "top of middle",
    tablet: "top of middle",
    phone: "top of Work",
  }),
  work: freezeRegion({
    id: "work",
    pane: "middle",
    occupancy: "single",
    maxVisible: 1,
    replaceOnShow: true,
    history: "back_stack",
    zToken: "--lux-z-pane",
    zIndex: Z_TOKENS["--lux-z-pane"],
    acts: true,
    minWidthPx: 480,
    desktop: "min 480 px",
    tablet: "min 480 px",
    phone: "tab Work",
  }),
  canvas: freezeRegion({
    id: "canvas",
    pane: "middle",
    occupancy: "canvas_stack",
    maxVisible: 1,
    maxCornerChips: 2,
    replaceOnShow: false,
    slots: ["view", "corner"],
    zToken: "--lux-z-canvas",
    uiZToken: "--lux-z-canvas-ui",
    zIndex: Z_TOKENS["--lux-z-canvas"],
    uiZIndex: Z_TOKENS["--lux-z-canvas-ui"],
    acts: false,
    minWidthPx: 320,
    desktop: "corridor >=320",
    tablet: "corridor or toggle",
    phone: "toggle",
  }),
  copilot: freezeRegion({
    id: "copilot",
    pane: "right",
    occupancy: "fixed_order",
    maxVisible: 3,
    replaceOnShow: false,
    slots: ["waiting", "notices", "chat"],
    zToken: "--lux-z-pane",
    zIndex: Z_TOKENS["--lux-z-pane"],
    acts: false,
    minWidthPx: 380,
    collapsedWidthPx: 56,
    desktop: "380 / 56 px",
    tablet: "sheet",
    phone: "tab For you",
  }),
  sheet: freezeRegion({
    id: "sheet",
    pane: "sheet",
    occupancy: "single",
    maxVisible: 1,
    replaceOnShow: true,
    zToken: "--lux-z-sheet",
    zIndex: Z_TOKENS["--lux-z-sheet"],
    acts: false,
    desktop: "none",
    tablet: "copilot",
    phone: "any view",
  }),
  overlay: freezeRegion({
    id: "overlay",
    pane: "overlay",
    occupancy: "stack",
    maxVisible: 1,
    replaceOnShow: false,
    zToken: "--lux-z-overlay",
    zIndex: Z_TOKENS["--lux-z-overlay"],
    acts: false,
    desktop: "all",
    tablet: "all",
    phone: "all",
  }),
  toast: freezeRegion({
    id: "toast",
    pane: "toast",
    occupancy: "queue",
    maxVisible: 1,
    replaceOnShow: false,
    zToken: "--lux-z-toast",
    zIndex: Z_TOKENS["--lux-z-toast"],
    acts: false,
    desktop: "all",
    tablet: "all",
    phone: "all",
  }),
  modal: freezeRegion({
    id: "modal",
    pane: "modal",
    occupancy: "stack",
    maxVisible: 1,
    replaceOnShow: false,
    zToken: "--lux-z-modal",
    zIndex: Z_TOKENS["--lux-z-modal"],
    acts: false,
    desktop: "all",
    tablet: "all",
    phone: "all",
  }),
});

export const REGION_IDS = Object.freeze(Object.keys(REGIONS));

/**
 * 03 §2.5 legacy Boxes A-G region aliases mapped 1-to-1 to the 10 canonical regions.
 */
export const LEGACY_REGION_MAP = Object.freeze({
  param: "rail",
  parameter: "rail",
  ingest: "copilot",
  llm: "copilot",
  strip: "band",
  decisionStrip: "band",
  timeline: "band",
  header: "header",
  identity: "header",
  telemetry: "header",
  notif: "toast",
  notifications: "toast",
  scene: "canvas",
  drawer: "work",
});

export function resolveRegionId(regionId) {
  const key = String(regionId || "").trim();
  if (!key) return null;
  if (Object.prototype.hasOwnProperty.call(REGIONS, key)) return key;
  if (Object.prototype.hasOwnProperty.call(LEGACY_REGION_MAP, key)) {
    return LEGACY_REGION_MAP[key];
  }
  return null;
}

export function getRegionSpec(regionId) {
  const canonical = resolveRegionId(regionId);
  return canonical ? REGIONS[canonical] : null;
}
