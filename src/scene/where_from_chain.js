/**
 * NS-219. Where a pick came from, with no model call.
 * The page opt-in is off unless ?where_from=1, localStorage, or
 * window.__LUXON_WHERE_FROM. The compass prompt is a separate question.
 */

import { gatewayFetch } from "../gateway/client.js";
import { tr } from "../i18n.js";
import { pathwayButton } from "../pathway_button.js";

const ON = new Set(["1", "true", "yes", "on"]);

function flagOn(raw) {
  return ON.has(String(raw ?? "").trim().toLowerCase());
}

export function whereFromEnabled(search) {
  try {
    if (typeof window !== "undefined" && flagOn(window.__LUXON_WHERE_FROM)) return true;
    const params = new URLSearchParams(
      search != null ? String(search) : (typeof window !== "undefined" ? window.location?.search || "" : ""),
    );
    if (flagOn(params.get("where_from"))) return true;
    if (typeof window !== "undefined") return flagOn(window.localStorage?.getItem("luxon.where_from"));
  } catch {
    return false;
  }
  return false;
}

function cited(value) {
  const text = String(value ?? "").trim();
  if (!text || text === "not read") return "";
  return text;
}

export function whereFromChain(pick, provenance) {
  const entity = String(pick?.entityId || pick?.id || "").trim();
  const key = String(pick?.component_key || pick?.componentKey || "").trim();
  const globalId = String(pick?.globalId || "").trim();
  const file = cited(provenance?.file);
  const sheet = cited(provenance?.sheet);
  const page = cited(provenance?.page);
  if (!file && !sheet && !page) {
    if (entity && !key) return { unbound: true, sentence: "Unbound pick", entity, globalId, modelCalls: 0 };
    return { sentence: "no source cited", modelCalls: 0 };
  }
  return {
    sentence: [file, sheet, page].filter(Boolean).join(" · "),
    file,
    sheet,
    page,
    modelCalls: 0,
  };
}

export function whereFromPath(project, bid, mark, field) {
  const p = String(project || "").trim();
  const b = String(bid || "").trim();
  const m = String(mark || "").trim();
  const f = String(field || "").trim();
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(p) || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(b)) return "";
  if (!m || !f || m.includes("/") || f.includes("/")) return "";
  const q = new URLSearchParams({ mark: m, field: f });
  return `/v1/projects/${p}/bids/${b}/where-from?${q}`;
}

export async function loadWhereFrom(project, bid, mark, field, opts = {}) {
  if (!whereFromEnabled(opts.search)) return null;
  const path = whereFromPath(project, bid, mark, field);
  if (!path.startsWith("/v1/") || path.includes("://")) return { sentence: "not read", modelCalls: 0 };
  const fetchImpl = opts.fetch || gatewayFetch;
  try {
    const res = await fetchImpl(path, { method: "GET" }, opts);
    // H6 NS-219: a failed read is "not read" (404 = "not available"), never
    // "no source cited" — that phrase is only for a read that found no source.
    if (!res) return { sentence: "not read", modelCalls: 0 };
    if (res.status === 404) return { sentence: "not available", notAvailable: true, modelCalls: 0 };
    if (!res.ok) return { sentence: "not read", modelCalls: 0 };
    const body = await res.json();
    if (body && typeof body === "object") {
      // Honour the route's own unbound answer; do not rebuild it as "no source".
      if (body.unbound) {
        return {
          unbound: true,
          entity: String(body.entity || ""),
          globalId: String(body.globalId || body.global_id || ""),
          sentence: String(body.sentence || "Unbound pick"),
          modelCalls: 0,
        };
      }
      // A successful read with no file/sheet/page is the route's own verdict.
      if (!body.file && !body.sheet && !body.page) {
        return { sentence: String(body.sentence || "no source cited"), modelCalls: 0 };
      }
    }
    return whereFromChain({ component_key: "known" }, body);
  } catch {
    return { sentence: "not read", modelCalls: 0 };
  }
}

export function paintWhereFrom(host, chain, opts = {}) {
  if (!host || !chain) return null;
  const doc = opts.document || host.ownerDocument || document;
  const existing = host.querySelector("[data-where-from]");
  const el = existing || doc.createElement("div");
  el.setAttribute("data-where-from", "1");
  el.replaceChildren();
  const words = doc.createElement("span");
  const sentence = String(chain.sentence || "");
  // H6 NS-219: "not read" / "not available" are failed reads, distinct from a
  // successful read that found no source ("no source cited").
  const failed = sentence === "not read" || sentence === "not available";
  if (chain.unbound) {
    const label = [chain.entity, chain.globalId].filter(Boolean).join(" ");
    words.textContent = `${tr("Unbound pick")}${label ? ` ${label}` : ""}`;
  } else if (failed) {
    words.textContent = tr(sentence);
  } else {
    words.textContent = sentence === "no source cited" ? tr("no source cited") : sentence;
  }
  el.appendChild(words);
  if (sentence === "no source cited" || sentence === "not available" || chain.unbound) {
    el.appendChild(pathwayButton("Re-Process", { id: "versions" }, { document: doc }));
  }
  if (!el.parentNode) host.appendChild(el);
  return el;
}
