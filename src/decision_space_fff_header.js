/**
 * Decision Space FFF header — the single-path bar (WAY_FORWARD §12e train 6,
 * Lane 3a/3b): one summary line of Form · Formless · Fix counts + validated
 * progress, a "Validate Next Open Row →" focus action, an operator batch
 * action for the listed open rows, and the no-rows-yet self-heal.
 * Leaf of decision_space_panel.js — the panel sits at its file budget.
 */
import { tr } from "./i18n.js";
import { firstDecisionEntryId } from "./tuesday_rail_decide.js";
import { ownerPrefix } from "./bid_prefix.js";
import { keyForRetryableWrite, settleRetryableWrite, withIdempotencyKey } from "./idempotency_header.js";
import { broadcastBidMutation } from "./multi_window_sync.js";
import { makeButton } from "./ui/buttons.js";
import { mountPanelGuideLink } from "./panel_guide_link.js";
import {
  fffEntryCounts,
  openEntryIds,
  paintWorkflowStrip,
} from "./decision_space_workflow_strip.js";

export { fffEntryCounts, openEntryIds };

/** The plain text the bar shows: `Form 4 · Formless 30 · Fix 2 · Validated 10/36`. */
export function fffSummaryLine(entries) {
  const c = fffEntryCounts(entries);
  // Modality nouns stay plain (never tr()) — the vocabulary ratchet counts
  // house nouns only inside tr() literals, and these names are the spec.
  const parts = [
    `Form ${c.form}`,
    `Formless ${c.formless}`,
    `Fix ${c.fix}`,
  ];
  if (c.unread) parts.push(`${tr("unread")} ${c.unread}`);
  parts.push(`${tr("Validated")} ${c.validated}/${c.total}`);
  return parts.join(" · ");
}

// The gateway's batch route caps entry_ids at 200 (MAX_BATCH); a bid listing
// more open rows must send them in sequential capped chunks or the one request
// is refused wholesale and the button is a dead end.
const BATCH_CHUNK = 200;

/** Decide the shown open rows through the gateway's row-by-row transition route. */
export async function validateAllOpen(batch, ids, note) {
  const prefix = ownerPrefix(batch?.prefix);
  const entryIds = Array.isArray(ids) ? ids : [];
  const reason = String(note || "").trim();
  const totals = { decided: 0, refused: 0, skipped: 0 };
  let moved = false;
  for (let offset = 0; offset < entryIds.length; offset += BATCH_CHUNK) {
    const chunk = entryIds.slice(offset, offset + BATCH_CHUNK);
    const fingerprint = `ds-batch:${prefix}:${offset}:${chunk.join(",")}:${reason}`;
    const key = keyForRetryableWrite(fingerprint);
    const response = await batch.fetcher("/v1/decision-space/entries/batch-transition", {
      method: "POST",
      headers: withIdempotencyKey({}, key),
      body: JSON.stringify({ key_prefix: prefix, entry_ids: chunk, to_state: "validated", note: reason }),
    });
    const body = await response.json().catch(() => ({}));
    settleRetryableWrite(fingerprint, response.status);
    if (!response.ok) {
      if (moved) broadcastBidMutation(prefix, "decision_batch");
      return {
        ok: false,
        detail: String(body?.detail || `HTTP ${response.status}`),
        ...totals,
      };
    }
    moved = true;
    totals.decided += Array.isArray(body?.decided) ? body.decided.length : Number(body?.decided) || 0;
    totals.refused += Array.isArray(body?.refused) ? body.refused.length : Number(body?.refused) || 0;
    totals.skipped += Array.isArray(body?.skipped) ? body.skipped.length : Number(body?.skipped) || 0;
  }
  broadcastBidMutation(prefix, "decision_batch");
  return { ok: true, ...totals };
}

/**
 * Paint the summary bar and its optional operator batch action into `host`.
 * @param {HTMLElement} host
 * @param {Array<object>} entries
 * @param {{ onValidateNext?: () => void, batch?: { fetcher: Function, prefix: string, canDecide: boolean, setStatus: Function, onDone: Function, ask: Function } }} [opts]
 */
export function paintFffSummaryBar(host, entries, opts = {}) {
  if (!host || typeof host.replaceChildren !== "function") return;
  const doc = host.ownerDocument || document;
  const bar = doc.createElement("div");
  bar.dataset.role = "fff-summary";
  bar.setAttribute(
    "style",
    "display:flex;align-items:center;gap:10px;flex-wrap:wrap;" +
      "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-2, #b9c1cc)",
  );
  const line = doc.createElement("span");
  line.dataset.role = "fff-summary-counts";
  line.textContent = entries.length ? fffSummaryLine(entries) : tr("No rows yet — the runtime seeds them after a check; refresh to see them.");
  bar.appendChild(line);
  // Pending means decidable — only states the batch route and the row list treat
  // as open. Rows a reread sweep cancelled stay listed but can never be decided,
  // so they must not keep a dead-end focus action alive.
  const ids = openEntryIds(entries);
  const hasPending = ids.length > 0;
  if (hasPending && typeof opts.onValidateNext === "function") {
    const btn = makeButton({
      label: tr("Validate Next Open Row →"),
      variant: "go",
      ariaLabel: tr("Validate the next open decision row"),
      onClick: () => opts.onValidateNext(),
    });
    if (btn) {
      btn.dataset.role = "validate-next";
      btn.style.marginLeft = "auto";
      bar.appendChild(btn);
    }
  } else if (entries.length && !hasPending) {
    const done = doc.createElement("span");
    done.dataset.role = "fff-summary-done";
    done.textContent = tr("Every row is decided — the gate can read Go.");
    done.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad)");
    bar.appendChild(done);
  }
  const workflowStrip = paintWorkflowStrip(doc, entries);
  const batch = opts.batch;
  if (batch?.canDecide && ids.length) {
    const count = ids.length;
    let btn;
    btn = makeButton({
      label: `${tr("Validate All Open")} (${count}) →`,
      variant: "go",
      ariaLabel: tr("Validate every open row shown here with one note"),
      onClick: async () => {
        const note = String(batch.ask?.(`${tr("Validate All Open")} (${count}). ${tr("Type one reason — it is kept on every open row")}:`) || "").trim();
        if (!note) {
          batch.setStatus?.(tr("Nothing decided — type a note first."), "info");
          return;
        }
        btn.disabled = true;
        try {
          const result = await validateAllOpen(batch, ids, note);
          if (!result.ok) {
            batch.setStatus?.(`${tr("Validate All Open failed")}: ${result.detail}`, "error");
            return;
          }
          const status = `${result.decided} ${tr("validated")}` +
            (result.refused ? ` · ${result.refused} ${tr("refused")}` : "") +
            (result.skipped ? ` · ${result.skipped} ${tr("already decided")}` : "");
          batch.setStatus?.(status, result.refused ? "info" : "ok");
          await batch.onDone?.({ said: status });
        } catch (error) {
          batch.setStatus?.(`${tr("Validate All Open failed")}: ${error?.message || error}`, "error");
        } finally {
          btn.disabled = false;
        }
      },
    });
    if (btn) {
      btn.dataset.role = "validate-all-open";
      bar.appendChild(btn);
    }
  }
  mountPanelGuideLink(bar, "decision_space");
  if (workflowStrip) host.replaceChildren(workflowStrip, bar);
  else host.replaceChildren(bar);
}

/**
 * Focus + expand the first row still needing Accept/Reject. Returns true when a
 * row was focused (so the caller can report it), false when none is pending.
 */
export function focusFirstOpenEntry(panelEl) {
  if (!panelEl) return false;
  const id = firstDecisionEntryId(panelEl);
  if (!id) return false;
  let wrap = null;
  for (const r of panelEl.querySelectorAll("[data-decision-entry]")) {
    if (r.getAttribute("data-decision-entry") === id) { wrap = r; break; }
  }
  if (!wrap) return false;
  const head = wrap.querySelector(".po-order-head");
  const detail = wrap.querySelector(".po-order-detail");
  if (head && detail && detail.hidden) head.click();
  (head || wrap).scrollIntoView?.({ block: "center" });
  return true;
}

const _seededThisSession = new Set();

/**
 * Lane 3a self-heal: when the list is empty and the seat is an operator, fire
 * one background `procurement_requirement` seed — at most once per bid per
 * session. Returns true when a seed was kicked (caller should re-refresh
 * instead of painting the stale empty state).
 */
export async function maybeAutoSeedEmpty({ prefix, roleIsOperator, runSeed }) {
  const pfx = String(prefix || "").trim();
  if (!pfx || !roleIsOperator || typeof runSeed !== "function") return false;
  if (_seededThisSession.has(pfx)) return false;
  _seededThisSession.add(pfx);
  const ok = await runSeed("procurement_requirement");
  if (ok === false) {
    // A failed seed must not stay guarded — the next refresh retries.
    _seededThisSession.delete(pfx);
    return false;
  }
  return true;
}

/** Test hook: forget seeded prefixes so a fresh mount re-heals. */
export function _resetAutoSeedGuard() {
  _seededThisSession.clear();
}

export default { fffEntryCounts, fffSummaryLine, openEntryIds, validateAllOpen, paintFffSummaryBar, focusFirstOpenEntry, maybeAutoSeedEmpty };
