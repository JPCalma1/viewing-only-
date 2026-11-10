/**
 * SOS ↔ DFMA kernel bridge — keeps sos_ladder off the frozen/god-file budgets.
 */

/**
 * @param {object|null} lr
 * @param {object} mm
 * @param {object} runtimeInfo
 * @param {(s: unknown) => string} normalizeStatus
 * @param {(v: unknown) => number|undefined} safeOptionalNum
 * @param {(v: unknown, d?: string) => string} safeStr
 */
/**
 * Preserve per-rung status so Next / Gate / Metrics can name the first fail.
 * @param {unknown} raw
 * @param {(v: unknown, d?: string) => string} safeStr
 * @returns {Record<string, {status: string, value: string, notes: string}>|undefined}
 */
function normalizeSosRungs(raw, safeStr) {
  if (!raw || typeof raw !== "object") return undefined;
  /** @type {Record<string, {status: string, value: string, notes: string}>} */
  const out = {};
  for (const [key, row] of Object.entries(raw)) {
    if (!row || typeof row !== "object") continue;
    const id = safeStr(key, "").trim();
    if (!id) continue;
    out[id] = {
      status: safeStr(row.status || "unknown").trim().toLowerCase() || "unknown",
      value: safeStr(row.value || ""),
      notes: safeStr(row.notes || ""),
    };
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * @param {unknown} onmRaw
 * @param {(v: unknown, d?: string) => string} safeStr
 */
function normalizeOnmBridge(onmRaw, safeStr) {
  if (!onmRaw || typeof onmRaw !== "object") return null;
  return {
    value: safeStr(onmRaw.value || "named"),
    notes: safeStr(onmRaw.notes || ""),
  };
}

/**
 * @param {unknown} raw
 * @param {(v: unknown, d?: string) => string} safeStr
 */
function normalizeFinishKinds(raw, safeStr) {
  if (!raw || typeof raw !== "object") return null;
  const value = safeStr(raw.value || "named");
  const kindsFromArr = Array.isArray(raw.kinds)
    ? raw.kinds.map((k) => safeStr(k).trim()).filter(Boolean)
    : [];
  const kinds =
    kindsFromArr.length > 0
      ? kindsFromArr
      : value && value !== "named"
        ? value.split("|").map((k) => k.trim()).filter(Boolean)
        : [];
  return {
    value,
    kinds,
    notes: safeStr(raw.notes || ""),
  };
}

export function deriveSosLadderFromSources(
  lr,
  mm,
  runtimeInfo,
  normalizeStatus,
  safeOptionalNum,
  safeStr,
) {
  const sosRaw = lr?.sos_ladder || mm?.sosLadder || runtimeInfo?.sosLadder || null;
  if (!sosRaw || typeof sosRaw !== "object") return null;
  const onmRaw = sosRaw.onmBridge || sosRaw.onm_bridge || null;
  const finishRaw = sosRaw.finishKinds || sosRaw.finish_kinds || null;
  const rungs = normalizeSosRungs(sosRaw.rungs, safeStr);
  return {
    status: normalizeStatus(sosRaw.status || "unknown"),
    rungsPass: safeOptionalNum(sosRaw.rungsPass ?? sosRaw.rungs_pass),
    rungsTotal: safeOptionalNum(sosRaw.rungsTotal ?? sosRaw.rungs_total),
    passCountLabel: safeStr(sosRaw.passCountLabel || sosRaw.pass_count_label || ""),
    notes: safeStr(sosRaw.notes || ""),
    onmBridge: normalizeOnmBridge(onmRaw, safeStr),
    finishKinds: normalizeFinishKinds(finishRaw, safeStr),
    ...(rungs ? { rungs } : {}),
  };
}

/**
 * @param {object} sos
 * @param {(s: unknown) => string} normalizeStatus
 * @param {(v: unknown) => number|undefined} safeOptionalNum
 * @param {(v: unknown, d?: string) => string} safeStr
 */
export function normalizeSosLadderPatch(sos, normalizeStatus, safeOptionalNum, safeStr) {
  if (!sos || typeof sos !== "object") return null;
  const onmRaw = sos.onmBridge || sos.onm_bridge || null;
  const finishRaw = sos.finishKinds || sos.finish_kinds || null;
  const rungs = normalizeSosRungs(sos.rungs, safeStr);
  return {
    status: normalizeStatus(sos.status || "unknown"),
    rungsPass: safeOptionalNum(sos.rungsPass),
    rungsTotal: safeOptionalNum(sos.rungsTotal),
    passCountLabel: safeStr(sos.passCountLabel || ""),
    notes: safeStr(sos.notes || ""),
    onmBridge: normalizeOnmBridge(onmRaw, safeStr),
    finishKinds: normalizeFinishKinds(finishRaw, safeStr),
    ...(rungs ? { rungs } : {}),
  };
}
