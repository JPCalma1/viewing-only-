/**
 * Chat one-call for RUNTIME_FIRST R1: type "dry run", click once.
 * The click POSTs /v1/runtime/dryrun. Nothing live. Zero tokens.
 */

import { resolveBidApiPrefix } from "./bid_api_prefix.js";
import { LUXOS_DRYRUN_PREFIX, postDryRun } from "./runtime_dryrun_client.js";
import { tr } from "./i18n.js";

function _norm(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Imperative dry-run asks only — questions fall through to the LLM / how-to. */
export function matchDryRunAsk(text) {
  const t = _norm(text);
  if (!t) return false;
  if (/^(what|what is|whats|why|how|which|ano|anong|bakit|paano)\b/.test(t)) return false;
  if (/\?/.test(String(text || ""))) return false;
  if (/\bdry run\b/.test(t)) return true;
  if (/\brun dry\b/.test(t)) return true;
  if (/\bruntime dryrun\b/.test(t) || /\bruntime dry run\b/.test(t)) return true;
  return false;
}

export function resolveDryRunPrefix(opts = {}) {
  const active = resolveBidApiPrefix(opts.getPrefix, opts.readContext);
  return active || LUXOS_DRYRUN_PREFIX;
}

export function buildDryRunReply(opts = {}) {
  const prefix = resolveDryRunPrefix(opts);
  return {
    answer: tr(
      "Dry run Process into a sandbox — never live, never Open. Click once; you audit the report.",
    ),
    prefix,
    buttonLabel: tr("Dry-run this bid (sandbox)"),
  };
}

function _statusForError(err) {
  const status = Number(err?.status);
  if (status === 401 || status === 403) {
    return tr("Operator role required to start a dry run.");
  }
  if (status === 404) {
    return tr("Dry-run route is not on this gateway yet — wait for deploy, then retry.");
  }
  if (status === 503) {
    const detail = String(err?.message || "").trim();
    if (detail && !/^HTTP 503/.test(detail)) return detail;
    return tr(
      "Publish droplet has not pulled dry-run mode yet — git pull /opt/Luxon && systemctl restart openclaw-publish-runner, then retry.",
    );
  }
  if (status === 504 || status === 408) {
    return tr(
      "Gateway timed out waiting for the runner — the dry run may still be starting. Retry if no run id appears.",
    );
  }
  if (status === 409 || /publish_in_flight/i.test(String(err?.message || ""))) {
    const rid = String(err?.message || "").match(/dry-[0-9A-Za-z]+/);
    const line = tr("A run for this bid is still in progress. Wait a minute, then check the preview again.");
    return rid ? `${line} ${rid[0]}` : line;
  }
  if (status === 0) return tr("Gateway not configured");
  return String(err?.message || tr("Dry run did not start."));
}

export function paintDryRunTurn(bodyEl, reply, opts = {}) {
  if (!bodyEl || !reply) return;
  const doc = opts.document || bodyEl.ownerDocument || document;
  const post = typeof opts.postDryRun === "function" ? opts.postDryRun : postDryRun;
  bodyEl.textContent = "";
  const card = doc.createElement("div");
  card.dataset.dryrunChatCard = "1";
  card.style.cssText = [
    "margin:0 0 10px",
    "padding:10px 12px",
    "border:1px solid var(--lux-border, #3a3f48)",
    "border-left:4px solid #9bd3ff",
    "border-radius:8px",
    "background:rgba(155,211,255,0.08)",
    "color:var(--lux-text, #e8eaed)",
    "font:13px/1.45 ui-sans-serif,system-ui,sans-serif",
  ].join(";");
  const pre = doc.createElement("pre");
  pre.style.cssText = "margin:0 0 8px;white-space:pre-wrap;font:inherit;font-weight:600";
  pre.textContent = `${reply.answer}\n${reply.prefix}`;
  const status = doc.createElement("p");
  status.dataset.dryrunChatStatus = "1";
  status.setAttribute("role", "status");
  status.style.cssText = "margin:8px 0 0;font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad";
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "luxon-pathway-btn";
  btn.dataset.dryrunChatStart = "1";
  btn.textContent = reply.buttonLabel;
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    status.textContent = tr("Starting dry run…");
    try {
      const body = await post(reply.prefix, "requested");
      const runId = String(body?.publish?.run_id || body?.run_id || "").trim();
      const pubStatus = String(body?.publish?.status || "").trim();
      const detail = String(body?.publish?.detail || "").trim();
      const ok = body?.ok !== false && Boolean(runId || pubStatus === "accepted");
      if (ok) {
        status.textContent = tr("Preview started. Results won't change the live bid.");
        if (runId) status.textContent += ` ${runId}`;
        return;
      }
      btn.disabled = false;
      if (pubStatus === "timeout") {
        status.textContent = tr(
          "Gateway timed out waiting for the runner — the dry run may still be starting. Retry if no run id appears.",
        );
        return;
      }
      if (detail === "publish_in_flight") {
        status.textContent = tr(
          "A run for this bid is still in progress. Wait a minute, then check the preview again.",
        );
        return;
      }
      status.textContent = tr("Dry run did not start.");
    } catch (err) {
      status.textContent = _statusForError(err);
      btn.disabled = false;
    }
  });
  card.appendChild(pre);
  card.appendChild(btn);
  card.appendChild(status);
  bodyEl.appendChild(card);
}
