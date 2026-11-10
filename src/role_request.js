import { gatewayFetch as defaultGatewayFetch } from "./gateway/client.js";
import { tr } from "./i18n.js";

const _sentGroupKeys = new Map();

export function resetRoleRequestDedupeForTests() {
  _sentGroupKeys.clear();
}

export function buildRoleRequestGroupKey(opts = {}) {
  const project = String(opts.project || "_org").trim() || "_org";
  const bid = String(opts.bid || "*").trim() || "*";
  const circuit = String(opts.circuit || "intake").trim() || "intake";
  const role = String(opts.role || opts.committer || "member").trim() || "member";
  const requester = String(opts.requester || "me").trim() || "me";
  return `role_request:${project}:${bid}:${circuit}:${role}:${requester}`;
}

export async function submitRoleRequest(opts = {}) {
  const groupKey = buildRoleRequestGroupKey(opts);
  if (_sentGroupKeys.has(groupKey)) {
    return { ..._sentGroupKeys.get(groupKey), deduped: true };
  }
  const project = String(opts.project || "_org").trim() || "_org";
  const payload = {
    groupKey,
    project,
    bid: opts.bid || null,
    circuit: opts.circuit || "intake",
    role: opts.role || opts.committer || "member",
    verb: opts.verb || null,
    owner: opts.owner || null,
  };
  const fetcher = opts.gatewayFetch || defaultGatewayFetch;
  const path = `/v1/projects/${encodeURIComponent(project)}/role-requests`;
  let status = 0;
  let ok = false;
  try {
    const res = await fetcher(path, {
      method: "POST",
      idempotencyKey: groupKey,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    status = Number(res && res.status) || 0;
    ok = Boolean(res && res.ok);
  } catch {
    ok = false;
  }
  const item = {
    kind: "role_request",
    groupKey,
    project,
    bid: payload.bid,
    circuit: payload.circuit,
    role: payload.role,
    owner: payload.owner,
  };
  const record = { ok, deduped: false, groupKey, status, item };
  _sentGroupKeys.set(groupKey, record);
  return record;
}

export function paintRoleRefusalInline(host, opts = {}) {
  if (!host) return null;
  host.innerHTML = "";
  const owner = opts.owner || "the project owner";
  const committer = opts.committer || opts.role || "committer";
  const verb = opts.verb || "";
  const view = opts.view || "";
  const bid = opts.bid || "";

  const wrap = document.createElement("div");
  wrap.dataset.roleRefusal = verb ? "row7" : view ? "row5" : "row4";

  const text = document.createElement("span");
  if (verb) {
    text.textContent = tr("Only {committer} can {verb} here. {owner} names committers.")
      .replace("{committer}", committer)
      .replace("{verb}", verb)
      .replace("{owner}", owner);
  } else if (view && bid) {
    text.textContent = tr("This {view} on {bid} is not shared with you. {owner} assigns roles.")
      .replace("{view}", view)
      .replace("{bid}", bid)
      .replace("{owner}", owner);
  } else {
    text.textContent = tr("No bid is shared with you yet. {owner} assigns roles.").replace("{owner}", owner);
  }

  const btn = document.createElement("button");
  btn.type = "button";
  btn.dataset.askForRole = "true";
  btn.textContent = verb
    ? tr("Ask {owner}").replace("{owner}", owner)
    : tr("Ask for a role");

  btn.addEventListener("click", () => {
    void submitRoleRequest(opts).then((res) => {
      btn.textContent = tr("Asked {owner}").replace("{owner}", owner);
      btn.dataset.roleRequestGroupKey = res.groupKey;
    });
  });

  wrap.append(text, btn);
  host.appendChild(wrap);
  return wrap;
}
