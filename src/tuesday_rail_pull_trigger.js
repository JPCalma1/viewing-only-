/**
 * E1 — Pull cell names files_arrived from the Pull receipt. Absent stays absent.
 * Not on the entry graph — I-01 and tests import this leaf.
 */
export function attachPullTrigger(el, step) {
  if (!el || !step || step.id !== "pull") return el;
  const trigger = String(step.trigger || "").trim();
  if (trigger !== "files_arrived") return el;
  el.setAttribute("data-trigger", trigger);
  el.setAttribute("data-pathway", "versions");
  const runId = String(step.run_id || "").trim();
  if (runId) el.setAttribute("data-dry-run", runId);
  const ticket = String(step.ticket_id || "").trim();
  if (ticket) el.setAttribute("data-ticket-id", ticket);
  const prev = String(el.getAttribute("title") || "").trim();
  const line = `trigger ${trigger}`;
  el.setAttribute("title", prev ? `${prev} · ${line}` : line);
  return el;
}
