/**
 * Factory rules on Platform Command (EVENT_FACTORY.md F4): which "a finished step starts the next"
 * rules are on for this project, what each does and who changed it last. An admin (the header's
 * /v1/me role on this project) sees Turn on / Turn off; the gateway's 403 stays the authority.
 * Rules start machine work only: the sealed sentence is shown above them. A 404 (no job database)
 * says the rules cannot run here; a viewer without a role on the project sees nothing.
 */

import { gatewayFetch } from "./gateway/client.js";
import { tr } from "./i18n.js";
import { pickDisplayRole } from "./identity_header.js";

export const FACTORY_RULES_ATTR = "data-factory-rules";

async function gatewayCall(path, init = {}) {
  const headers = { ...(init.headers || {}) };
  if (init.body) headers["Content-Type"] = "application/json";
  const r = await gatewayFetch(path, { mode: "cors", cache: "no-store", ...init, headers }, {
    panel: "factory_rules",
  });
  if (!r || !r.status) return { status: 0, body: null };
  let body = null;
  try {
    body = await r.json();
  } catch {
    body = null;
  }
  return { status: r.status, body };
}

/** Paint the rules (or the 404 line); nothing for any other answer. */
export function paintFactoryRules(host, reading, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  host.querySelector(`[${FACTORY_RULES_ATTR}]`)?.remove();
  const status = Number(reading?.status);
  if (status !== 200 && status !== 404) return null;
  const box = doc.createElement("section");
  box.setAttribute(FACTORY_RULES_ATTR, "1");
  box.style.cssText = "margin:8px 0;font-size:var(--lux-fs-sm, 0.875rem);line-height:1.4";
  const head = doc.createElement("strong");
  head.textContent = tr("Factory rules — a finished step starts the next");
  box.appendChild(head);
  const say = (text, muted = true) => {
    const p = doc.createElement("p");
    p.style.cssText = `margin:4px 0;color:${muted ? "var(--lux-text-muted, #9aa1ad)" : "inherit"}`;
    p.textContent = text;
    box.appendChild(p);
    return p;
  };
  if (status === 404) {
    say(tr("Factory rules cannot run on this gateway: it has no job database. Finished steps still wait for the 30-minute sweep."));
    host.appendChild(box);
    return box;
  }
  const body = reading.body || {};
  if (body.doctrine) say(String(body.doctrine));
  for (const rule of Array.isArray(body.rules) ? body.rules : []) {
    const row = say(`${rule.enabled ? tr("On") : tr("Off")} · ${String(rule.says || rule.rule)}`, false);
    row.dataset.factoryRule = String(rule.rule || "");
    if (rule.by && rule.at) say(tr("Changed by {who} · {when}").replace("{who}", rule.by).replace("{when}", rule.at));
    if (opts.canTurn && typeof opts.onTurn === "function") {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "versions-load-btn";
      btn.dataset.factoryRuleTurn = String(rule.rule || "");
      btn.textContent = rule.enabled ? tr("Turn off") : tr("Turn on →");
      btn.addEventListener("click", () => void opts.onTurn(String(rule.rule || ""), !rule.enabled));
      row.appendChild(doc.createTextNode(" "));
      row.appendChild(btn);
    }
  }
  const line = doc.createElement("p");
  line.dataset.factoryRulesStatus = "1";
  line.setAttribute("role", "status");
  line.style.cssText = "margin:4px 0;font-size:var(--lux-fs-xs, 0.8rem)";
  line.textContent = opts.statusText || "";
  box.appendChild(line);
  host.appendChild(box);
  return box;
}

/**
 * @param {{ host: HTMLElement, getProject: () => string, call?: typeof gatewayCall, document?: Document }} opts
 */
export function attachFactoryRules(opts) {
  const call = opts.call || gatewayCall;
  let epoch = 0;

  async function note(statusText = "") {
    const mine = ++epoch;
    const project = String(opts.getProject() || "").trim();
    if (!project) return clear();
    const q = encodeURIComponent(project);
    let reading;
    let canTurn = false;
    try {
      reading = await call(`/v1/runtime/factory-rules?project=${q}`);
      if (reading.status === 200) {
        const me = await call("/v1/me");
        canTurn = me.status === 200 && pickDisplayRole(me.body || {}, project) === "admin";
      }
    } catch {
      reading = { status: 0 };
    }
    if (mine !== epoch) return null;
    const current = String(opts.getProject() || "").trim();
    if (current !== project) {
      opts.host?.querySelector?.(`[${FACTORY_RULES_ATTR}]`)?.remove();
      return current ? note(statusText) : clear();
    }
    return paintFactoryRules(opts.host, reading, { document: opts.document, canTurn, statusText, onTurn: turn });

    async function turn(rule, enabled) {
      let got;
      try {
        got = await call(`/v1/runtime/factory-rules/${encodeURIComponent(rule)}?project=${q}`, {
          method: "PUT",
          body: JSON.stringify({ enabled }),
        });
      } catch (err) {
        got = { status: 0, body: { detail: String(err?.message || err) } };
      }
      if (got.status === 200) return note();
      const why = got.status === 403
        ? tr("Only an admin on this project turns a factory rule on or off.")
        : tr("Could not change the rule: {why}").replace("{why}", String(got.body?.detail || got.status));
      return note(why);
    }
  }

  function clear() {
    epoch += 1;
    opts.host?.querySelector?.(`[${FACTORY_RULES_ATTR}]`)?.remove();
    return null;
  }

  return { note, clear };
}

export default { FACTORY_RULES_ATTR, attachFactoryRules, paintFactoryRules };
