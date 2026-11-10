import { tr } from "./i18n.js";
import { processWaitEvidence } from "./process_wait_evidence.js";

export function pulledCheckLabel(row, bid) {
  const base = tr("Pulled · {bid}").replace("{bid}", bid);
  const status = String(row.processStatus || "");
  if (status === "queued") return `${base} · ${tr("Check queued")}`;
  if (status === "running" || status === "started") return `${base} · ${tr("Check running")}`;
  if (["error", "runner_unreachable", "not_attempted", "debounced", "publish_in_flight", "failed"].includes(status)) {
    return `${base} · ${tr("Check failed — Request reprocess to try again.")}${row.processDetail ? ` ${row.processDetail}` : ""}`;
  }
  return "";
}

export function livePulledReading(body, now) {
  const live = body?.live_process;
  if (!live || !["queued", "running", "failed", "completed", "partial", "interrupted"].includes(live.state)) return null;
  const created = Date.parse(live.created_at || "");
  return {
    state: live.state === "completed" ? "finished" : ["partial", "interrupted"].includes(live.state) ? "failed" : live.state,
    runId: String(live.run_id || ""),
    stage: String(live.stage || ""),
    detail: String(live.detail || ""),
    elapsed: Number.isFinite(created) ? Math.max(0, Math.floor((now - created) / 1000)) : null,
    ...(live.ahead && Number.isInteger(live.ahead.count) && live.ahead.count >= 0
      ? { ahead: { count: live.ahead.count, bid: String(live.ahead.prefix || "").split("/").pop() } } : {}),
  };
}

export function livePulledLine(reading, bid, t) {
  const base = t("Pulled · {bid}").replace("{bid}", bid || "");
  const state = reading.state === "queued" ? t("Check queued") : t("Check running");
  const stage = ` · ${reading.stage || (reading.state === "running" ? t("Process worker") : t("Waiting for worker"))}`;
  const elapsed = reading.elapsed == null ? "" : ` · ${t("{n} s since request").replace("{n}", String(reading.elapsed))}`;
  return `${base} · ${state} · ${processWaitEvidence(reading, t)}${stage}${elapsed}`;
}
