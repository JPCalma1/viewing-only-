import { fetchWithDeadline } from "./fetch_deadline.js";
import { formatDecimal } from "./format.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";

/**
 * Project Switcher Enhancement — Status badges for learning, CPC, GPU.
 * 
 * This module provides functions to enhance the project switcher with status indicators:
 * - 🧠 Learning status (prompts learned, improvement rate)
 * - CPC leftover sprints are not a taught health badge (hidden)
 * - ⚡ GPU status (availability)
 * 
 * Used by project_switcher.js to display project-level metrics in the switcher.
 */

/**
 * Fetch project status summary for a single project.
 * 
 * This provides a lightweight status overview for the project switcher,
 * using the dedicated status-summary endpoint to avoid fetching full dashboard data.
 * 
 * @param {string} projectSlug - Project slug
 * @returns {Promise<Object>} Project status summary
 */
async function fetchProjectStatusSummary(projectSlug) {
  try {
    // The gateway owns this read (api/project_switcher_status.py) — never the page origin.
    const auth = await resolveGatewayAuth();
    if (!auth?.authorization) return null;
    const response = await fetchWithDeadline(gatewayUrl(`/v1/projects/${encodeURIComponent(projectSlug)}/status-summary`), {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch project status: ${response.statusText}`);
    }
    const status = await response.json();
    
    // If status indicates error, return null
    if (status.error || !status.available) {
      return null;
    }
    
    return status;
  } catch (error) {
    console.error(`Failed to fetch project status for ${projectSlug}:`, error);
    // Return null to indicate status unavailable
    return null;
  }
}

/**
 * Fetch status for multiple projects in parallel.
 * 
 * @param {string[]} projectSlugs - Array of project slugs
 * @returns {Promise<Map<string, Object>>} Map of project slug to status
 */
async function fetchMultipleProjectStatuses(projectSlugs) {
  if (!projectSlugs || projectSlugs.length === 0) {
    return new Map();
  }
  
  const statusPromises = projectSlugs.map(async (slug) => {
    const status = await fetchProjectStatusSummary(slug);
    return [slug, status];
  });
  
  const results = await Promise.all(statusPromises);
  return new Map(results.filter(([slug, status]) => status !== null));
}

/**
 * Generate status badge HTML for a project.
 * 
 * Shows up to 2 taught badges: learning, GPU (CPC leftover omitted)
 * 
 * @param {Object} status - Project status summary
 * @returns {string} HTML string for status badges
 */
/** Blessed pill — setAttribute so className sites stay flat or fall. */
function reading(extraCls, text, title) {
  const node = document.createElement("span");
  node.setAttribute("class", extraCls ? `luxon-pill ${extraCls}` : "luxon-pill");
  if (text != null) node.textContent = text;
  if (title) node.title = title;
  return node;
}

function generateStatusBadges(status) {
  const frag = document.createDocumentFragment();
  if (!status) {
    frag.appendChild(reading("status-loading", "…", "Loading status…"));
    return frag;
  }

  if (status.learning?.enabled) {
    const rate = status.learning.improvement_rate;
    const rateLabel = rate == null ? "improvement not measured" : `${formatDecimal(rate * 100, 0)}% improvement`;
    const learningTitle = `Prompt Learning: ${status.learning.prompts_learned} prompts, ${status.learning.best_prompts_count} best prompts, ${rateLabel}`;
    frag.appendChild(reading("status-learning", "🧠", learningTitle));
  }

  if (status.gpu?.enabled) {
    const gpuClass = status.gpu.available ? "status-gpu" : "status-gpu-unavailable";
    const latency = status.gpu.avg_response_time;
    const latencyLabel = latency == null ? "latency not measured" : `${formatDecimal(latency, 0)}ms avg`;
    const gpuTitle = `GPU: ${status.gpu.available ? "Available" : "Unavailable"} (${status.gpu.bids_with_gpu}/${status.total_bids} bids, ${latencyLabel})`;
    frag.appendChild(reading(gpuClass, status.gpu.available ? "⚡" : "⚡️", gpuTitle));
  }

  if (!frag.childNodes.length) {
    frag.appendChild(reading("status-inactive", "⊘", "No active features"));
  }
  return frag;
}

/**
 * Get color for velocity grade.
 * 
 * @param {string} grade - Velocity grade (A/B/C/D/N/A)
 * @returns {string} CSS color
 */
function getVelocityGradeColor(grade) {
  const gradeColors = {
    'A': 'var(--lux-go, #5ec06d)',
    'B': 'var(--lux-gen, #b98cff)',
    'C': 'var(--lux-teal, #46c7b8)',
    'D': 'var(--lux-act, #e95c5c)',
    'N/A': 'var(--lux-text-muted, #9aa1ad)',
  };
  return gradeColors[grade] || gradeColors['N/A'];
}

/**
 * Generate velocity grade badge HTML.
 * 
 * @param {Object} status - Project status summary
 * @returns {string} HTML string for velocity grade badge
 */
function generateVelocityGradeBadge(status) {
  const empty = !status || !status.total_bids || status.total_bids === 0;
  const node = reading(
    "",
    empty ? "N/A" : "not available",
    empty ? "" : "Velocity grade not available",
  );
  node.setAttribute("data-velocity", "");
  node.style.background = "var(--lux-text-muted, #9aa1ad)";
  return node;
}

/**
 * Enhance project option text with status information.
 * 
 * @param {Object} project - Project object from /v1/projects
 * @param {Object} status - Project status summary
 * @returns {string} Enhanced option text
 */
function enhanceProjectOptionText(project, status) {
  const baseText = project.roles?.length ? `${project.project_name} (${project.roles.join(", ")})` : project.project_name;
  
  if (!status) {
    return baseText;
  }
  
  const statusParts = [];
  
  if (status.learning.enabled) {
    statusParts.push(`${status.learning.prompts_learned} prompts`);
  }
  
  if (status.gpu.enabled && status.gpu.available) {
    statusParts.push('GPU');
  }
  
  if (statusParts.length > 0) {
    return `${baseText} — ${statusParts.join(', ')}`;
  }
  
  return baseText;
}

/**
 * Enhance project list item with status badges.
 * 
 * This is used when rendering a custom project list (not a native select).
 * 
 * @param {Object} project - Project object
 * @param {Object} status - Project status summary
 * @param {string} currentSlug - Current project slug
 * @returns {HTMLElement} Enhanced list item
 */
function createEnhancedProjectListItem(project, status, currentSlug) {
  const li = document.createElement('li');
  li.className = 'project-list-item';
  if (project.project_slug === currentSlug) {
    li.classList.add('current');
  }
  
  // Project name and roles
  const info = document.createElement('div');
  info.className = 'project-info';
  
  const name = document.createElement('span');
  name.className = 'project-name';
  name.textContent = project.project_name;
  info.appendChild(name);
  
  const roles = document.createElement('span');
  roles.className = 'project-roles';
  roles.textContent = project.roles.join(', ');
  info.appendChild(roles);
  
  li.appendChild(info);
  
  // Status badges
  const badges = document.createElement('div');
  badges.className = 'project-status-row';
  badges.replaceChildren(generateStatusBadges(status));
  li.appendChild(badges);
  
  // Click handler
  li.addEventListener('click', () => {
    // Trigger project switch
    const event = new CustomEvent('project-switch', { 
      detail: { 
        project: project,
        status: status
      }
    });
    document.dispatchEvent(event);
  });
  
  return li;
}

/**
 * CSS styles for status badges.
 * 
 * Add this to your stylesheet or inject dynamically.
 */
const statusBadgeStyles = `
.status-cpc {
  background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
  box-shadow: 0 2px 4px rgba(240, 147, 251, 0.3);
}

.status-gpu {
  background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
  box-shadow: 0 2px 4px rgba(79, 172, 254, 0.3);
}

.status-gpu-unavailable {
  background: linear-gradient(135deg, #fa709a 0%, #fee140 100%);
  box-shadow: 0 2px 4px rgba(250, 112, 154, 0.3);
  opacity: 0.7;
}

.status-inactive {
  background: var(--lux-bg-2, #1e293b);
  color: var(--lux-text-muted, #9aa1ad);
  opacity: 0.5;
}

.status-loading {
  background: var(--lux-border, #2c2f36);
  color: var(--lux-text-muted, #9aa1ad);
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.project-list-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  margin-bottom: 4px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.2s;
}

.project-list-item:hover {
  background: var(--lux-bg-2, #1e293b);
}

.project-list-item.current {
  background: var(--lux-gen, #b98cff)20;
  border-left: 3px solid var(--lux-gen, #b98cff);
}

.project-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.project-name {
  font-weight: 600;
  color: var(--lux-text, #e5e7eb);
}

.project-roles {
  font-size: var(--lux-fs-xs, 0.8rem);
  color: var(--lux-text-muted, #9aa1ad);
}

`;

/**
 * Inject status badge styles into the document.
 */
function injectStatusBadgeStyles() {
  if (document.getElementById('project-switcher-status-styles')) {
    return; // Already injected
  }
  
  const style = document.createElement('style');
  style.id = 'project-switcher-status-styles';
  style.textContent = statusBadgeStyles;
  document.head.appendChild(style);
}

// Export functions for use in project_switcher.js
export {
  fetchProjectStatusSummary,
  fetchMultipleProjectStatuses,
  generateStatusBadges,
  generateVelocityGradeBadge,
  enhanceProjectOptionText,
  createEnhancedProjectListItem,
  injectStatusBadgeStyles,
  getVelocityGradeColor,
};