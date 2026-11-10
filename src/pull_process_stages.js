/**
 * Live in-flight stage line for a pulled row's check (Phase 19 U5).
 *
 * The compact line is always the same three stages —
 * Queued → Reading files → Ready to open —
 * and only a stage a real readPulledProcess reading can prove is named as
 * current: queued → 1, running → 2, quick_ready / finished → 3. Elapsed
 * minutes is not evidence of a pipeline phase, so a running check stays at
 * "Reading files" until the state itself says more. Nothing is invented.
 */

const MARKS = ["①", "②", "③"];

export const PULL_STAGE_LABELS = ["Queued", "Reading files", "Ready to open"];

/**
 * @param {{ state?: string, minutes?: number|null } | null | undefined} reading
 * @returns {{ index: number, label: string, reviewReady?: boolean, openable?: boolean } | null}
 */
export function pullProcessStage(reading) {
  const state = String(reading?.state || "");
  if (state === "queued") return { index: 1, label: PULL_STAGE_LABELS[0] };
  if (state === "running") return { index: 2, label: PULL_STAGE_LABELS[1] };
  if (state === "quick_ready") return { index: 3, label: PULL_STAGE_LABELS[2], reviewReady: true };
  if (state === "finished") return { index: 3, label: PULL_STAGE_LABELS[2], openable: true };
  return null;
}

/**
 * @param {{ state?: string, minutes?: number|null } | null | undefined} reading
 * @param {Function} [tr]
 * @returns {string} e.g. "① Queued → ② Reading files → ③ Ready to open · now: Reading files"
 */
export function pullProcessStageLine(reading, tr) {
  const t = typeof tr === "function" ? tr : (s) => s;
  const stage = pullProcessStage(reading);
  if (!stage) return "";
  const chain = PULL_STAGE_LABELS.map((label, i) => `${MARKS[i]} ${t(label)}`).join(" → ");
  return `${chain} · ${t("now")}: ${t(stage.label)}`;
}
