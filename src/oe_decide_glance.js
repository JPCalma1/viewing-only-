/**
 * OE Decide glance — the gate box shows the prepared choices, not a blind hop.
 *
 * Field fix: the Decide box was a bare "Open Vendor Links →" and users landed
 * on forms instead of choosing among prepared items. This leaf reuses the
 * Vendor Links propose-only run (`_fetchProposals`, apply:"none") and the same
 * audited accept endpoint (`_acceptLink`) so the OE card can say
 * "Decide · N prepared" and offer per-row Accept inline. Vendor Links stays
 * the Decide home for the full table; leaving a row is defer — nothing is
 * written. There is no Reject write API, so none is invented. Fail-open:
 * a fetch failure paints nothing extra, never a fake count.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { _fetchProposals, _acceptLink } from "./vendor_autolink_panel.js";

/** Decide box stays inside the 2–3 cadence — Vendor Links holds the rest. */
export const MAX_INLINE_DECIDE_ROWS = 3;

/**
 * Fetch the propose-only glance for the live bid. Null on any failure.
 * @param {string} prefix
 * @param {{ fetchProposals?: Function }} [opts]
 * @returns {Promise<{ proposedCount: number, proposals: object[], disabled: boolean,
 *   partCount: number, vendorCount: number }|null>}
 */
export async function fetchOeDecideGlance(prefix, opts = {}) {
  const kp = String(prefix || "").trim();
  if (!kp) return null;
  try {
    const run = await (opts.fetchProposals || _fetchProposals)(kp);
    if (!run) return null;
    const proposals = Array.isArray(run.proposals) ? run.proposals : [];
    return {
      proposedCount: proposals.length,
      proposals: proposals.slice(0, MAX_INLINE_DECIDE_ROWS),
      disabled: Boolean(run.disabled),
      partCount: Number(run.part_count || 0),
      vendorCount: Number(run.vendor_count || 0),
    };
  } catch {
    return null;
  }
}

/**
 * Honest one-line face for the gate box from the glance.
 * @param {ReturnType<typeof fetchOeDecideGlance> extends Promise<infer T> ? T : never} glance
 * @returns {{ kicker: string, hint: string }}
 */
export function decideGlanceFace(glance) {
  if (!glance) {
    return {
      kicker: "Decide",
      hint: "Accept on Vendor Links — not Approve. Human gate.",
    };
  }
  if (glance.disabled) {
    return {
      kicker: "Decide off",
      hint: "Vendor Catalog is disabled on this gateway — nothing to accept here.",
    };
  }
  if (glance.proposedCount > 0) {
    const overflow = glance.proposedCount > MAX_INLINE_DECIDE_ROWS;
    return {
      kicker: tr("Decide · {n} prepared").replace(
        "{n}",
        String(glance.proposedCount),
      ),
      hint: overflow
        ? tr(
            "Accept below or on Vendor Links ({shown} of {n}). Leaving a row is defer — nothing is written.",
          )
            .replace("{shown}", String(MAX_INLINE_DECIDE_ROWS))
            .replace("{n}", String(glance.proposedCount))
        : "Accept below or on Vendor Links. Leaving a row is defer — nothing is written.",
    };
  }
  if (glance.partCount === 0) {
    return {
      kicker: "Decide waits",
      hint: "No STEP-backed parts yet — mint types first. Nothing is prepared to accept.",
    };
  }
  if (glance.vendorCount === 0) {
    return {
      kicker: "Decide waits",
      hint: "Vendor catalogue is empty — nothing prepared. Vendors attach; they do not create the kit.",
    };
  }
  return {
    kicker: "Decide quiet",
    hint: "Nothing prepared this beat — matchable links are already accepted or none match.",
  };
}

/**
 * Update the painted gate box in place with the glance: honest kicker/hint and
 * up to three prepared rows with an audited Accept each. Idempotent.
 *
 * @param {HTMLElement|null} gateBox  the [data-oe-option="gate"] element
 * @param {object|null} glance
 * @param {{ document?: Document, acceptLink?: Function }} [opts]
 */
export function paintOeDecideGlance(gateBox, glance, opts = {}) {
  if (!gateBox || !gateBox.isConnected) return null;
  const doc = opts.document || gateBox.ownerDocument || document;
  const face = decideGlanceFace(glance);
  const kickerEl = gateBox.firstElementChild;
  const hintEl = kickerEl ? kickerEl.nextElementSibling : null;
  if (kickerEl) kickerEl.textContent = face.kicker.startsWith("Decide ·") ? face.kicker : tr(face.kicker);
  if (hintEl) {
    hintEl.textContent = /\(\d+ (of|sa) \d+\)/.test(face.hint)
      ? face.hint
      : tr(face.hint);
  }
  const stale = gateBox.querySelector("[data-oe-decide-rows]");
  if (stale) stale.remove();
  if (!glance || glance.disabled || !glance.proposals.length) return gateBox;

  const rows = doc.createElement("div");
  rows.dataset.oeDecideRows = "1";
  rows.style.cssText = "margin:0 0 8px;display:grid;gap:4px";
  const accept = opts.acceptLink || _acceptLink;
  for (const p of glance.proposals) {
    const row = doc.createElement("div");
    row.dataset.oeDecideRow = String(p.sku || "");
    row.style.cssText =
      "display:flex;align-items:center;gap:6px;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.3";
    const label = doc.createElement("span");
    label.style.cssText = "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
    label.textContent = `${p.sku || "?"} → ${String(p.part_type_id || "").slice(0, 24)}${p.confidence ? ` (${p.confidence})` : ""}`;
    label.title = `${p.sku || ""} → ${p.part_type_id || ""}`;
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.dataset.oeDecideAccept = String(p.sku || "");
    btn.textContent = tr("Accept");
    btn.style.cssText =
      "padding:2px 10px;border-radius:5px;border:1px solid var(--lux-go-border,#2f6b3a);background:transparent;color:var(--lux-go-fg,#9be6a8);cursor:pointer;font:inherit;font-size:var(--lux-fs-xs, 0.8rem)";
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      btn.textContent = "…";
      try {
        await accept(p.vendor_id, p.sku, p.part_type_id);
        row.textContent = "";
        const done = doc.createElement("span");
        done.dataset.oeDecideLinked = String(p.sku || "");
        done.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);opacity:.8";
        done.textContent = tr("Linked — audited and reversible on Vendor Links.");
        row.appendChild(done);
      } catch (e) {
        btn.textContent = tr("Accept");
        btn.disabled = false;
        const msg = String(e?.message || e);
        label.textContent = /403/.test(msg)
          ? tr("Admin role accepts links — ask an admin, or browse Vendor Links.")
          : `${p.sku || "?"} — ${msg.slice(0, 80)}`;
        if (/403/.test(msg)) {
          row.appendChild(pathwayButton("Open Help →", { id: "help" }, { document: doc }));
          row.appendChild(
            pathwayButton("Open Vendor Links →", { id: "vendor_links" }, { document: doc }),
          );
        }
      }
    });
    row.append(label, btn);
    rows.appendChild(row);
  }
  const btnEl = gateBox.querySelector(".luxon-pathway-btn");
  if (btnEl) gateBox.insertBefore(rows, btnEl);
  else gateBox.appendChild(rows);
  return gateBox;
}

/**
 * Attach the glance to a painted OE surface (Chat card or drive HUD): find
 * the live gate box, fetch propose-only, paint. One shared path so the two
 * surfaces cannot drift. Fail-open at every step.
 *
 * @param {HTMLElement|null} host  element containing [data-oe-option="gate"]
 * @param {{ document?: Document, prefix?: string, fetchGlance?: Function }} [opts]
 */
export function attachOeDecideGlance(host, opts = {}) {
  const gateBox = host?.querySelector?.('[data-oe-option="gate"]');
  if (!gateBox || gateBox.dataset.oeOptionMuted === "1") return null;
  const prefix = String(opts.prefix || "").trim();
  if (!prefix) return null;
  const doc = opts.document || gateBox.ownerDocument || document;
  return (opts.fetchGlance || fetchOeDecideGlance)(prefix)
    .then((glance) => {
      if (glance) paintOeDecideGlance(gateBox, glance, { document: doc });
      return glance;
    })
    .catch(() => null);
}

export default {
  MAX_INLINE_DECIDE_ROWS,
  fetchOeDecideGlance,
  decideGlanceFace,
  paintOeDecideGlance,
  attachOeDecideGlance,
};
