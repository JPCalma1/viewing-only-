import { tr } from "./i18n.js";

export function lastCheckSeconds(runs, currentRunId = "") {
  const measured = runs.filter((run) => run.run_id !== currentRunId && run.manifest?.depth !== "quick")
    .map((run) => ({ start: Date.parse(run.manifest?.started || ""), end: Date.parse(run.manifest?.finished || "") }))
    .filter(({ start, end }) => Number.isFinite(start) && Number.isFinite(end) && end >= start)
    .sort((a, b) => b.end - a.end);
  return measured.length ? Math.floor((measured[0].end - measured[0].start) / 1000) : null;
}

export function processWaitEvidence(reading = {}, t = tr) {
  const bits = [];
  if (reading.state === "queued" && Number.isInteger(reading.ahead?.count) && reading.ahead.count >= 0) {
    bits.push(t("{n} ahead").replace("{n}", String(reading.ahead.count)));
    if (reading.ahead.bid) bits.push(t("behind {bid}").replace("{bid}", reading.ahead.bid));
  }
  const seconds = reading.lastCheckSeconds;
  bits.push(Number.isFinite(seconds) && seconds >= 0
    ? t("last check took {min} min {sec} s").replace("{min}", String(Math.floor(seconds / 60))).replace("{sec}", String(Math.floor(seconds % 60)))
    : t("depends on file size"));
  return bits.join(" · ");
}
