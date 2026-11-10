/**
 * Compass URL → the portal row it names.
 */

import * as eventBus from "./event_bus.js";
import { tr } from "./i18n.js";
import { SURFACE_IDS } from "./layout/surfaces.js";
import { navWideEnabled } from "./state/address.js";
import { setOpenBid } from "./state/open_bid.js";
import { parseBidPrefixForViewer } from "./versions_bid_helpers.js";

/** Panels a compass link may open. It does not Process, Approve, Accept, or Return. */
export const COMPASS_PANELS = new Set([
  "decision_space",
  "versions",
  "manufacturing",
  "withdraw",
  "vendor_catalog",
]);
/** NS-190 wider set, only with navWideEnabled() (default off). */
const COMPASS_PANELS_WIDE = new Set([...SURFACE_IDS, "vendor_catalog"]);

const _t = (v) => String(v || "").trim();

export function compassLinkTarget(search) {
  const raw = _t(search).replace(/^\?/, "");
  if (!raw) return null;
  const q = new URLSearchParams(raw);
  const panel = _t(q.get("panel"));
  const prefix = _t(q.get("prefix")).replace(/^\/+|\/+$/g, "");
  const allowed = navWideEnabled() ? COMPASS_PANELS_WIDE : COMPASS_PANELS;
  if (!allowed.has(panel) || !prefix || prefix.includes("..")) return null;
  const hit = { panel, prefix };
  for (const key of ["run", "instance_id", "case_id", "entry_id", "invocation_id"]) {
    const value = q.get(key);
    if (value === null) continue;
    if (!value || value.length > 512 || /[\x00-\x1f\x7f]/.test(value)) return null;
    hit[key] = value;
  }
  if ((hit.instance_id || hit.case_id) && !hit.run) return null;
  if (hit.invocation_id && !/^[a-f0-9]{32}$/.test(hit.invocation_id)) return null;
  return hit;
}

export function arriveFromCompassLink({
  search = "",
  publish,
  parsePrefix = parseBidPrefixForViewer,
  canOpen = null,
  projectOwner = "",
  document: doc = typeof document !== "undefined" ? document : null,
} = {}) {
  if (doc && doc.body) doc.querySelectorAll("[data-compass-refusal]").forEach((n) => n.remove());
  const q = new URLSearchParams(_t(search).replace(/^\?/, ""));
  const hit = compassLinkTarget(search);
  const parsed = hit ? parsePrefix(hit.prefix) : null;
  if (!hit || !parsed || !parsed.project || (typeof canOpen === "function" && canOpen(hit) === false)) {
    // Off (default): a link the viewer cannot read opens nothing and paints nothing, as before NS-190.
    if (q.has("panel") && navWideEnabled()) {
      const panel = _t(q.get("panel"));
      // NS-191 round 1 (11-09 audit B1): a prefix-less panel= (the drawer writes panel
      // only with a bid prefix, but old or hand-typed addresses carry one) restores
      // silently — the panel opens without bid context; no refusal card, no nav:refused.
      if (!_t(q.get("prefix")) && COMPASS_PANELS_WIDE.has(panel) && typeof publish === "function") {
        publish("request:open_panel", { id: panel });
        return true;
      }
      eventBus.publish("navigation:panel_changed", { panelId: "", refusedPanel: panel || "unknown" });
      if (doc && doc.body) {
        const card = doc.createElement("section");
        card.dataset.compassRefusal = panel || "unknown";
        const p = doc.createElement("p");
        p.textContent = tr("This {view} on {bid} is not shared with you. {owner} assigns roles.")
          .replace("{view}", panel || "view")
          .replace("{bid}", _t(q.get("prefix")) || "this bid")
          .replace("{owner}", projectOwner || "Project owner");
        const btn = (act, lbl, src) => {
          const b = doc.createElement("button");
          b.type = "button";
          b.dataset.compassRefusalAction = act;
          b.textContent = tr(lbl);
          b.onclick = () => {
            card.remove();
            if (publish) publish("request:open_panel", { id: "versions", source: src });
          };
          return b;
        };
        card.append(p, btn("ask_role", "Ask for a role", "compass_refusal_role"), btn("my_bids", "Go to My bids", "compass_refusal"));
        doc.body.appendChild(card);
      }
    }
    return false;
  }
  if (typeof publish !== "function") return false;
  const { panel, ...pin } = hit;
  const ctx = { ...parsed, keyPrefix: hit.prefix, prefix: hit.prefix };
  if (setOpenBid(ctx, { panel }).reload) return true;
  publish("request:open_panel", Object.keys(pin).length > 1 ? { id: panel, ...pin } : { id: panel });
  return true;
}
