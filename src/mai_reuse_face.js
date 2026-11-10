/**
 * An operator can record a reuse recommendation. It stays proposed.
 * Validate stays on the decision row. This face does not validate.
 */

import { tr } from "./i18n.js";
import { broadcastBidMutation } from "./multi_window_sync.js";
import { installMaiFaceStyles } from "./mai_faces_styles.js";
import { reuseProposalReading, reuseRecommendationProblems } from "./mai_reuse_read.js";

const PROBLEMS = {
  "a reuse names another bid of this organization as its source":
    "a reuse names another bid of this organization as its source",
  "a recommendation cites the precedent it rests on": "a recommendation cites the precedent it rests on",
  "a recommendation says what it would reuse and why": "a recommendation says what it would reuse and why",
};

function line(doc, text) {
  const div = doc.createElement("div");
  div.className = "vlink-why";
  div.textContent = text;
  return div;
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

export async function paintReuseRecommendation(body, ctx) {
  if (!ctx?.prefix || typeof ctx.fetcher !== "function" || !ctx.canOperate) return null;
  const doc = ctx.doc || body.ownerDocument || document;
  installMaiFaceStyles(doc);
  const host = doc.createElement("div");
  host.className = "ds-mai-reuse";
  host.setAttribute("data-mai-reuse", "form");
  host.appendChild(line(doc, tr("A reuse recommendation stays proposed until a person validates it.")));
  const source = field(doc, tr("Source bid"), "data-reuse-source");
  const what = field(doc, tr("What to reuse"), "data-reuse-what");
  const why = field(doc, tr("Why reuse it"), "data-reuse-why");
  const precedent = field(doc, tr("Precedent"), "data-reuse-precedent");
  for (const item of [source, what, why, precedent]) host.appendChild(item.wrap);
  const result = doc.createElement("div");
  result.className = "vlink-why";
  result.setAttribute("data-reuse-result", "");
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "confirm";
  button.textContent = tr("Record reuse recommendation");
  button.addEventListener("click", async () => {
    const checked = reuseRecommendationProblems(
      {
        source_prefix: source.input.value,
        what: what.input.value,
        why: why.input.value,
        precedent_refs: precedent.input.value ? [precedent.input.value] : [],
      },
      ctx.prefix,
    );
    if (checked.problems.length) {
      result.textContent = checked.problems.map((item) => tr(PROBLEMS[item] || item)).join(" ");
      ctx.setStatus?.(result.textContent, "info");
      return;
    }
    button.disabled = true;
    let response;
    try {
      response = await ctx.fetcher(
        `/v1/decision-space/reuse-recommendation?prefix=${encodeURIComponent(ctx.prefix)}`,
        { method: "POST", body: JSON.stringify(checked.body) },
      );
    } catch {
      response = null;
    }
    const payload = response ? await response.json?.().catch(() => null) : null;
    if (!response || !response.ok) {
      button.disabled = false;
      const detail = payload && typeof payload.detail === "string" ? payload.detail : "";
      result.textContent = detail || tr("Reuse recommendation unread");
      result.setAttribute("data-reuse-result", "unread");
      ctx.setStatus?.(result.textContent, "error");
      return;
    }
    const reading = reuseProposalReading(payload);
    if (reading.state !== "proposed") {
      result.setAttribute("data-reuse-result", "unread");
      result.textContent = tr("This answer was not a proposal. It was not recorded as a qualified reuse.");
      ctx.setStatus?.(result.textContent, "error");
      return;
    }
    result.setAttribute("data-reuse-result", "proposed");
    result.textContent = `${tr("Proposed reuse")} ${reading.entryId || tr("unread")}. ${tr("Validate to qualify this reuse.")}`;
    ctx.setStatus?.(tr("Proposed reuse"), "ok");
    broadcastBidMutation(ctx.prefix, "reuse_recommendation");
    await ctx.onDone?.();
  });
  host.appendChild(button);
  host.appendChild(result);
  body.appendChild(host);
  return host;
}
