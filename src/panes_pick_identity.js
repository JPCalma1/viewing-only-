/** J1 is the only authority for pick → decision joins; this leaf only reads it. */
import { tr } from "./i18n.js";
import { connectPathwayButton, pathwayButton } from "./pathway_button.js";
import { decisionKindLabel } from "./decision_space_duplicate_readings.js";
import { truthChip } from "./truth_chip.js";

const clean = (value) => String(value ?? "").trim();
/** W18: "engineering_requirement" → "Engineering requirement" — the kind a person reads, never the entry id. */
const kindWords = (entry) => { const k = decisionKindLabel(entry).replace(/_/g, " "); return k.charAt(0).toUpperCase() + k.slice(1); };
const missing = (reason = "identity_unread") => ({ status: "unresolved", component: null, decisions: [], truth: [], unresolved: [reason] });

export async function readPickIdentity(req, ctx) {
  const prefix = clean(req.prefix).replace(/^\/+|\/+$/g, "");
  const dry = prefix.match(/^(.*)\/_dryrun\/([^/]+)$/);
  const owner = dry ? dry[1] : prefix;
  const run = clean(req.run_id) || dry?.[2] || "";
  const globalId = clean(req.globalId || req.GlobalId || req.ifc_global_id || req.ifcGlobalId);
  const mesh = clean(req.entityId || req.entity_id || req.objectId || req.object_id || req.id);
  if (!run) return missing("run_id_required");
  if (!globalId && !mesh) return missing("component_unresolved");
  const params = new URLSearchParams({ prefix, run_id: run, surface: globalId ? "ifc_global_id" : "mesh", surface_id: globalId || mesh });
  try {
    const url = ctx.urlFor(`/v1/evidence/component-identity?${params}`);
    if (!url) return missing();
    const response = await ctx.fetchImpl(url, { mode: "cors", cache: "no-store", headers: { Authorization: ctx.auth.authorization } });
    if (response?.status === 401 || response?.status === 403) return missing("auth_required");
    if (!response?.ok) return missing();
    const body = await response.json();
    if (!["resolved", "unresolved", "ambiguous"].includes(body?.status)) return missing();
    if (body.status !== "resolved") return { ...missing(), ...body, component: null, decisions: [], truth: [] };
    if (body.prefix !== owner || body.run_id !== run || !clean(body.component?.component_key) || !Array.isArray(body.decisions) || !Array.isArray(body.component.links) || !Array.isArray(body.truth)) return missing();
    // Never route a partial or contradictory record as a decision.
    if (body.decisions.some((row) => !clean(row?.entry_id) || !clean(row?.entry_kind) || row.truth_subject !== `${owner} · ${row.entry_id} · ${row.entry_kind}`)) return missing();
    return body;
  } catch {
    return missing();
  }
}

export function pickDecisionReading(identity) {
  const resolved = identity?.status === "resolved";
  const entries = resolved && Array.isArray(identity.decisions) ? identity.decisions : [];
  return { state: entries.length === 1 ? entries[0].state || "unread" : "unread", entries, identity: identity || missing() };
}

function unresolvedText(identity) {
  if (identity.status === "ambiguous") return tr("Component identity is ambiguous. Review its source evidence.");
  if (identity.status === "resolved") return tr("No linked decision was read for this component.");
  if (identity.unresolved?.includes("auth_required")) return tr("Your session cannot read this component — sign in again, then pick it.");
  if (identity.unresolved?.includes("run_id_required")) return tr("No snapshot open. Open Versions, pick a project and bid.");
  return tr("Component identity unread. Check this snapshot in Versions.");
}

export function paintPickDecisions(host, reading, doc) {
  const identity = reading?.identity || missing();
  const decisions = reading?.entries || [];
  const links = identity.component?.links || [];
  const ids = (pred) => links.filter(pred).map((link) => clean(link.id)).filter(Boolean);
  const appendSpan = (text, ds) => {
    const el = doc.createElement("span");
    if (ds) el.dataset.panesPickAsBuilt = ds;
    el.textContent = text;
    host.append(el);
  };
  const requirements = ids((link) => link?.surface === "requirement");
  if (requirements.length) appendSpan(`${tr("Requirements")} · ${requirements.join(" · ")}`);
  const drawings = ids((link) => link?.surface === "drawing");
  if (drawings.length) appendSpan(`${tr("Source")} · ${drawings.join(" · ")}`);
  // J4: the as-built rows this snapshot keyed to the component — the snapshot's reading, never a live re-read.
  const asBuilt = ids((link) => link?.surface === "as_built");
  if (identity.status === "resolved") {
    appendSpan(
      asBuilt.length
        ? `${tr("As-built (this snapshot)")} · ${asBuilt.join(" · ")}`
        : tr("As-built: nothing recorded for this component in this snapshot."),
      asBuilt.length ? "recorded" : "none",
    );
  }
  // NS-221 overlay loads only when the identity carries as-built rows (nothing sets them in production yet).
  if (Array.isArray(identity.asBuiltRows)) {
    import("./scene/as_built_overlay.js")
      .then((m) => m.paintAsBuiltOverlayIfEnabled(host, identity.asBuiltRows, { document: doc }))
      .catch(() => {});
  }
  if (!decisions.length) {
    host.append(doc.createTextNode(unresolvedText(identity)));
    if (identity.unresolved?.includes("auth_required")) {
      host.append(connectPathwayButton({ quiet: true, primary: false, document: doc }));
      return;
    }
    const isRes = identity.status === "resolved";
    host.append(pathwayButton(isRes ? "Open in Decision Space →" : "Open Versions →", { id: isRes ? "decision_space" : "versions" }, { quiet: true, document: doc }));
    return;
  }
  for (const entry of decisions) {
    const row = doc.createElement("div");
    row.dataset.panesPickDecision = entry.entry_id;
    row.title = entry.entry_id;
    row.append(
      doc.createTextNode(`${kindWords(entry)} · ${tr(entry.state || "unread")} `),
      pathwayButton("Open in Decision Space →", { id: "decision_space", prefix: identity.prefix, run: identity.run_id, entry_id: entry.entry_id, entry_kind: entry.entry_kind }, { quiet: true, document: doc }),
      truthChip({ document: doc, prefix: identity.prefix, subject: entry.truth_subject, reading: (identity.truth || []).find((item) => item?.subject === entry.truth_subject) }),
    );
    host.append(row);
  }
}
