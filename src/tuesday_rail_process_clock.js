/**
 * E4 — Process cell is not the done clock. Title names dry / ticket / μ-from-accept.
 * Not on the entry graph — I-01 and tests import this leaf.
 */
export const DRY_CLOCK = "dry_is_the_clock";

export function attachProcessClock(el, step) {
  if (!el || !step || step.id !== "process") return el;
  const reason = String(step.reason || "").trim();
  const dry = String(step.dry_run_id || "").trim();
  const ticket = String(step.ticket_id || "").trim();
  const accept = String(step.accept_mu || "").trim();
  if (dry) el.setAttribute("data-dry-run-id", dry);
  if (ticket) el.setAttribute("data-ticket-id", ticket);
  if (accept) el.setAttribute("data-accept-mu", accept);
  if (reason !== DRY_CLOCK) return el;
  el.removeAttribute("data-ready");
  el.setAttribute("data-reason", reason);
  const prev = String(el.getAttribute("title") || "").trim();
  const bits = [dry, ticket, accept].filter(Boolean);
  const extra = bits.filter((bit) => !prev.includes(bit));
  if (extra.length) {
    el.setAttribute("title", prev ? `${prev} · ${extra.join(" · ")}` : extra.join(" · "));
  }
  return el;
}
