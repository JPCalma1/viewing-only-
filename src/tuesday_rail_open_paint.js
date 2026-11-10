/**
 * After Tuesday rail refresh, stamp this-walk dry on Open.
 * attachOpenClock is import() so viewer_climb_volume cannot ride this leaf
 * onto the entry graph. See HUD stays paintSeeLeaves / paintOpenVolume.
 */
export async function paintRailOpen(rail, payload, opts = {}) {
  const doc = opts.document || rail?.ownerDocument;
  if (!doc?.querySelector) return null;
  const raw = Array.isArray(payload && payload.steps) ? payload.steps : [];
  const open = raw.find((s) => s && s.id === "open");
  const cell = (rail && rail.querySelector && rail.querySelector('[data-tuesday-step="open"]'))
    || doc.querySelector('[data-tuesday-step="open"]');
  if (!cell || !open) return null;
  const clock = await import("./tuesday_rail_open_clock.js");
  let state = opts.state && typeof opts.state === "object" ? opts.state : null;
  if (!state) {
    const vol = await import("./tuesday_rail_volume_paint.js");
    state = vol.lastRailVolumeState();
  }
  const painted = clock.attachOpenClock(cell, open, { document: doc, state: state || undefined });
  const form = await import("./tuesday_rail_form_paint.js");
  form.paintOpenFormPick(cell, open);
  const formExplain = await import("./tuesday_rail_form_pick_explain_paint.js");
  formExplain.stampFormPickExplain(cell, open, { document: doc });
  const formlessExplain = await import("./tuesday_rail_formless_pick_explain_paint.js");
  formlessExplain.stampFormlessPickExplain(cell, open, { document: doc });
  const snapshot = await import("./tuesday_rail_open_snapshot_paint.js");
  snapshot.stampOpenSnapshot(cell, open, { document: doc });
  const formJoin = await import("./tuesday_rail_form_join_paint.js");
  formJoin.paintOpenFormJoin(cell, open);
  form.paintRailFormDecide(doc.body, { steps: raw }, { document: doc });
  const boqDecide = await import("./tuesday_rail_boq_decide_paint.js");
  boqDecide.paintRailBoqDecide(doc.body, { steps: raw }, { document: doc });
  const vendorDecide = await import("./tuesday_rail_vendor_decide_paint.js");
  vendorDecide.paintRailVendorDecide(doc.body, { steps: raw }, { document: doc });
  const issue = await import("./tuesday_rail_issue_clock.js");
  issue.paintIssueClock(doc, state || undefined);
  return painted;
}

export default { paintRailOpen };
