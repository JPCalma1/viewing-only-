/**
 * Functional role classes (the 4 MDCC clusters) — frontend mirror of the
 * gateway's `openclaw/role_classes.py` SSOT.
 *
 * The base RBAC is a rank hierarchy (viewer < operator < approver < admin);
 * `hasRole()` in main.js already honours clusters because the gateway folds
 * each class into its implied rank inside `/v1/me`'s `roles_global` /
 * `project_access[].roles`. This module exists so the UI can *label* a user's
 * cluster (e.g. the identity header chip) without hardcoding the list.
 *
 * Keep in sync with the Python catalogue. `admin` is intentionally NOT a class
 * — it is the platform/IT role, orthogonal to these business clusters.
 */

/** @typedef {{ id: string, label: string, alias: string, rank: string, domains: string[] }} RoleClass */

/** @type {ReadonlyArray<RoleClass>} */
export const ROLE_CLASSES = Object.freeze([
  Object.freeze({
    id: "design_director",
    label: "Design Director",
    alias: "Project Approver",
    rank: "approver",
    domains: ["rcd", "onm", "decision_space", "step_decisions", "objective"],
  }),
  Object.freeze({
    id: "procurement",
    label: "Procurement",
    alias: "",
    rank: "operator",
    domains: ["procurement", "vendors", "vendor_links", "vendor_catalog"],
  }),
  Object.freeze({
    id: "commercial",
    label: "Commercial",
    alias: "",
    rank: "operator",
    domains: ["versions", "cost", "decision_space"],
  }),
  Object.freeze({
    id: "production",
    label: "Production",
    alias: "",
    rank: "operator",
    domains: ["deliverables", "withdraw", "components", "manufacturing"],
  }),
]);

const _BY_ID = new Map(ROLE_CLASSES.map((c) => [c.id, c]));

/** @param {string} id @returns {RoleClass | null} */
export function roleClassById(id) {
  return _BY_ID.get(String(id || "")) || null;
}

/** Display label for a class id (falls back to the raw id). @param {string} id */
export function roleClassLabel(id) {
  const c = _BY_ID.get(String(id || ""));
  return c ? c.label : String(id || "");
}

/** @returns {RoleClass[]} */
export function allRoleClasses() {
  return ROLE_CLASSES.map((c) => ({ ...c, domains: [...c.domains] }));
}

/**
 * Resolve the distinct class ids a `/v1/me` principal holds — global classes
 * plus any held on `projectSlug`. Order-preserving and de-duped.
 *
 * @param {{ classes_global?: string[], project_access?: Array<{project_slug?: string, slug?: string, classes?: string[]}> }|null} me
 * @param {string} [projectSlug]
 * @returns {string[]}
 */
export function principalClassIds(me, projectSlug) {
  const out = [];
  const add = (id) => {
    const norm = String(id || "");
    if (norm && _BY_ID.has(norm) && !out.includes(norm)) out.push(norm);
  };
  if (me && Array.isArray(me.classes_global)) me.classes_global.forEach(add);
  const slug = String(projectSlug || "");
  if (me && Array.isArray(me.project_access)) {
    for (const pa of me.project_access) {
      const paSlug = String((pa && (pa.project_slug || pa.slug)) || "");
      if (slug && paSlug !== slug) continue;
      if (pa && Array.isArray(pa.classes)) pa.classes.forEach(add);
    }
  }
  return out;
}
