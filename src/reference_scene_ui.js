/**
 * Reference-scene fabrication face (RS-3/5/6) — render the chain result:
 * each reference SCENE (package), its factory ALIGNMENT candidates, and the
 * BOQ DERIVED from the top alignment. Pure (data → DOM), fail-open (empty →
 * a quiet "pending fabrication geometry" line), button-ladder consistent
 * (`makeButton`). Plain strings (no tr()) to match the decision-space panel.
 *
 * Honest empty states: with no scenes but skipped products it says how many are
 * pending dimensions — so the surface tells the truth until a geometry/dims
 * source feeds real specs.
 */
import { makeButton } from "./ui/buttons.js";

function _scene(entry, handlers) {
  const scene = (entry && entry.scene) || {};
  const aligns = entry && Array.isArray(entry.alignments) ? entry.alignments : [];
  const boq = entry && Array.isArray(entry.derived_boq) ? entry.derived_boq : [];

  const card = document.createElement("div");
  card.dataset.role = "scene";
  card.dataset.sceneId = String(scene.scene_id || "");
  card.setAttribute(
    "style",
    [
      "display:flex",
      "flex-direction:column",
      "gap:6px",
      "padding:10px",
      "border-radius:var(--lux-r-card, 8px)",
      "border:1px solid var(--lux-border, #2a2f3a)",
      "background:var(--lux-surface, rgba(255,255,255,0.03))",
    ].join(";"),
  );

  const head = document.createElement("div");
  head.setAttribute("style", "display:flex;align-items:center;gap:8px;flex-wrap:wrap");
  const title = document.createElement("strong");
  title.textContent = String(scene.label || scene.scene_id || "Reference scene");
  head.appendChild(title);
  const meta = document.createElement("span");
  const parts = (scene.step_keys || []).length;
  meta.textContent = `${parts} part(s)${scene.rcd_version ? ` · ${scene.rcd_version}` : ""}`;
  meta.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem)");
  head.appendChild(meta);

  // Provenance: where this scene's dimensions came from (schedule row + cite /
  // IFC / posted), so the operator can confirm before it drives a PO.
  const prov = entry && entry.provenance ? entry.provenance : null;
  if (prov && prov.source) {
    const src = String(prov.source).toLowerCase();
    const label = src.includes("schedule") ? "schedule" : src.includes("ifc") ? "IFC" : "specs";
    const cite = String(prov.cite || "").trim();
    const conf = prov.confidence;
    const chip = document.createElement("span");
    chip.dataset.role = "provenance";
    chip.textContent =
      `from ${label}` +
      (cite ? ` · ${cite}` : "") +
      (conf != null && conf !== "" ? ` · conf ${Math.round(Number(conf))}` : "");
    chip.setAttribute(
      "style",
      "margin-left:auto;font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted, #9aa1ad);" +
        "border:1px solid var(--lux-border, #2a2f3a);border-radius:999px;padding:1px 7px",
    );
    head.appendChild(chip);
  }
  card.appendChild(head);

  if (aligns.length) {
    const al = document.createElement("div");
    al.dataset.role = "alignments";
    al.setAttribute("style", "display:flex;flex-direction:column;gap:3px");
    for (const a of aligns.slice(0, 3)) {
      const row = document.createElement("div");
      row.setAttribute("style", "display:flex;align-items:center;gap:8px;font-size:var(--lux-fs-xs, 0.8rem)");
      const f = document.createElement("span");
      f.textContent = `${a.eligible ? "●" : "○"} ${a.factory_id}`;
      f.style.color = a.eligible ? "var(--lux-go, #5ec06d)" : "var(--lux-text-muted, #9aa1ad)";
      row.appendChild(f);
      const sc = document.createElement("span");
      sc.textContent = `fit ${Math.round((Number(a.score) || 0) * 100)}%`;
      sc.style.color = "var(--lux-text-muted, #9aa1ad)";
      row.appendChild(sc);
      if (typeof handlers.onAlign === "function" && a.factory_id) {
        const btn = makeButton({
          label: "Align",
          variant: "secondary",
          ariaLabel: `Align ${a.factory_id} to ${scene.label || scene.scene_id}`,
          onClick: () => handlers.onAlign(scene.scene_id, a.factory_id),
        });
        if (btn) {
          btn.style.marginLeft = "auto";
          row.appendChild(btn);
        }
      }
      // China pilot: durable ack (not preview Align) — pathway into commitment chain.
      if (typeof handlers.onConfirmFactoryPack === "function" && a.factory_id && a.eligible) {
        const ack = makeButton({
          label: "Confirm factory pack",
          variant: "primary",
          ariaLabel: `Confirm factory pack for ${a.factory_id} on ${scene.label || scene.scene_id}`,
          onClick: () =>
            handlers.onConfirmFactoryPack({
              sceneId: scene.scene_id,
              factoryId: a.factory_id,
              stepKeys: Array.isArray(scene.step_keys) ? scene.step_keys : [],
              checksum: String(a.step_checksum || scene.step_checksum || "").trim(),
            }),
        });
        if (ack) {
          ack.dataset.role = "confirm-factory-pack";
          if (!row.querySelector("button")) ack.style.marginLeft = "auto";
          row.appendChild(ack);
        }
      }
      al.appendChild(row);
    }
    card.appendChild(al);
  }

  if (boq.length) {
    const sub = entry.subtotal_php;
    const b = document.createElement("div");
    b.dataset.role = "derived-boq";
    b.textContent = `Derived BOQ: ${boq.length} line(s)${sub ? ` · ${sub}` : " · pending price"}`;
    b.setAttribute("style", "color:var(--lux-text-2, #b9c1cc);font-size:var(--lux-fs-xs, 0.8rem)");
    card.appendChild(b);
  }

  // UAT #25 — reference chips stay action-driven: one clear path into the gate.
  if (typeof handlers.onUseInGate === "function") {
    const gateRow = document.createElement("div");
    gateRow.setAttribute("style", "display:flex;justify-content:flex-end");
    const gateBtn = makeButton({
      label: "Use in gate decision",
      variant: "secondary",
      ariaLabel: `Use ${scene.label || scene.scene_id} in the gate decision`,
      onClick: () => handlers.onUseInGate(scene),
    });
    if (gateBtn) {
      gateBtn.dataset.role = "use-in-gate";
      gateRow.appendChild(gateBtn);
      card.appendChild(gateRow);
    }
  }
  return card;
}

function _allocation(alloc) {
  const packages = alloc && Array.isArray(alloc.packages) ? alloc.packages : [];
  if (!packages.length) return null;
  const wrap = document.createElement("div");
  wrap.dataset.role = "allocation";
  wrap.setAttribute(
    "style",
    [
      "display:flex",
      "flex-direction:column",
      "gap:3px",
      "padding:8px 10px",
      "border-radius:var(--lux-r-card, 8px)",
      "border:1px solid var(--lux-move-border, #2e4a6b)",
      "background:color-mix(in srgb, var(--lux-move, #4a90e2) 8%, transparent)",
    ].join(";"),
  );
  const head = document.createElement("div");
  head.setAttribute("style", "display:flex;gap:8px;flex-wrap:wrap;align-items:center");
  const t = document.createElement("strong");
  t.textContent = "Factory allocation";
  head.appendChild(t);
  const reusePct = Math.round((Number(alloc.reuse_ratio) || 0) * 100);
  const lead = alloc.est_project_lead_time_days;
  const m = document.createElement("span");
  m.textContent = `${alloc.factories_engaged} factory(ies) · reuse ${reusePct}%${lead != null ? ` · ~${lead}d` : ""}`;
  m.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem)");
  head.appendChild(m);
  wrap.appendChild(head);
  for (const p of packages) {
    const row = document.createElement("div");
    row.dataset.role = "package";
    row.setAttribute("style", "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-2, #b9c1cc)");
    row.textContent = `${p.factory_id}: ${p.load} scene(s), ${p.component_count} part(s)${p.est_lead_time_days != null ? ` · ~${p.est_lead_time_days}d` : ""}`;
    wrap.appendChild(row);
  }
  const unassigned = alloc && Array.isArray(alloc.unassigned_scene_ids) ? alloc.unassigned_scene_ids : [];
  if (unassigned.length) {
    const u = document.createElement("div");
    u.dataset.role = "unassigned";
    u.setAttribute("style", "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-warn, #d6a14a)");
    u.textContent = `${unassigned.length} scene(s) unassigned — no eligible factory`;
    wrap.appendChild(u);
  }
  return wrap;
}

/**
 * Render the reference-scene chain result.
 * @param {object|null} data  `{ scenes:[...], allocation, generated, skipped:[...] }`
 * @param {{ onAlign?: (sceneId:string, factoryId:string) => void, onConfirmFactoryPack?: (args:object) => void, onUseInGate?: (scene:object) => void }} [handlers]
 * @returns {HTMLElement}
 */
export function renderReferenceScenes(data, handlers = {}) {
  const root = document.createElement("div");
  root.className = "ref-scenes";
  root.setAttribute("style", "display:flex;flex-direction:column;gap:10px;font-size:var(--lux-fs-sm, 0.875rem)");

  const d = data && typeof data === "object" ? data : {};
  const scenes = Array.isArray(d.scenes) ? d.scenes : [];
  const skipped = Array.isArray(d.skipped) ? d.skipped : [];

  if (!scenes.length) {
    const empty = document.createElement("div");
    empty.dataset.role = "empty";
    empty.textContent = skipped.length
      ? `${skipped.length} fabrication product(s) pending dimensions/geometry.`
      : "No reference scenes yet — pending fabrication geometry.";
    empty.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem)");
    root.appendChild(empty);
    if (typeof handlers.onEmptyPathway === "function") {
      const row = document.createElement("div");
      row.setAttribute("style", "margin-top:6px");
      const btn = makeButton({
        label: "Open RCD →",
        variant: "secondary",
        ariaLabel: "Open Reference Conditions for fabrication geometry",
        onClick: () => handlers.onEmptyPathway(),
      });
      if (btn) {
        btn.dataset.role = "empty-pathway";
        row.appendChild(btn);
        root.appendChild(row);
      }
    }
    return root;
  }
  const alloc = _allocation(d.allocation);
  if (alloc) root.appendChild(alloc);
  for (const s of scenes) root.appendChild(_scene(s, handlers));
  return root;
}
