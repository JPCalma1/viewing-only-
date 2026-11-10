/**
 * UAT cluster triage — map reporter symptoms to the coordinated fix clusters
 * (Wave 0). Pure helpers for ops + unit guards; does not invent product state.
 */

/** @typedef {"A_ui_state"|"B_routing_expectation"|"C_process_honesty"|"D_pipeline_geometry"|"unknown"} UatCluster */

/**
 * @param {{ surface?: string, statusText?: string, label?: string }} report
 * @returns {{ cluster: UatCluster, note: string }}
 */
export function classifyUatReport(report = {}) {
  const surface = String(report.surface || "").trim().toLowerCase();
  const status = String(report.statusText || "").trim().toLowerCase();
  const label = String(report.label || "").trim().toLowerCase();

  if (
    surface.includes("reuse") ||
    surface.includes("galaxy") ||
    label === "exit" ||
    label.includes("close panel")
  ) {
    return {
      cluster: "A_ui_state",
      note: "Galaxy × / close — check inline display trap vs coach Exit",
    };
  }

  if (
    label.includes("resolve") ||
    surface.includes("publish") ||
    surface.includes("suggested next") ||
    surface.includes("badge") ||
    surface.includes("withdraw")
  ) {
    return {
      cluster: "B_routing_expectation",
      note: "Resolve navigates; Approve in Withdraw mutates — confirm click surface",
    };
  }

  if (
    surface.includes("vendor") ||
    surface.includes("accredit") ||
    surface.includes("self-register") ||
    surface.includes("self_register")
  ) {
    return {
      cluster: "C_process_honesty",
      note: "Admin bind + accredit; Approver ≠ MDCC admin",
    };
  }

  if (
    status.includes("not split") ||
    status.includes("no 3d") ||
    status.includes("timeout") ||
    status.includes("unavailable") ||
    status.includes("loaded — step") ||
    surface.includes("step") ||
    surface.includes("gltf")
  ) {
    return {
      cluster: "D_pipeline_geometry",
      note: classifyStepStatus(status).note,
    };
  }

  return { cluster: "unknown", note: "Ask exact click surface + status text" };
}

/**
 * STEP Open symptom class (Wave 4).
 * @param {string} statusText
 * @returns {{ tag: "A_decompose"|"B_soft_open"|"C_cdn_timeout"|"D_ux"|"unknown", note: string }}
 */
export function classifyStepStatus(statusText = "") {
  const s = String(statusText || "").toLowerCase();
  if (s.includes("not split") || s.includes("leaf mint unavailable") || s.includes("1 file")) {
    return {
      tag: "A_decompose",
      note: "Assembly-only / leaf mint fail-open — not Open wiring",
    };
  }
  if (s.includes("no 3d") || s.includes("3d skip") || s.includes("not ready yet")) {
    return {
      tag: "B_soft_open",
      note: "Soft-open — check skipReason / Spaces public base / upload",
    };
  }
  if (s.includes("timeout") || s.includes("unavailable") || s.includes("couldn't load")) {
    return {
      tag: "C_cdn_timeout",
      note: "CDN / client timeout / probe failure",
    };
  }
  if (s.includes("loaded") || s.includes("full model +")) {
    return {
      tag: "D_ux",
      note: "Open succeeded — confirm library browse vs BOQ expectation",
    };
  }
  return { tag: "unknown", note: "Need exact status string from Open" };
}
