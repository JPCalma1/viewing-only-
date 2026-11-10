/**
 * Decide reads production-handoff readiness and the signed records.
 * A missing piece is not a ready pack.
 */

import { tr } from "./i18n.js";
import { broadcastBidMutation } from "./multi_window_sync.js";
import { installMaiFaceStyles } from "./mai_faces_styles.js";
import { readHandoffList, readHandoffReadiness } from "./mai_handoff_read.js";
import { pathwayButton } from "./pathway_button.js";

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
    return { failed: true, detail: "", body: null };
  }
  if (!response) return { failed: true, detail: "", body: null };
  const body = await response.json?.().catch(() => null);
  const detail = body && typeof body.detail === "string" ? body.detail : "";
  if (!response.ok) return { failed: true, detail, body };
  return { failed: false, detail, body };
}

export function handoffReadinessSentence(reading) {
  if (!reading || reading.state === "unread") return tr("Production handoff unread");
  if (reading.ready) {
    const rows = reading.scheduleRows == null ? tr("unread") : String(reading.scheduleRows);
    return `${tr("Production handoff ready")} · ${rows} ${tr("schedule rows")}`;
  }
  const bits = [tr("Production handoff is not ready")];
  if (reading.missing.length) bits.push(`${tr("missing")} ${reading.missing.join(", ")}`);
  if (reading.untraced == null) bits.push(tr("untraced rows unread"));
  else if (reading.untraced.length) bits.push(`${tr("untraced")} ${reading.untraced.join(", ")}`);
  return bits.join(" · ");
}

export function handoffRecordSentence(rec) {
  if (!rec || rec.state !== "approved") {
    const say = rec?.say ? `: ${rec.say}` : "";
    return `${tr("Signed handoff unread")}${say}`;
  }
  const rows = rec.scheduleRows == null ? tr("unread") : String(rec.scheduleRows);
  return `${tr("Signed production handoff")} ${rec.id || tr("unread")} · ${rec.approvedBy || tr("unread")} · ${rec.approvedAt || tr("unread")} · ${rows} ${tr("schedule rows")}`;
}

export async function paintProductionHandoff(body, ctx) {
  if (!ctx?.prefix || typeof ctx.fetcher !== "function") return null;
  const doc = ctx.doc || body.ownerDocument || document;
  installMaiFaceStyles(doc);
  const prefix = encodeURIComponent(ctx.prefix);
  const readyGot = await readResponse(ctx.fetcher, `/v1/decision-space/production-handoff/readiness?prefix=${prefix}`);
  const listGot = await readResponse(ctx.fetcher, `/v1/decision-space/production-handoff?prefix=${prefix}`);
  const reading = readyGot.failed ? null : readHandoffReadiness(readyGot.body);
  const listed = listGot.failed ? null : readHandoffList(listGot.body);
  if (!readyGot.failed && !listGot.failed && !reading && !listed) return null;

  const host = doc.createElement("div");
  host.className = "ds-mai-handoff";
  host.setAttribute("data-mai-handoff", reading ? reading.state : "unread");
  if (readyGot.failed) {
    host.appendChild(line(doc, readyGot.detail ? `${tr("Production handoff unread")}: ${readyGot.detail}` : tr("Production handoff unread")));
  } else if (reading) {
    host.appendChild(line(doc, handoffReadinessSentence(reading)));
    if (!reading.ready) host.appendChild(pathwayButton("Open Versions →", { id: "versions" }, { document: doc }));
  }
  if (listGot.failed) {
    host.appendChild(line(doc, listGot.detail ? `${tr("Signed handoffs unread")}: ${listGot.detail}` : tr("Signed handoffs unread")));
  } else if (listed) {
    if (!listed.handoffs.length) host.appendChild(line(doc, tr("No signed production handoff.")));
    for (const rec of listed.handoffs) {
      const row = doc.createElement("div");
      row.setAttribute("data-handoff-id", rec.id || "unread");
      row.appendChild(line(doc, handoffRecordSentence(rec)));
      host.appendChild(row);
    }
  }
  if (readyGot.failed || listGot.failed) {
    const retry = doc.createElement("button");
    retry.type = "button";
    retry.className = "confirm";
    retry.setAttribute("data-mai-handoff-retry", "1");
    retry.textContent = tr("Retry");
    retry.addEventListener("click", async () => {
      if (typeof ctx.onRetry === "function") await ctx.onRetry();
      else if (typeof ctx.onDone === "function") await ctx.onDone();
      else {
        host.remove();
        await paintProductionHandoff(body, ctx);
      }
    });
    host.appendChild(retry);
  }
  if (ctx.canApprove && reading?.ready) {
    const sign = doc.createElement("button");
    sign.type = "button";
    sign.className = "confirm";
    sign.textContent = tr("Sign production handoff");
    sign.addEventListener("click", async () => {
      const reason = String(ctx.ask?.(`${tr("Say why this handoff is released")}:`) || "").trim();
      if (!reason) {
        ctx.setStatus?.(tr("Nothing signed: a reason is needed."), "info");
        return;
      }
      sign.disabled = true;
      const posted = await readResponse(ctx.fetcher, `/v1/decision-space/production-handoff?prefix=${prefix}`, {
        method: "POST",
        body: JSON.stringify({ override_notes: reason }),
      });
      if (posted.failed) {
        sign.disabled = false;
        ctx.setStatus?.(posted.detail || tr("Production handoff unread"), "error");
        return;
      }
      ctx.setStatus?.(tr("Signed production handoff"), "ok");
      broadcastBidMutation(ctx.prefix, "production_handoff");
      await ctx.onDone?.();
    });
    host.appendChild(sign);
  }
  body.appendChild(host);
  return host;
}
