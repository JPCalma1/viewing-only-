/**
 * Prior catalog revision list under the Vendors detail rev chip.
 * Uses GET /v1/vendors/{id}/revisions (viewer-read).
 */

import { tr } from "./i18n.js";
import { _getRevision, _listRevisions } from "./vendor_catalog_client.js";

/**
 * @param {string} vendorId
 * @param {number|string|null|undefined} currentRev
 * @param {{ listRevisions?: typeof _listRevisions, getRevision?: typeof _getRevision }} [deps]
 * @returns {HTMLElement}
 */
export function buildRevisionsBlock(vendorId, currentRev, deps = {}) {
  const listRevisions = deps.listRevisions || _listRevisions;
  const getRevision = deps.getRevision || _getRevision;
  const wrap = document.createElement("details");
  wrap.className = "vcat-form vcat-revisions";
  wrap.dataset.vendorRevisions = String(vendorId || "");

  const summary = document.createElement("summary");
  summary.textContent = tr("Prior catalog revisions");
  wrap.appendChild(summary);

  const hint = document.createElement("div");
  hint.className = "vcat-form-hint";
  hint.textContent = tr(
    "Catalog revision snapshots (global master data — not bid Versions).",
  );
  wrap.appendChild(hint);

  const host = document.createElement("div");
  host.className = "vcat-revisions-list";
  host.textContent = tr("Loading…");
  wrap.appendChild(host);

  const load = async () => {
    try {
      const { revisions } = await listRevisions(vendorId);
      host.replaceChildren();
      const nums = (revisions || [])
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => b - a);
      if (!nums.length) {
        host.textContent = tr("No prior revisions yet — re-ingest to snapshot the previous catalog.");
        return;
      }
      const cur = Number(currentRev);
      for (const rev of nums) {
        if (Number.isFinite(cur) && rev === cur) continue;
        const row = document.createElement("div");
        row.className = "vcat-option-row";
        const label = document.createElement("span");
        label.textContent = `rev ${rev}`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "step-dec-btn";
        btn.textContent = tr("Preview");
        btn.addEventListener("click", () => {
          void (async () => {
            btn.disabled = true;
            try {
              const body = await getRevision(vendorId, rev);
              const n = Array.isArray(body?.products) ? body.products.length : 0;
              label.textContent = `rev ${rev} · ${n} product(s)`;
            } catch (e) {
              label.textContent = `rev ${rev} · ${e?.message || e}`;
            } finally {
              btn.disabled = false;
            }
          })();
        });
        row.append(label, btn);
        host.appendChild(row);
      }
      if (!host.childNodes.length) {
        host.textContent = tr("Only the current revision exists.");
      }
    } catch (e) {
      host.textContent = `${tr("Could not load revisions")}: ${e?.message || e}`;
    }
  };

  wrap.addEventListener("toggle", () => {
    if (wrap.open && host.dataset.loaded !== "1") {
      host.dataset.loaded = "1";
      void load();
    }
  });

  return wrap;
}
