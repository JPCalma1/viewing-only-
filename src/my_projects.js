/**
 * My projects — thin ACL-assigned project picker for Platform Command.
 *
 * One job: list projects you may view, activate one (soft bid context), open
 * Platform Command. Not a cross-project portfolio dashboard.
 */

import { tr } from "./i18n.js";
import { rememberBidWorkspace } from "./bid_prefix_workspace.js";
import { pathwayButton } from "./pathway_button.js";
import { setOpenBid } from "./state/open_bid.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.type) node.type = opts.type;
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

function text(value) {
  return String(value == null ? "" : value).trim();
}

async function _gw(path, init = {}) {
  // On the call, so the entry graph does not take the gateway client.
  const { gatewayFetch } = await import("./gateway/client.js");
  try {
    return await gatewayFetch(path, init);
  } catch (err) {
    if (err && err.code === "no_gateway") throw new Error("Gateway not configured.");
    throw err;
  }
}

/**
 * @param {object|null|undefined} meProjectsPayload
 * @param {string} [currentProject]
 * @returns {{ scope: string, projects: object[], currentProject: string, emptyReason: string }}
 */
export function buildMyProjectsModel(meProjectsPayload, currentProject = "") {
  const payload =
    meProjectsPayload && typeof meProjectsPayload === "object" ? meProjectsPayload : {};
  const projects = Array.isArray(payload.projects) ? payload.projects : [];
  const scope = text(payload.scope) || (projects.length ? "assigned" : "assigned");
  let emptyReason = "";
  if (payload.disabled) emptyReason = "disabled";
  else if (!projects.length) emptyReason = "empty";
  return {
    scope,
    projects,
    currentProject: text(currentProject),
    emptyReason,
  };
}

/**
 * Prefer the bid with the highest versionCount; else first listed.
 * @param {Array<{ bidSlug?: string, versionCount?: number }>|null|undefined} bids
 * @returns {string}
 */
export function pickPreferredBidSlug(bids) {
  const list = Array.isArray(bids) ? bids.filter((b) => b && text(b.bidSlug)) : [];
  if (!list.length) return "";
  const ranked = list.slice().sort((a, b) => {
    const va = Number(a.versionCount) || 0;
    const vb = Number(b.versionCount) || 0;
    return vb - va;
  });
  return text(ranked[0].bidSlug);
}

/**
 * Build Spaces key prefix for a project/bid selection.
 * @param {string} project
 * @param {string} bid
 * @param {string} [currentPrefix]
 */
export function prefixForMyProject(project, bid, currentPrefix = "") {
  const current = text(currentPrefix).replace(/\/+$/, "");
  const root =
    current === "luxon-bids" || current.startsWith("luxon-bids/") ? "luxon-bids" : "luxon";
  const p = text(project);
  const b = text(bid);
  if (!p) return current;
  if (!b || b === "_legacy") {
    const curParts = current.split("/").filter(Boolean);
    const sameProject = curParts.length >= 3 && curParts[0] === root && curParts[1] === p;
    if (b === "_legacy" && sameProject && curParts[2] !== "_legacy") return current;
    if (b === "_legacy" && sameProject && curParts[2] === "_legacy") return `${root}/${p}/_legacy`;
    return `${root}/${p}`;
  }
  return `${root}/${p}/${b}`;
}

/** Fetch ACL ∩ Spaces project list. */
export async function fetchMyProjects() {
  const r = await _gw("/v1/me/projects");
  if (r.status === 404) return { disabled: true, projects: [], scope: "assigned" };
  if (r.status === 401 || r.status === 403) {
    const err = new Error(`HTTP ${r.status}`);
    err.status = r.status;
    throw err;
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.json();
}

async function fetchBidsForProject(project) {
  const r = await _gw(`/v1/projects/${encodeURIComponent(project)}/bids`);
  if (!r.ok) return [];
  const body = await r.json();
  return Array.isArray(body?.bids) ? body.bids : [];
}

/**
 * Soft-activate a project for Platform Command (bid context + open panel).
 * @param {string} projectSlug
 * @param {{ currentPrefix?: string, eventBus?: { publish?: Function } }} [opts]
 */
export async function activateProjectForCommand(projectSlug, opts = {}) {
  const project = text(projectSlug);
  if (!project) return { ok: false, reason: "no_project" };
  rememberBidWorkspace(project);
  const bus =
    opts.eventBus ||
    (typeof window !== "undefined" ? window.eventBus : null) ||
    null;
  const bids = await fetchBidsForProject(project);
  let bid = pickPreferredBidSlug(bids);
  if (!bid) {
    try {
      bus?.publish?.("request:open_panel", {
        id: "versions",
        project,
        source: "my_projects",
      });
    } catch {
      /* best-effort */
    }
    return { ok: false, reason: "no_bids", project };
  }
  const curParts = text(opts.currentPrefix).replace(/\/+$/, "").split("/").filter(Boolean);
  if (bid === "_legacy" && curParts.length >= 3 && curParts[1] === project && curParts[2] !== "_legacy") {
    bid = curParts[2];
  }
  const prefix = prefixForMyProject(project, bid, opts.currentPrefix || "");
  try {
    const ctx = { project, bid, prefix, keyPrefix: prefix, source: "my_projects" };
    if (setOpenBid(ctx, { panel: "manufacturing" }).reload) return { ok: true, project, bid, prefix, reload: true };
    bus?.publish?.("request:open_panel", {
      id: "manufacturing",
      source: "my_projects",
    });
  } catch {
    /* best-effort */
  }
  return { ok: true, project, bid, prefix };
}

/**
 * @param {HTMLElement|null} host
 * @param {{
 *   model: ReturnType<typeof buildMyProjectsModel>,
 *   onActivate?: (projectSlug: string) => void|Promise<void>,
 *   busyProject?: string,
 * }} opts
 */
export function renderMyProjectsPicker(host, opts = {}) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.myProjects = "1";

  const model = opts.model || buildMyProjectsModel(null);
  const head = el("div", {
    style: "display:flex;flex-wrap:wrap;align-items:baseline;gap:8px;margin:0 0 6px",
  });
  head.appendChild(
    el("strong", {
      text: tr("My projects"),
      style: "font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text,#e5e7eb)",
    }),
  );
  head.appendChild(
    el("span", {
      text:
        model.scope === "global"
          ? tr("Projects you can open (org-wide access). Pick one for Platform Command.")
          : tr("Only projects assigned to you. Pick one for Platform Command."),
      style: "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad)",
    }),
  );
  host.appendChild(head);

  if (model.emptyReason === "disabled") {
    host.appendChild(
      el("div", {
        cls: "vlink-why",
        text: tr("My projects is not available on this gateway."),
      }),
    );
    host.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
    return;
  }

  if (!model.projects.length) {
    host.appendChild(
      el("div", {
        cls: "vlink-why",
        text: tr(
          "No assigned projects yet — ask an admin to add you to a project ACL, or open Versions if you already have access.",
        ),
      }),
    );
    host.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
    host.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
    return;
  }

  const list = el("div", {
    style: "display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px",
  });
  for (const row of model.projects) {
    const slug = text(row?.projectSlug);
    if (!slug) continue;
    const active = slug === model.currentProject;
    const busy = slug === text(opts.busyProject);
    const roles = Array.isArray(row.roles) ? row.roles.filter(Boolean).join(", ") : "";
    const btn = el("button", {
      type: "button",
      text: active ? `${slug} · ${tr("open")}` : slug,
      title: roles
        ? `${slug} · ${roles}${row.isLegacyFlat ? " · legacy" : ""}`
        : slug,
      style:
        "border:1px solid var(--lux-border,#3a3d45);border-radius:6px;padding:5px 10px;" +
        "font:12px/1.3 inherit;cursor:pointer;" +
        (active
          ? "background:#1e3a5f;color:#9ecbff;font-weight:700"
          : "background:var(--lux-bg-2,#2a2d35);color:var(--lux-text,#e8e8e8)"),
    });
    btn.dataset.myProject = slug;
    btn.disabled = busy;
    btn.addEventListener("click", () => {
      if (typeof opts.onActivate === "function") void opts.onActivate(slug);
    });
    list.appendChild(btn);
  }
  host.appendChild(list);
}
