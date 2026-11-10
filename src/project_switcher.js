/**
 * Project switcher — multi-project orchestration support.
 *
 * Enables users with access to multiple projects to switch between them
 * without logging out. Respects per-project role permissions from the ACL.
 *
 * Design:
 *   - Dropdown menu in identity header showing current project
 * - Fetches available projects from GET /v1/projects (filtered by user's access)
 * - Switching projects updates URL prefix and refreshes bid context
 * - Shows role pills for each project (what the user can do there)
 *   - Fail-open: if API unavailable, disable switcher and show only current project
 *
 * @typedef {"project_slug":string, "project_name":string, "roles":string[]}[]} Project
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import * as eventBus from "./event_bus.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { bidContext } from "./state/stores.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { setOpenBid } from "./state/open_bid.js";
import {
  fetchMultipleProjectStatuses,
  generateStatusBadges,
  enhanceProjectOptionText,
  injectStatusBadgeStyles,
} from "./project_switcher_status.js";

const PANEL_ID = "project-switcher";
const SWITCHER_ID = "project-switcher-dropdown";

let _container = null;

/**
 * Fetch available projects from the gateway.
 *
 * Returns `null` on a real fetch failure so the caller can paint an
 * honest error face — a failed list must never look like "no projects"
 * (ops-gap sweep 2026-09-01). Not-connected still resolves to `[]`
 * (the connect journey is owned by Chat/Welcome, not this strip).
 *
 * @returns {Promise<Project[]|null>} projects, [] when none/unconnected, null on failure
 */
async function fetchProjects() {
  try {
    const auth = await resolveGatewayAuth();
    if (!auth?.authorization) return [];
    const r = await fetchWithDeadline(gatewayUrl("/v1/projects"), {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return projectRows(await r.json());
  } catch (e) {
    console.error("Failed to fetch projects:", e);
    return null;
  }
}

/**
 * The gateway answers {projects:[{projectSlug,isLegacyFlat}]}
 * (gateway_manifest_routes.list_projects) — no bids. A legacy-flat project
 * always has the synthetic `_legacy` bid (it may hold real bids too: the switch
 * also opens Versions on that project, which lists them all).
 */
function projectRows(data) {
  const rows = Array.isArray(data?.projects) ? data.projects : [];
  return rows.map((row) => String(row?.projectSlug || "").trim()).filter(Boolean).map((slug, i) => ({
    project_slug: slug,
    project_name: slug,
    roles: [],
    bid_slugs: rows[i]?.isLegacyFlat ? ["_legacy"] : [],
  }));
}

/**
 * Get current project from the active bid context.
 *
 * @returns {string | null} Current project slug, or null if not applicable
 */
function projectSlugFromPrefix(raw) {
  const p = String(raw || "").trim().replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
  return (p[0] === "luxon" || p[0] === "luxon-bids") && p[1] ? p[1] : p.length === 2 ? p[0] : null;
}

function getCurrentProjectSlug() {
  try {
    const url = new URL(window.location.href);
    const pathParts = url.pathname.split("/").filter(Boolean);
    const projectIdx = pathParts.indexOf("projects");
    if (projectIdx >= 0 && pathParts[projectIdx + 1]) return pathParts[projectIdx + 1];
    const ctx = bidContext.get();
    return (
      String(ctx?.project || "").trim() ||
      projectSlugFromPrefix(ctx?.prefix || ctx?.keyPrefix) ||
      projectSlugFromPrefix(url.searchParams.get("prefix")) ||
      null
    );
  } catch {
    return null;
  }
}

/**
 * Switch to a different project.
 *
 * @param {string} projectSlug - The project to switch to
 * @param {string[]} bidSlugs - Optional list of available bids in the project
 */
function switchToProject(projectSlug, bidSlugs = []) {
  try {
    const currentSlug = getCurrentProjectSlug();
    if (currentSlug === projectSlug) return;

    const newUrl = new URL(window.location.href);
    const pathParts = newUrl.pathname.split("/").filter(Boolean);
    const projectIdx = pathParts.indexOf("projects");

    // Legacy pathname URLs keep the existing replacement.
    if (projectIdx >= 0) {
      if (!bidSlugs || bidSlugs.length === 0) {
        console.warn(`No bids available in project "${projectSlug}"`);
        return;
      }
      const targetBid = bidSlugs[0];
      if (projectIdx + 2 < pathParts.length) {
        pathParts[projectIdx + 1] = projectSlug;
        pathParts[projectIdx + 2] = targetBid;
        newUrl.pathname = pathParts.join("/");
        window.location.href = newUrl.toString();
      }
      return;
    }

    // SPA shell (?shell=panes or ?prefix=...) has no /projects segment.
    const targetBid = (Array.isArray(bidSlugs) && bidSlugs[0])
      ? String(bidSlugs[0]).trim()
      : "_legacy";
    const ctx = bidContext.get() || {};
    const curPrefix = String(ctx.prefix || ctx.keyPrefix || "").trim();
    const root = curPrefix.startsWith("luxon-bids/") ? "luxon-bids" : "luxon";
    const prefix = targetBid && targetBid !== "_legacy"
      ? `${root}/${projectSlug}/${targetBid}`
      : `${root}/${projectSlug}/_legacy`;
    const bus = window.eventBus || eventBus;
    const next = { project: projectSlug, bid: targetBid, prefix, keyPrefix: prefix, source: "project_switcher" };
    if (setOpenBid(next, { panel: "versions" }).reload) return;
    bus.publish("request:open_panel", {
      id: "versions",
      project: projectSlug,
      source: "project_switcher",
    });
  } catch (e) {
    console.error("Failed to switch project:", e);
  }
}

/**
 * Format role names into pill labels.
 *
 * @param {string[]} roles - Role names
 * @returns {string} Formatted pill text
 */
function formatRolePill(roles) {
  if (!roles || roles.length === 0) return tr("No access");
  const roleLabels = {
    admin: tr("Admin"),
    approver: tr("Approver"),
    operator: tr("Operator"),
    viewer: tr("Viewer"),
  };
  return roles.map((r) => roleLabels[r.toLowerCase()] || r).join(" · ");
}

/**
 * Render the project switcher dropdown.
 *
 * @param {Project[]} projects - List of available projects
 * @param {string | null} currentSlug - Current project slug
 * @param {Map<string, Object>} projectStatuses - Map of project slug to status summary
 * @param {(slug: string) => void} onSelect - Callback when project is selected
 * @returns {HTMLElement}
 */
function renderProjectSwitcher(projects, currentSlug, projectStatuses, onSelect) {
  const container = document.createElement("div");
  container.id = SWITCHER_ID;
  container.className = "project-switcher";

  const wrapper = document.createElement("div");
  wrapper.className = "project-switcher-wrapper";
  container.appendChild(wrapper);

  const dropdown = document.createElement("select");
  dropdown.id = SWITCHER_ID;
  dropdown.className = "project-switcher-dropdown";
  dropdown.setAttribute("aria-label", tr("Switch project"));
  wrapper.appendChild(dropdown);

  // Add current project indicator
  const currentLabel = document.createElement("span");
  currentLabel.className = "project-switcher-current-label";
  currentLabel.textContent = currentSlug ? `${tr("Project")}: ${currentSlug}` : tr("No project");
  wrapper.appendChild(currentLabel);

  // Add status badges container
  const statusBadges = document.createElement("div");
  statusBadges.className = "project-switcher-status-row";
  
  // Get status for current project
  const currentStatus = projectStatuses.get(currentSlug);
  if (currentStatus) {
    statusBadges.replaceChildren(generateStatusBadges(currentStatus));
  }
  wrapper.appendChild(statusBadges);

  // Add options
  const projectsToRender = currentSlug
    ? [
        { project_slug: currentSlug, project_name: tr("Current project"), roles: ["current"], bid_slugs: [] },
        ...projects.filter((p) => p.project_slug !== currentSlug),
      ]
    : [...projects];

  for (const project of projectsToRender) {
    const option = document.createElement("option");
    option.value = project.project_slug;
    
    // Get status for this project
    const status = projectStatuses.get(project.project_slug);
    const enhancedText = status ? enhanceProjectOptionText(project, status) : project.roles.length ? `${project.project_name} (${project.roles.join(", ")})` : project.project_name;
    
    option.textContent = enhancedText;
    dropdown.appendChild(option);
  }

  // Change handler
  dropdown.addEventListener("change", (e) => {
    const selected = projects.find((p) => p.project_slug === e.target.value);
    if (selected) {
      onSelect(selected);
    }
  });

  return container;
}

/**
 * Mount the project switcher in the identity header.
 *
 * @param {HTMLElement} host - The header host element
 * @returns {() => void} Cleanup function
 */
export function mountProjectSwitcher(host) {
  if (!host || typeof host.appendChild !== "function") {
    return () => {};
  }

  // Inject status badge styles
  injectStatusBadgeStyles();

  // Remove any existing switcher
  const existing = document.getElementById(PANEL_ID);
  if (existing) existing.remove();

  const container = document.createElement("div");
  container.id = PANEL_ID;
  container.className = "project-switcher";
  host.appendChild(container);
  _container = container;

  let mountedSwitcher = null;
  let projectStatuses = new Map();
  let statusRead = null; // { key, promise } — the project list the badges were read for
  let renderEpoch = 0, disposed = false;

  // Render function
  async function render() {
    const epoch = ++renderEpoch;
    const current = () => !disposed && epoch === renderEpoch && _container === container;
    try {
      const projects = await fetchProjects();
      if (!current()) return;
      const currentSlug = getCurrentProjectSlug();

      // Remove old switcher
      if (mountedSwitcher) mountedSwitcher.remove();

      // Fetch FAILED (null) — say so with the fix; a failed list must
      // never read as "no projects" (golden rule 4).
      if (projects === null) {
        container.innerHTML = "";
        const face = document.createElement("span");
        face.className = "project-switcher-error";
        face.setAttribute("role", "status");
        face.textContent = tr("Project list unavailable — check connection.") + " ";
        face.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
        container.appendChild(face);
        return;
      }

      // Status badges: one read per project LIST, not per bid switch — every
      // bid-context change re-renders, and each read costs a project dashboard.
      if (projects.length > 0) {
        const key = projects.map((p) => p.project_slug).join("\n");
        if (statusRead?.key !== key) {
          statusRead = { key, promise: fetchMultipleProjectStatuses(projects.map((p) => p.project_slug)) };
          const mine = statusRead;
          mine.promise.catch(() => { if (statusRead === mine) statusRead = null; });
        }
        const statuses = await statusRead.promise;
        if (!current()) return;
        projectStatuses = statuses;
      }

      // Empty tenant — name the first action (vertical sweep arrive).
      // Hiding the strip left a silent land; invite is other-org only.
      if (projects.length === 0) {
        container.innerHTML = "";
        const face = document.createElement("span");
        face.className = "project-switcher-empty";
        face.setAttribute("role", "status");
        face.textContent =
          tr("No projects published yet. Upload a Live Bid Package via Add Files first.") + " ";
        face.appendChild(pathwayButton(tr("Add files →"), { id: "bid_upload" }));
        container.appendChild(face);
        return;
      }

      mountedSwitcher = renderProjectSwitcher(projects, currentSlug, projectStatuses, (selected) => {
        // No named bid: Versions opens ON the picked project and the person picks
        // the bid there — never a context naming a bid that does not exist.
        if (!selected.bid_slugs.length) {
          (window.eventBus || eventBus).publish("request:open_panel", {
            id: "versions", project: selected.project_slug, source: "project_switcher",
          });
        } else switchToProject(selected.project_slug, selected.bid_slugs);
      });

      container.appendChild(mountedSwitcher);
    } catch (e) {
      if (!current()) return;
      console.error("Failed to render project switcher:", e);
      container.innerHTML = "";
    }
  }

  render();
  const unsubBid = subscribeBidContext({ refresh: () => void render() });

  return () => {
    disposed = true;
    renderEpoch++;
    unsubBid();
    if (mountedSwitcher) mountedSwitcher.remove();
    container.remove();
    if (_container === container) _container = null;
  };
}

/**
 * Test-only exports.
 */
export const _TEST_fetchProjects = fetchProjects;
export const _TEST_getCurrentProjectSlug = getCurrentProjectSlug;
export const _TEST_switchToProject = switchToProject;
export const _TEST_formatRolePill = formatRolePill;
