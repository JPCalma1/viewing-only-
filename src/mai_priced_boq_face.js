/**
 * Decide reads the bid's priced BOQ. A missing rate is not painted as zero.
 */

import { tr } from "./i18n.js";
import { truthChip } from "./truth_chip.js";
import { broadcastBidMutation } from "./multi_window_sync.js";
import { installMaiFaceStyles } from "./mai_faces_styles.js";
import { readPricedBoqList } from "./mai_priced_boq_read.js";
import { pathwayButton } from "./pathway_button.js";

const UNREAD_QTY = "the newest quantities could not be read";
const NO_RATE_TOTAL = "a line has no rate: no total";
const MIXED_TOTAL = "mixed currency without a dated FX basis: no total";

function line(doc, text) {
  const div = doc.createElement("div");
  div.className = "vlink-why";
  div.textContent = text;
  return div;
}

async function readResponse(fetcher, path, init) {
  let response;
  try {
    response = await fetcher(path, init);
  } catch {
    return { failed: true, detail: "" };
  }
  if (!response) return { failed: true, detail: "" };
  const body = await response.json?.().catch(() => null);
  const detail = body && typeof body.detail === "string" ? body.detail : "";
  if (!response.ok) return { failed: true, detail, body };
  return { failed: false, detail, body };
}

function known(sentence) {
  if (sentence === UNREAD_QTY) return tr(UNREAD_QTY);
  if (sentence === NO_RATE_TOTAL) return tr(NO_RATE_TOTAL);
  if (sentence === MIXED_TOTAL) return tr(MIXED_TOTAL);
  return sentence;
}

export function pricedBoqSentence(record) {
  const state =
    record.state === "approved" ? tr("Approved") : record.state === "draft" ? tr("Draft") : tr("unread");
  const bits = [`${tr("Priced BOQ")} ${record.id || tr("unread")} · ${state}`];
  if (record.unpricedIds.length) bits.push(`${tr("unpriced")} ${record.unpricedIds.join(", ")}`);
  if (record.total) bits.push(`${record.total.amount} ${record.total.currency}`.trim());
  else bits.push(known(record.totalWhy) || tr("no total"));
  if (record.moved.unread) bits.push(known(record.moved.unread));
  else if (record.moved.lines.length) {
    bits.push(
      record.moved.lines
        .map((row) => `${tr("quantity moved")} ${row.boq_line_id}: ${row.priced_quantity} → ${row.now}`)
        .join("; "),
    );
  }
  if (record.newerRun) bits.push(`${tr("newer snapshot")} ${record.newerRun}`);
  const unread = Array.isArray(record.ratesUnread) ? record.ratesUnread : [];
  if (unread.length) {
    const parts = unread.map((row) => `${tr(row.part)} (${row.code || "unread"})`);
    bits.push(tr("Rates unread: {rates}.").replace("{rates}", parts.join(", ")));
  }
  return bits.join(" · ");
}

function field(doc, label, attr) {
  const wrap = doc.createElement("label");
  wrap.className = "vlink-why";
  wrap.appendChild(doc.createTextNode(`${label} `));
  const input = doc.createElement("input");
  input.type = "text";
  input.setAttribute(attr, "");
  wrap.appendChild(input);
  return { wrap, input };
}

export async function paintPricedBoq(body, ctx) {
  if (!ctx?.prefix || typeof ctx.fetcher !== "function") return null;
  const doc = ctx.doc || body.ownerDocument || document;
  installMaiFaceStyles(doc);
  const got = await readResponse(ctx.fetcher, `/v1/decision-space/priced-boq?prefix=${encodeURIComponent(ctx.prefix)}`);
  if (got.failed) {
    const host = doc.createElement("div");
    host.className = "ds-mai-priced-boq";
    host.setAttribute("data-mai-priced-boq", "unread");
    host.appendChild(line(doc, got.detail ? `${tr("Priced BOQ unread")}: ${got.detail}` : tr("Priced BOQ unread")));
    const retry = doc.createElement("button");
    retry.type = "button";
    retry.className = "confirm";
    retry.setAttribute("data-mai-priced-boq-retry", "1");
    retry.textContent = tr("Retry");
    retry.addEventListener("click", async () => {
      if (typeof ctx.onRetry === "function") await ctx.onRetry();
      else if (typeof ctx.onDone === "function") await ctx.onDone();
      else {
        host.remove();
        await paintPricedBoq(body, ctx);
      }
    });
    host.appendChild(retry);
    body.appendChild(host);
    return host;
  }
  const list = readPricedBoqList(got.body);
  if (!list) return null;
  const host = doc.createElement("div");
  host.className = "ds-mai-priced-boq";
  host.setAttribute("data-mai-priced-boq", String(list.records.length));
  if (!list.records.length) {
    host.appendChild(line(doc, tr("No priced BOQ on this bid.")));
    host.appendChild(
      line(doc, tr("Decide the BOQ groups, then draft a rate for each line. A missing rate is not zero.")),
    );
    host.appendChild(pathwayButton("Open BOQ & Scope →", { id: "boq" }, { document: doc }));
  }
  for (const record of list.records) {
    const row = doc.createElement("div");
    row.setAttribute("data-priced-boq-id", record.id);
    row.appendChild(line(doc, pricedBoqSentence(record)));
    row.appendChild(truthChip({ prefix: ctx.prefix, subject: `${ctx.prefix} · ${record.id} · priced-boq`, document: doc }));
    for (const priced of record.lines) {
      const item = line(doc, `${priced.description || priced.boq_line_id || priced.entry_id} · ${priced.amount ?? tr("unpriced")} ${priced.currency}`);
      item.appendChild(truthChip({ prefix: ctx.prefix, subject: `${ctx.prefix} · ${priced.entry_id} · procurement_requirement`, document: doc }));
      row.appendChild(item);
    }
    if (ctx.canApprove && record.state === "draft" && record.unpricedIds.length === 0) {
      const approve = doc.createElement("button");
      approve.type = "button";
      approve.className = "confirm";
      approve.textContent = tr("Approve priced BOQ");
      approve.addEventListener("click", async () => {
        const reason = String(ctx.ask?.(`${tr("Say why this priced BOQ is approved")}:`) || "").trim();
        if (!reason) {
          ctx.setStatus?.(tr("Nothing approved: a reason is needed."), "info");
          return;
        }
        approve.disabled = true;
        const posted = await readResponse(
          ctx.fetcher,
          `/v1/decision-space/priced-boq/${encodeURIComponent(record.id)}/approve?prefix=${encodeURIComponent(ctx.prefix)}`,
          { method: "POST", body: JSON.stringify({ override_notes: reason }) },
        );
        if (posted.failed) {
          approve.disabled = false;
          ctx.setStatus?.(posted.detail || tr("Priced BOQ unread"), "error");
          return;
        }
        ctx.setStatus?.(tr("Approved"), "ok");
        broadcastBidMutation(ctx.prefix, "priced_boq");
        await ctx.onDone?.();
      });
      row.appendChild(approve);
    }
    host.appendChild(row);
  }
  if (ctx.canOperate) {
    const lineId = field(doc, tr("Line id"), "data-priced-line");
    const amount = field(doc, tr("Amount"), "data-priced-amount");
    const currency = field(doc, tr("Currency"), "data-priced-currency");
    const unit = field(doc, tr("Unit"), "data-priced-unit");
    const effective = field(doc, tr("Effective from"), "data-priced-effective");
    for (const item of [lineId, amount, currency, unit, effective]) host.appendChild(item.wrap);
    const draft = doc.createElement("button");
    draft.type = "button";
    draft.className = "confirm";
    draft.textContent = tr("Draft priced BOQ");
    draft.addEventListener("click", async () => {
      const id = lineId.input.value.trim();
      const rate = amount.input.value.trim();
      if (!id || !rate) {
        ctx.setStatus?.(tr("A missing rate is not sent as zero."), "info");
        return;
      }
      draft.disabled = true;
      const posted = await readResponse(
        ctx.fetcher,
        `/v1/decision-space/priced-boq?prefix=${encodeURIComponent(ctx.prefix)}`,
        {
          method: "POST",
          body: JSON.stringify({
            rates: {
              [id]: {
                amount: rate,
                currency: currency.input.value.trim(),
                unit: unit.input.value.trim(),
                effective_from: effective.input.value.trim(),
              },
            },
          }),
        },
      );
      if (posted.failed) {
        draft.disabled = false;
        ctx.setStatus?.(posted.detail || tr("Priced BOQ unread"), "error");
        return;
      }
      ctx.setStatus?.(tr("Draft"), "ok");
      broadcastBidMutation(ctx.prefix, "priced_boq");
      await ctx.onDone?.();
    });
    host.appendChild(draft);
  }
  body.appendChild(host);
  return host;
}
