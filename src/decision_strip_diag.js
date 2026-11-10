/**
 * Phase 26 C5 — calm chrome: the decision strip's event ticker rows live
 * behind a `Diagnostics (N) ▾` pill, the same disclosure Phase 24 S2 uses on
 * the middle HUD bar. Lazy-loaded so the entry chunk does not carry it
 * (bundle-size gate: entry never rises).

 * `mountStripDiagnostics` appends the toggle to `statusRow`, seats `list`
 * inside the collapsible panel inserted before `footer`, and keeps the (N)
 * count fresh by watching `list` mutate — no wiring back into the strip.
 * `armStripDiagnostics` locates the strip from a lazy module (zero entry cost)
 * and mounts once the strip's DOM exists.
 */
import { tr } from "./i18n.js";

/**
 * @param {Document|null|undefined} doc
 * @param {HTMLElement} statusRow
 * @param {HTMLElement} list
 * @param {HTMLElement} footer
 */
export function mountStripDiagnostics(doc, statusRow, list, footer) {
  if (!doc?.createElement || !statusRow || !list || !footer) return false;
  if (statusRow.querySelector("[data-decision-strip-diag-toggle]")) return true;
  const toggle = doc.createElement("button");
  toggle.type = "button";
  toggle.className = "decision-strip-diag-toggle";
  toggle.setAttribute("data-decision-strip-diag-toggle", "1");
  toggle.setAttribute("aria-expanded", "false");
  toggle.title = tr("Show the recent event rows");
  const panel = doc.createElement("div");
  panel.className = "decision-strip-diag-panel";
  panel.setAttribute("data-decision-strip-diag-panel", "1");
  panel.setAttribute("data-open", "0");
  panel.hidden = true;
  const paint = () => {
    const open = panel.getAttribute("data-open") === "1";
    toggle.textContent = `${tr("Diagnostics")} (${list.childElementCount}) ${open ? "▴" : "▾"}`;
  };
  toggle.addEventListener("click", () => {
    const open = panel.getAttribute("data-open") === "1";
    panel.setAttribute("data-open", open ? "0" : "1");
    panel.hidden = open;
    toggle.setAttribute("aria-expanded", open ? "false" : "true");
    paint();
  });
  statusRow.appendChild(toggle);
  panel.appendChild(list);
  footer.before(panel);
  new (doc.defaultView?.MutationObserver || MutationObserver)(paint).observe(list, { childList: true });
  paint();
  return true;
}

const STRIP_ROOT = ".decision-strip";

/**
 * Mount the Diagnostics pill on the decision strip once its DOM exists.
 * Called from a lazy module (e.g. `my_work_face`) so the entry chunk stays
 * byte-flat; returns true when the pill is mounted.
 * @param {Document|null|undefined} doc
 */
export function armStripDiagnostics(doc) {
  if (!doc) return false;
  const tryMount = () => {
    const root = doc.querySelector(STRIP_ROOT);
    if (!root) return false;
    return mountStripDiagnostics(
      doc,
      root.querySelector(".decision-strip-status"),
      root.querySelector(".decision-strip-list"),
      root.querySelector(".decision-strip-footer"),
    );
  };
  if (tryMount()) return true;
  const obs = new (doc.defaultView?.MutationObserver || MutationObserver)(() => {
    if (tryMount()) obs.disconnect();
  });
  obs.observe(doc.documentElement || doc, { childList: true, subtree: true });
  return false;
}

export default { mountStripDiagnostics, armStripDiagnostics };
