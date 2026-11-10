/**
 * FFF gravity — each F is an attractor whose vacuum power is its named open wants.
 */
import { tr } from "./i18n.js";
import { summarizeFormedFormlessStreams } from "./formed_formless.js";

export const GRAVITY_WANT_ORDER = Object.freeze([
  "fff:pattern_gate",
  "fff:library_empty",
  "fff:unclassified",
  "fff:fix_absent",
  "fff:fix_unready",
  "fff:formless_gap",
  "fff:fix_affine",
  "fff:osm_unbound",
]);

const _WANTS = Object.freeze({
  "fff:pattern_gate": {
    fs: ["form", "formless", "fix"],
    label: "Finish Pattern — nothing distributes before it",
    panelId: "loop_monitor",
  },
  "fff:library_empty": {
    fs: ["form"],
    label: "Mint the library — Promote kits or finish Process",
    panelId: "loop_monitor",
  },
  "fff:unclassified": {
    fs: ["form"],
    label: "Classify families — Form or Formless",
    panelId: "loop_monitor",
  },
  "fff:fix_absent": {
    fs: ["fix"],
    label: "Author RCD² site instances — Fix lane is absent",
    panelId: "rcd",
  },
  "fff:fix_unready": {
    fs: ["fix"],
    label: "Fill Fix placement / terminations (or na + reason)",
    panelId: "rcd",
  },
  "fff:formless_gap": {
    fs: ["formless"],
    label: "Promote Formless kits — Form is named without a path",
    panelId: "loop_monitor",
  },
  "fff:fix_affine": {
    fs: ["form"],
    label: "One-part family reads fix-affine — confirm Form or move to Fix",
    panelId: "loop_monitor",
  },
  "fff:osm_unbound": {
    fs: ["form", "formless", "fix"],
    label: "Bind OSM lines into Form · Formless · Fix",
    panelId: "data",
  },
});

export function openGravityWants(streams, opts = {}) {
  if (streams == null || typeof streams !== "object") return [];
  const s = summarizeFormedFormlessStreams(streams);
  const wants = [];
  if (!opts.patternGreen) wants.push("fff:pattern_gate");
  if (!s.libraryPresent || (s.formlessKits === 0 && s.formedFamilies === 0)) wants.push("fff:library_empty");
  if (s.unclassified > 0) wants.push("fff:unclassified");
  if (!s.fixingOnlyPresent) wants.push("fff:fix_absent");
  else if (s.fixingOnlyReady === 0) wants.push("fff:fix_unready");
  if (s.formlessKits === 0 && s.formedFamilies > 0) wants.push("fff:formless_gap");
  if (Number(streams.fix_affine ?? streams.fixAffine) > 0) wants.push("fff:fix_affine");
  if (s.osmPresent && (s.osmUnboundCount == null ? Number(s.osmCount) > 0 : Number(s.osmUnboundCount) > 0)) {
    wants.push("fff:osm_unbound");
  }
  return GRAVITY_WANT_ORDER.filter((id) => wants.includes(id));
}

export function pullReadings(streams, opts = {}) {
  const open = openGravityWants(streams, opts);
  const perF = { form: [], formless: [], fix: [] };
  for (const id of open) {
    for (const f of _WANTS[id]?.fs || []) perF[f].push(id);
  }
  const strongestId = open[0] || "";
  const w = strongestId ? _WANTS[strongestId] : null;
  return {
    form: { wants: perF.form, count: perF.form.length },
    formless: { wants: perF.formless, count: perF.formless.length },
    fix: { wants: perF.fix, count: perF.fix.length },
    strongest: w ? { id: strongestId, label: w.label, panelId: w.panelId } : null,
    total: open.length,
  };
}

export function pullLineForF(f, readings) {
  const r = readings?.[f];
  if (!r || !r.count) return "";
  const firstId = r.wants[0];
  return tr("Pulls: {n} want(s) — {move}")
    .replace("{n}", String(r.count))
    .replace("{move}", tr(_WANTS[firstId]?.label || firstId));
}

export function fffNoteLine(fff) {
  if (!fff || typeof fff !== "object") return "";
  const form = Number(fff.form);
  const formless = Number(fff.formless);
  const fix = Number(fff.fix);
  const counts = [form, formless, fix].filter(Number.isFinite);
  if (!counts.length || counts.reduce((s, n) => s + n, 0) === 0) return "";
  return tr("Open component needs: Form {a} · Formless {b} · Fix {c}")
    .replace("{a}", Number.isFinite(form) ? String(form) : "—")
    .replace("{b}", Number.isFinite(formless) ? String(formless) : "—")
    .replace("{c}", Number.isFinite(fix) ? String(fix) : "—");
}

export function gravityGlanceLine(readings) {
  if (!readings || !readings.total) {
    return tr("No open FFF pull — the three attractors are satisfied on committed evidence.");
  }
  const top = ["form", "formless", "fix"]
    .map((f) => ({ f, count: readings[f]?.count || 0 }))
    .sort((a, b) => b.count - a.count)[0];
  const names = { form: tr("Form"), formless: tr("Formless"), fix: tr("Fix") };
  const bits = [
    tr("{f} pulls hardest — {n} open want(s)")
      .replace("{f}", names[top.f])
      .replace("{n}", String(top.count)),
  ];
  if (readings.strongest) bits.push(tr("first move: {m}").replace("{m}", tr(readings.strongest.label)));
  return bits.join(" · ");
}

export function gravityWantMeta(id) {
  const w = _WANTS[id];
  return w ? { id, fs: [...w.fs], label: w.label, panelId: w.panelId } : null;
}

const _ATTRACT_PLANES = Object.freeze({
  "fff:pattern_gate": ["staged", "readiness"],
  "fff:library_empty": ["staged", "library"],
  "fff:unclassified": ["library"],
  "fff:formless_gap": ["library"],
  "fff:fix_affine": ["library"],
  "fff:fix_absent": ["fixing"],
  "fff:fix_unready": ["fixing"],
  "fff:osm_unbound": ["osm"],
});

export function attractionReadings(openWants, planes) {
  const planeSet = new Set(planes || []);
  let wants = Array.isArray(openWants) ? openWants.map(String).filter(Boolean) : [];
  if (!wants.length && planeSet.has("staged")) wants = ["fff:library_empty"];
  const out = [];
  for (const want of GRAVITY_WANT_ORDER) {
    if (!wants.includes(want)) continue;
    if ((_ATTRACT_PLANES[want] || []).some((p) => planeSet.has(p))) {
      const meta = _WANTS[want];
      out.push({ want, reading: meta ? `may be satisfiable now — ${tr(meta.label)}` : "may be satisfiable now" });
    }
  }
  return out;
}

export function attractionLine(items) {
  if (!Array.isArray(items) || !items.length) return "";
  const first = items[0];
  const meta = gravityWantMeta(first?.want);
  const label = meta ? tr(meta.label) : String(first?.want || "");
  return items.length === 1
    ? tr("May satisfy: {w}").replace("{w}", label)
    : tr("May satisfy {n} want(s) — {w}").replace("{n}", String(items.length)).replace("{w}", label);
}

export function fffWantDelta(prior, current) {
  const wantsOf = (b) => {
    if (!b || typeof b !== "object") return [];
    if (Array.isArray(b.wants)) return b.wants.map(String).filter(Boolean);
    return b.strongest ? [String(b.strongest)] : [];
  };
  const prev = new Set(wantsOf(prior));
  const curr = new Set(wantsOf(current));
  return {
    opened: GRAVITY_WANT_ORDER.filter((w) => curr.has(w) && !prev.has(w)),
    closed: GRAVITY_WANT_ORDER.filter((w) => prev.has(w) && !curr.has(w)),
  };
}

const _RECON_MOVE_PANELS = {
  "Decision Space row": "decision_space",
  "Open RCD": "rcd",
  "Pull the missing sheet": "bid_upload",
};

export function reconstructionPullReadings(source) {
  const fff = source && typeof source === "object" ? source : {};
  const list = fff.reconstruction || fff.top_wants || fff.pdfReconstruction?.wants || [];
  const perF = { form: [], formless: [], fix: [] };
  for (const w of Array.isArray(list) ? list : []) {
    const fKey = String(w?.f || w?.modality || "").trim().toLowerCase();
    if (perF[fKey]) {
      const id = String(w.id || [w.mark || w.room, w.missing || w.question].filter(Boolean).join(":")).trim();
      if (id) perF[fKey].push(id);
    }
  }
  const cnt = (k) => (Number.isFinite(Number(fff[k])) ? Number(fff[k]) : perF[k].length);
  const form = cnt("form");
  const formless = cnt("formless");
  const fix = cnt("fix");
  const first = Array.isArray(list) && list[0] ? list[0] : null;
  const label = String(first?.missing || first?.question || "").trim();
  return {
    form: { wants: perF.form, count: form },
    formless: { wants: perF.formless, count: formless },
    fix: { wants: perF.fix, count: fix },
    strongest: label
      ? {
          id: String(first.id || first.mark || "recon"),
          label,
          panelId: _RECON_MOVE_PANELS[String(first.first_move || "").trim()] || "decision_space",
        }
      : null,
    total: form + formless + fix,
  };
}

export default {
  GRAVITY_WANT_ORDER,
  openGravityWants,
  pullReadings,
  pullLineForF,
  fffNoteLine,
  gravityGlanceLine,
  gravityWantMeta,
  attractionReadings,
  attractionLine,
  fffWantDelta,
  reconstructionPullReadings,
};
