/**
 * Vendor Dashboard Panel - self-service portal for vendor partners.
 *
 * Leftover / not-yet-mounted: `createVendorDashboardPanel` is unit-tested and
 * `maybeCreateVendorDashboard` is test-only. There is no `#vendor-dashboard`
 * in index.html, and this panel is not registered in the drawer. Live vendor
 * doors are Vendor Catalog (`#vendor_catalog_panel`) and vendor self-register
 * (`#vendor_self_register_panel`). Do not mount this as a new dashboard.
 *
 * This panel provides vendors with a comprehensive dashboard to manage their profile,
 * product catalog, opportunities, performance metrics, and recommended training.
 *
 * It's designed as the primary landing surface for vendor users after authentication,
 * providing immediate visibility into their portal experience.
 */

import { tr } from "./i18n.js";
import { getUserRole, isFeatureAvailable } from "./role_detection.js";
import { getRoleOnboardingStatus } from "./role_specific_onboarding.js";
import { cadenceCardModel } from "./state/axonometric_cadence.js";
import { pathwayButton } from "./pathway_button.js";
import { paintVacant } from "./ui/vacant.js";
import { buildSelfCatalogUploadSection } from "./vendor_self_catalog_form.js";

/**
 * Read the live axonometric-cadence scorecard (exposed by the headless probe on
 * `window.__luxonAxoCadence`) and shape it for this role. Fully defensive: when
 * the probe hasn't mounted or there is no signal yet, returns a "no signal"
 * model so the dashboard shows "Not yet measured" instead of breaking.
 *
 * @param {string} [roleId]
 */
function readAxoCadenceModel(roleId) {
  try {
    const fn = typeof window !== "undefined" ? window.__luxonAxoCadence : null;
    const summary = typeof fn === "function" ? fn() : null;
    return cadenceCardModel(summary, roleId);
  } catch {
    return cadenceCardModel(null, roleId);
  }
}

/**
 * Vendor dashboard data model
 * @typedef {object} VendorDashboardData
 */

/**
 * Render an access-denied message when the current user cannot open the
 * vendor dashboard (e.g. proficiency level has not unlocked it yet).
 *
 * @param {HTMLElement} container - Container element to render into
 */
function renderAccessDeniedMessage(container) {
  if (!container) {
    return;
  }
  const notice = document.createElement("div");
  notice.className = "vendor-dashboard-access-denied";
  notice.style.cssText = `
    padding: 24px;
    text-align: center;
    color: var(--lux-text-muted, #9aa0a6);
    font: 13px/1.5 system-ui, sans-serif;
  `;
  notice.appendChild(
    Object.assign(document.createElement("div"), {
      style: "font-weight:600;color:var(--lux-text, #e8eaed);margin-bottom:4px;",
      textContent: tr("Vendor dashboard not available yet"),
    }),
  );
  notice.appendChild(
    Object.assign(document.createElement("div"), {
      textContent: tr("Complete onboarding to unlock your vendor dashboard."),
    }),
  );
  notice.appendChild(pathwayButton("Open Help →", { id: "help" }));
  container.appendChild(notice);
}

/**
 * Create and render the vendor dashboard panel.
 *
 * @param {HTMLElement} container - Container element to render into
 * @returns {object} Panel controller with lifecycle methods
 */
export function createVendorDashboardPanel(container) {
  const userRole = getUserRole();
  const onboardingStatus = getRoleOnboardingStatus();
  
  // Check if user has access to vendor dashboard
  const canAccessVendorDashboard = isFeatureAvailable('vendor_dashboard');
  
  if (!canAccessVendorDashboard) {
    renderAccessDeniedMessage(container);
    return null;
  }
  
  // Create panel structure
  const panel = document.createElement("div");
  panel.className = "vendor-dashboard-panel";
  panel.style.cssText = `
    position: relative;
    width: 100%;
    max-width: 1200px;
    height: 100%;
    overflow-y: auto;
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    background: var(--lux-surface-raised, #1f232b);
    color: var(--lux-text, #e8eaed);
    font: 13px/1.5 system-ui, sans-serif;
  `;
  
  // Create header
  const header = createVendorDashboardHeader(userRole);
  panel.appendChild(header);
  
  // Create main dashboard sections
  const mainContent = document.createElement("div");
  mainContent.className = "vendor-dashboard-content";
  mainContent.style.cssText = `
    display: flex;
    flex-direction: column;
    gap: 20px;
    flex: 1;
    min-height: 0;
  `;
  
  // Add sections based on onboarding progress
  const progress = onboardingStatus.progress;
  
  if (progress.started && progress.percentage < 100) {
    const progressSection = createOnboardingProgressSection(progress);
    mainContent.appendChild(progressSection);
  }
  
  // Bound-vendor catalog CSV upload (POST /v1/vendors/me/catalog) — #catalog-upload
  mainContent.appendChild(buildSelfCatalogUploadSection());
  // V9: quote an RFQ and declare what the reply meets (POST /v1/vendors/me/quotes) — #quote-rfq
  const quoteSlot = document.createElement("div");
  mainContent.appendChild(quoteSlot);
  void import("./vendor_self_quote_form.js").then((m) => quoteSlot.replaceWith(m.buildSelfQuoteSection()));

  // Add opportunity management section (always show)
  const opportunitiesSection = createOpportunitiesSection();
  mainContent.appendChild(opportunitiesSection);
  
  // Add performance section if user has completed onboarding
  if (onboardingStatus.state === 'completed') {
    const performanceSection = createPerformanceSection(userRole && userRole.roleId);
    mainContent.appendChild(performanceSection);
  } else {
    const previewSection = createPerformancePreviewSection();
    mainContent.appendChild(previewSection);
  }
  
  // Add recommended training section
  if (onboardingStatus.recommendations.length > 0) {
    const trainingSection = createRecommendedTrainingSection(onboardingStatus.recommendations);
    mainContent.appendChild(trainingSection);
  }
  
  panel.appendChild(mainContent);
  container.appendChild(panel);
  
  // Return panel controller
  return {
    element: panel,
    destroy: () => {
      panel.remove();
    },
    update: () => {
      updateVendorDashboardContent(panel, userRole, getRoleOnboardingStatus());
    },
    getStatus: getRoleOnboardingStatus
  };
}

/**
 * Create vendor dashboard header with user info and key actions.
 *
 * @param {object} userRole - User role information
 * @returns {HTMLElement} Header element
 */
function createVendorDashboardHeader(userRole) {
  const header = document.createElement("div");
  header.className = "vendor-dashboard-header";
  header.style.cssText = `
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--lux-border, #3a3f48);
  `;
  
  // Left side: user info and role
  const leftSection = document.createElement("div");
  leftSection.style.cssText = "display: flex; align-items: center; gap: 12px;";
  
  const avatar = document.createElement("div");
  avatar.className = "vendor-avatar";
  avatar.textContent = userRole.roleId ? userRole.roleId.charAt(0).toUpperCase() : "V";
  avatar.style.cssText = `
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--lux-move-bg, #2c5fb8);
    color: var(--lux-move-fg, #9bd3ff);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 600;
    font-size: var(--lux-fs-sm, 0.875rem);
  `;
  
  const userInfo = document.createElement("div");
  userInfo.className = "vendor-user-info";
  userInfo.innerHTML = `
    <div style="font-weight:600; font-size: var(--lux-fs-sm, 0.875rem); margin-bottom: 2px;">
      ${tr('Vendor Partner')}
    </div>
    <div style="font-size: var(--lux-fs-xs, 0.8rem); color: var(--lux-text-muted, #9aa0a6);">
      ${userRole.roleClass?.displayName || tr('Partner')}
    </div>
  `;
  
  leftSection.appendChild(avatar);
  leftSection.appendChild(userInfo);
  
  // Right side: key actions
  const rightSection = document.createElement("div");
  rightSection.style.cssText = "display: flex; gap: 8px; align-items: center;";
  
  const statusChip = createStatusChip(userRole.proficiencyLevel);
  rightSection.appendChild(statusChip);
  
  // Settings → Chat (gateway connection). Explicit type=button — a bare
  // button defaults to type=submit and would submit any enclosing form.
  const settingsBtn = document.createElement("button");
  settingsBtn.type = "button";
  settingsBtn.className = "vendor-action-button vendor-settings";
  settingsBtn.textContent = "Settings";
  settingsBtn.title = tr("Open Chat → Settings for gateway connection");
  settingsBtn.onclick = () => {
    try {
      window.eventBus?.publish("request:open_panel", {
        id: "chat",
        source: "vendor_dashboard",
      });
    } catch {
      /* best-effort */
    }
  };
  rightSection.appendChild(settingsBtn);
  
  // Help button (explicit type=button, same reason as Settings above).
  const helpBtn = document.createElement("button");
  helpBtn.type = "button";
  helpBtn.className = "vendor-action-button vendor-help";
  helpBtn.textContent = "Help";
  helpBtn.onclick = () => openVendorHelp();
  rightSection.appendChild(helpBtn);
  
  header.appendChild(leftSection);
  header.appendChild(rightSection);
  
  return header;
}

/**
 * Create onboarding progress section for the vendor dashboard.
 *
 * @param {object} progress - Onboarding progress data
 * @returns {HTMLElement} Progress section element
 */
function createOnboardingProgressSection(progress) {
  const section = document.createElement("div");
  section.className = "vendor-dashboard-section vendor-onboarding";
  
  const sectionHeader = document.createElement("h3");
  sectionHeader.textContent = tr("Onboarding Progress");
  sectionHeader.style.cssText = "margin: 0 0 8px 0; font-size: var(--lux-fs-sm, 0.875rem); font-weight: 600; color: var(--lux-text, #e8eaed);";
  section.appendChild(sectionHeader);
  
  const progressContainer = document.createElement("div");
  progressContainer.className = "onboarding-progress-container";
  progressContainer.style.cssText = `
    display: flex;
    flex-direction: column;
    gap: 12px;
    background: rgba(42, 46, 55, 0.3);
    padding: 12px;
    border-radius: 6px;
  `;
  
  // Progress bar
  const progressBar = document.createElement("div");
  progressBar.className = "onboarding-progress-bar";
  
  const progressFill = document.createElement("div");
  progressFill.className = "onboarding-progress-fill";
  progressFill.style.width = `${progress.percentage}%`;
  progressFill.style.background = progress.percentage >= 100 
    ? "var(--lux-go-bg, #1f4f3a)" 
    : progress.percentage >= 70 
      ? "var(--lux-check-bg, #3a3520)" 
      : "var(--lux-hold-bg, #f0d9a8)";
  
  progressBar.appendChild(progressFill);
  
  const progressText = document.createElement("div");
  progressText.className = "onboarding-progress-text";
  // Honest count, never an invented percentage.
  progressText.textContent = `${progress.completedSteps.length} of ${progress.totalSteps} onboarding steps done`;
  
  progressContainer.appendChild(progressBar);
  progressContainer.appendChild(progressText);
  
  // Step list
  if (progress.completedSteps.length > 0 || progress.currentStep) {
    const stepList = document.createElement("div");
    stepList.className = "onboarding-steps-list";
    
    // Show completed steps
    progress.completedSteps.forEach(stepId => {
      const stepItem = document.createElement("div");
      stepItem.className = "onboarding-step-item completed";
      stepItem.textContent = `✓ ${stepId}`;
      stepList.appendChild(stepItem);
    });
    
    // Show current step if any
    if (progress.currentStep) {
      const currentItem = document.createElement("div");
      currentItem.className = "onboarding-step-item current";
      currentItem.textContent = `→ ${progress.currentStep.id}: ${progress.currentStep.title}`;
      stepList.appendChild(currentItem);
    }
    
    progressContainer.appendChild(stepList);
  }
  
  section.appendChild(progressContainer);
  return section;
}

/**
 * Create opportunities management section for the vendor dashboard.
 *
 * @returns {HTMLElement} Opportunities section element
 */
function createOpportunitiesSection() {
  const section = document.createElement("div");
  section.className = "vendor-dashboard-section vendor-opportunities";
  
  const sectionHeader = document.createElement("h3");
  sectionHeader.textContent = tr("Opportunities");
  sectionHeader.style.cssText = "margin: 0 0 8px 0; font-size: var(--lux-fs-sm, 0.875rem); font-weight: 600; color: var(--lux-text, #e8eaed);";
  section.appendChild(sectionHeader);
  
  const content = document.createElement("div");
  content.className = "opportunities-content";
  
  const vacant = paintVacant({
    does: tr("You have no open opportunities yet."),
    next: tr(
      "Keep your catalog current so matching projects can surface opportunities here.",
    ),
    basis: "honest vacant",
    pathway: pathwayButton("Open Vendors →", { id: "vendor_catalog" }),
    document,
  });
  if (vacant) content.appendChild(vacant);
  
  section.appendChild(content);
  return section;
}

/**
 * Create performance section for the vendor dashboard.
 *
 * @returns {HTMLElement} Performance section element
 */
function createPerformanceSection(roleId) {
  const section = document.createElement("div");
  section.className = "vendor-dashboard-section vendor-performance";
  
  const sectionHeader = document.createElement("h3");
  sectionHeader.textContent = tr("Performance Metrics");
  sectionHeader.style.cssText = "margin: 0 0 8px 0; font-size: var(--lux-fs-sm, 0.875rem); font-weight: 600; color: var(--lux-text, #e8eaed);";
  section.appendChild(sectionHeader);
  
  const metricsGrid = document.createElement("div");
  metricsGrid.className = "performance-metrics-grid";
  metricsGrid.style.cssText = `
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
    margin-bottom: 16px;
  `;
  
  // Only real signals — never invent delivery/quality/tier numbers.
  const na = tr("Not available");
  const metrics = [
    { label: tr("On-time Delivery"), value: na, color: "var(--lux-info-bg, #2a3544)" },
    { label: tr("Quality Rating"), value: na, color: "var(--lux-info-bg, #2a3544)" },
    { label: tr("Communication"), value: na, color: "var(--lux-info-bg, #2a3544)" },
    { label: tr("Tier Status"), value: na, color: "var(--lux-info-bg, #2a3544)" },
    { label: tr("Total Orders"), value: na, color: "var(--lux-info-bg, #2a3544)" },
  ];

  // Axonometric coordination cadence — measured live when the probe has signal.
  const axo = readAxoCadenceModel(roleId);
  metrics.push({
    label: tr("Axonometric coordination"),
    value: axo.hasSignal
      ? `${axo.grade}${axo.orthoAtCommitPct != null ? ` · ${axo.orthoAtCommitPct}% in ortho` : ""}`
      : tr("Not yet measured"),
    color: axo.hasSignal ? "var(--lux-go-bg, #1f4f3a)" : "var(--lux-info-bg, #2a3544)",
  });

  metrics.forEach((metric) => {
    const metricCard = document.createElement("div");
    metricCard.className = "performance-metric-card";
    metricCard.style.cssText = `
    background: rgba(42, 46, 55, 0.3);
    border: 1px solid var(--lux-border, #3a3f48);
    border-radius: 6px;
    padding: 12px;
    `;

    const metricValue = document.createElement("div");
    metricValue.className = "metric-value";
    metricValue.textContent = metric.value;
    metricValue.style.cssText = `font-size: var(--lux-fs-lg, 1.125rem);font-weight:600;color:${metric.color};margin-bottom:2px;`;

    const metricLabel = document.createElement("div");
    metricLabel.textContent = metric.label;
    metricLabel.style.cssText = `font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted, #9aa0a6);margin-bottom:4px;`;

    metricCard.appendChild(metricValue);
    metricCard.appendChild(metricLabel);
    metricsGrid.appendChild(metricCard);
  });

  section.appendChild(metricsGrid);

  const honest = document.createElement("div");
  honest.className = "improvement-recommendations";
  honest.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-2, #b9c1cc);margin-top:8px;";
  honest.textContent = tr(
    "Delivery and quality scores are not available yet — open Purchase Orders for live order history.",
  );
  honest.appendChild(pathwayButton("Open Purchase Orders →", { id: "procurement" }));
  section.appendChild(honest);

  return section;
}

/**
 * Create performance preview section for users who haven't completed onboarding.
 *
 * @returns {HTMLElement} Preview section element
 */
function createPerformancePreviewSection() {
  const section = document.createElement("div");
  section.className = "vendor-dashboard-section vendor-performance-preview";
  
  const sectionHeader = document.createElement("h3");
  sectionHeader.textContent = tr('Performance Metrics');
  sectionHeader.style.cssText = "margin: 0 0 8px 0; font-size: var(--lux-fs-sm, 0.875rem); font-weight: 600; color: var(--lux-text, #e8eaed);";
  section.appendChild(sectionHeader);
  
  const preview = document.createElement("div");
  preview.className = "performance-preview";
  preview.style.cssText =
    "text-align:center;padding:24px;color:var(--lux-text-muted, #9aa0a6);";
  preview.appendChild(
    Object.assign(document.createElement("div"), {
      textContent: tr("Performance metrics unlock after onboarding"),
    }),
  );
  preview.appendChild(
    Object.assign(document.createElement("div"), {
      style: "font-size:var(--lux-fs-xs, 0.8rem);margin-top:8px;",
      textContent: tr(
        "Complete onboarding to unlock analytics. Scores stay unavailable until a live feed exists.",
      ),
    }),
  );
  preview.appendChild(pathwayButton("Open Help →", { id: "help" }));

  section.appendChild(preview);
  return section;
}

/**
 * Create recommended training section for the vendor dashboard.
 *
 * @param {Array} recommendations - Training recommendation objects
 * @returns {HTMLElement} Training section element
 */
function createRecommendedTrainingSection(recommendations) {
  const section = document.createElement("div");
  section.className = "vendor-dashboard-section vendor-training";
  
  const sectionHeader = document.createElement("h3");
  sectionHeader.textContent = tr('Recommended Training');
  sectionHeader.style.cssText = "margin: 0 0 8px 0; font-size: var(--lux-fs-sm, 0.875rem); font-weight: 600; color: var(--lux-text, #e8eaed);";
  section.appendChild(sectionHeader);
  
  const trainingList = document.createElement("div");
  trainingList.className = "training-list";
  
  recommendations.forEach(rec => {
    const trainingItem = document.createElement("div");
    trainingItem.className = "training-item";
    trainingItem.style.cssText = "display:flex;align-items:flex-start;gap:8px;margin-bottom:8px;";
    
    const iconSpan = document.createElement("span");
    iconSpan.textContent = getTrainingTypeIcon(rec.type);
    iconSpan.style.cssText = "font-size:var(--lux-fs-md, 1rem);line-height:1.4;";
    trainingItem.appendChild(iconSpan);
    
    const trainingInfo = document.createElement("div");
    trainingInfo.innerHTML = `
      <div style="font-weight:600;margin-bottom:2px;">${rec.title}</div>
      <div style="font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-2, #b9c1cc);margin-bottom:4px;">
        ${rec.description}
      </div>
    `;
    trainingItem.appendChild(trainingInfo);
    trainingList.appendChild(trainingItem);
  });
  
  section.appendChild(trainingList);
  
  return section;
}

/**
 * Get training type icon for a training type.
 *
 * @param {string} type - Training type identifier
 * @returns {string} Icon character
 */
function getTrainingTypeIcon(type) {
  const icons = {
    recommended_training: '📚',
    strategic_tools: '🎯',
    capacity_planning: '📊',
    relationship_management: '🤝',
    partnership_excellence: '⭐',
    onboarding: '🎓'
  };
  
  return icons[type] || '📚';
}

/**
 * Create status chip showing proficiency level.
 *
 * @param {string} proficiencyLevel - Proficiency level
 * @returns {HTMLElement} Status chip element
 */
function createStatusChip(proficiencyLevel) {
  const mark = document.createElement("span");
  const level = proficiencyLevel || "beginner";
  mark.className = "vendor-status-mark";
  mark.setAttribute("data-level", level);
  mark.textContent = level.charAt(0).toUpperCase() + level.slice(1);
  return mark;
}

/**
 * Update vendor dashboard content based on latest state.
 *
 * @param {HTMLElement} panel - Panel element
 * @param {object} userRole - User role information
 * @param {object} onboardingStatus - Onboarding status data
 */
function updateVendorDashboardContent(panel, userRole, onboardingStatus) {
  // Update header status chip
  const existingMark = panel.querySelector(".vendor-status-mark");
  if (existingMark) {
    const level = onboardingStatus.proficiencyLevel || "beginner";
    existingMark.setAttribute("data-level", level);
    existingMark.textContent = level.charAt(0).toUpperCase() + level.slice(1);
  }
  
  // Update progress section if present
  const progressSection = panel.querySelector('.vendor-onboarding');
  if (progressSection) {
    progressSection.style.display = onboardingStatus.progress.started && 
                                  onboardingStatus.progress.percentage < 100 ? 
                                  'block' : 'none';
  }
  
  // Update performance section based on completion
  const performanceSection = panel.querySelector('.vendor-performance');
  const previewSection = panel.querySelector('.vendor-performance-preview');
  
  if (performanceSection) {
    performanceSection.style.display = 'none';
  }
  
  if (previewSection) {
    previewSection.style.display = onboardingStatus.state === 'completed' ? 'none' : 'block';
  }
  
  // Update training section based on recommendations
  const trainingSection = panel.querySelector('.vendor-training');
  if (trainingSection) {
    const recommendations = onboardingStatus.recommendations;
    trainingSection.style.display = recommendations.length > 0 ? 'block' : 'none';
    
    if (recommendations.length > 0) {
      const existingList = trainingSection.querySelector('.training-list');
      if (existingList) {
        existingList.innerHTML = '';
        recommendations.forEach(rec => {
          const typeIcon = getTrainingTypeIcon(rec.type);
          const trainingItem = document.createElement("div");
          trainingItem.innerHTML = `
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <span style="font-size:var(--lux-fs-md, 1rem);">${typeIcon}</span>
              <div>
                <div style="font-weight:600;margin-bottom:2px;">${rec.title}</div>
                <div style="font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-2, #b9c1cc);margin-bottom:2px;">
                  ${rec.description}
                </div>
              </div>
            </div>
          `;
          existingList.appendChild(trainingItem);
        });
      }
    }
  }
}

/**
 * Open the real Help panel (same pathway as vacant chrome CTAs).
 */
function openVendorHelp() {
  try {
    window.eventBus?.publish("request:open_panel", { id: "help" });
  } catch {
    /* fail-open */
  }
}

/**
 * Destroy the vendor dashboard panel.
 */
function destroyVendorDashboard() {
  const panel = document.querySelector('.vendor-dashboard-panel');
  if (panel) {
    panel.remove();
  }
}

export default {
  createVendorDashboardPanel,
  destroyVendorDashboard,
  updateVendorDashboardContent
};