/**
 * Role detection and user profiling system for role-specific onboarding.
 *
 * This module extends the authentication system to provide role-based user
 * classification and progressive capability discovery. It integrates with the
 * existing Entra ID authentication while adding business role mapping.
 *
 * Why this module exists
 * ======================
 *
 * The generic onboarding experience doesn't serve different stakeholder groups
 * effectively. This module provides role detection, proficiency tracking, and
 * progressive feature unlocking to deliver personalized onboarding journeys.
 *
 * Design rules
 * ============
 *
 * 1. **Opt-in foundation.** Role detection only activates when auth is enabled
 *    and role mapping is configured via environment variables or API.
 * 2. **Graceful degradation.** If role detection fails, fall back to generic
 *    onboarding rather than blocking the user.
 * 3. **Session-scoped.** Role and proficiency data lives in sessionStorage
 *    for the current session, not persistent storage.
 * 4. **Progressive discovery.** Features unlock based on demonstrated
 *    proficiency, not just role assignment.
 */

import { getActiveAccount, isAuthEnabled } from "./auth.js";
import { dayOneCoachOn } from "./coach/day_one_coach.js";
import { credentialsAreFresh, subscribeAuthSession } from "./credential_session.js";
import { setPlannerCanApprove } from "./state/stores.js";

subscribeAuthSession((detail) => {
  if (detail?.type !== "logout") return;
  clearRoleData();
});

/**
 * Role class definitions matching the business classification.
 *
 * Each role class defines:
 * - roleId: Unique identifier for the role
 * - displayName: Human-readable name
 * - rank: Permission level (viewer < operator < approver < admin)
 * - primaryCapabilities: Core responsibilities for this role
 * - learningObjectives: What users should learn
 * - featurePermissions: What features they can access
 * - defaultProficiency: Starting capability level
 * @typedef {object} RoleClass
 */

const ROLE_CLASSES = Object.freeze({
  design_director: {
    roleId: "design_director",
    displayName: "Design Director",
    rank: "approver",
    primaryCapabilities: [
      "rcd_baseline_authoring",
      "governance_review",
      "step_approval",
      "release_gate_authority"
    ],
    learningObjectives: [
      "author_rcd_baseline",
      "review_governance",
      "approve_step_handoffs",
      "understand_design_impact"
    ],
    featurePermissions: [
      "rcd_window",
      "governance_panel",
      "step_decisions_drawer",
      "release_gate_controls"
    ],
    defaultProficiency: "beginner"
  },
  procurement: {
    roleId: "procurement",
    displayName: "Procurement",
    rank: "operator",
    primaryCapabilities: [
      "vendor_catalog_management",
      "rfq_creation",
      "po_workflow",
      "vendor_relationship_management"
    ],
    learningObjectives: [
      "manage_vendor_catalog",
      "create_rfqs",
      "manage_purchase_orders",
      "develop_vendor_relationships"
    ],
    featurePermissions: [
      "vendor_catalog_panel",
      "procurement_panel",
      "vendor_dashboard"
    ],
    defaultProficiency: "beginner"
  },
  commercial: {
    roleId: "commercial",
    displayName: "Commercial",
    rank: "operator",
    primaryCapabilities: [
      "boq_pricing_review",
      "market_intelligence",
      "cost_analysis",
      "commercial_risk_assessment"
    ],
    learningObjectives: [
      "review_boq_pricing",
      "use_market_intelligence",
      "assess_commercial_risks",
      "optimize_costs"
    ],
    featurePermissions: [
      "boq_panel",
      "market_intelligence_dashboard",
      "cost_analytics_tools"
    ],
    defaultProficiency: "beginner"
  },
  production: {
    roleId: "production",
    displayName: "Production",
    rank: "operator",
    primaryCapabilities: [
      "manufacturing_handoff",
      "factory_collaboration",
      "quality_management",
      "production_coordination"
    ],
    learningObjectives: [
      "manage_step_handoffs",
      "collaborate_with_factories",
      "track_quality",
      "coordinate_production"
    ],
    featurePermissions: [
      "step_decisions_drawer",
      "factory_collaboration_portal",
      "quality_management_tools"
    ],
    defaultProficiency: "beginner"
  },
  vendor: {
    roleId: "vendor",
    displayName: "Vendor",
    rank: "viewer",
    primaryCapabilities: [
      "profile_management",
      "catalog_management",
      "opportunity_responsiveness",
      "performance_tracking"
    ],
    learningObjectives: [
      "manage_vendor_profile",
      "manage_product_catalog",
      "respond_to_opportunities",
      "track_vendor_performance"
    ],
    featurePermissions: [
      "vendor_dashboard",
      "vendor_catalog_self_service",
      "opportunity_management"
    ],
    defaultProficiency: "beginner"
  },
  factory: {
    roleId: "factory",
    displayName: "Factory Partner",
    rank: "viewer",
    primaryCapabilities: [
      "capability_declaration",
      "bidding_workflow",
      "production_coordination",
      "performance_excellence"
    ],
    learningObjectives: [
      "declare_capabilities",
      "participate_in_bidding",
      "coordinate_production",
      "achieve_performance_excellence"
    ],
    featurePermissions: [
      "factory_dashboard",
      "rfq_bidding_system",
      "production_tracking"
    ],
    defaultProficiency: "beginner"
  }
});

/**
 * Proficiency levels for progressive capability discovery.
 * Each level has a minimum score threshold and unlocks specific features.
 * @typedef {object} ProficiencyLevel
 */

const PROFICIENCY_LEVELS = Object.freeze({
  beginner: {
    level: "beginner",
    description: "New to the platform, learning core capabilities",
    minScore: 0,
    unlockedFeatures: ["basic_navigation", "core_workflows"],
    recommendedTraining: ["complete_onboarding"]
  },
  intermediate: {
    level: "intermediate",
    description: "Comfortable with core workflows, developing advanced skills",
    minScore: 70,
    unlockedFeatures: ["basic_navigation", "core_workflows", "advanced_tools"],
    recommendedTraining: ["advanced_workflows", "best_practices"]
  },
  advanced: {
    level: "advanced",
    description: "Proficient with advanced capabilities, can mentor others",
    minScore: 90,
    unlockedFeatures: ["basic_navigation", "core_workflows", "advanced_tools", "strategic_features"],
    recommendedTraining: ["strategy_training", "leadership_skills"]
  },
  expert: {
    level: "expert",
    description: "Expert-level capabilities, contributes to platform improvement",
    minScore: 95,
    unlockedFeatures: ["basic_navigation", "core_workflows", "advanced_tools", "strategic_features", "innovation_tools"],
    recommendedTraining: ["innovation_workshops", "process_improvement"]
  }
});

/**
 * Session storage keys for role and onboarding state.
 */
const STORAGE_KEYS = Object.freeze({
  ROLE_ID: "luxon_role_id",
  ROLE_UPN: "luxon_role_upn",
  SECONDARY_ROLES: "luxon_secondary_roles",
  PROFICIENCY_LEVEL: "luxon_proficiency_level",
  ONBOARDING_PROGRESS: "luxon_onboarding_progress",
  ONBOARDING_STARTED: "luxon_onboarding_started",
  COMPLETED_STEPS: "luxon_completed_steps",
  ASSESSMENT_SCORE: "luxon_assessment_score"
});

function _upnKey(raw) {
  return String(raw || "").trim().toLowerCase();
}

function _bindRole(roleId, method, upn) {
  sessionStorage.setItem(STORAGE_KEYS.ROLE_ID, roleId);
  sessionStorage.setItem("luxon_detection_method", method);
  const bound = _upnKey(upn);
  if (bound) sessionStorage.setItem(STORAGE_KEYS.ROLE_UPN, bound);
  else sessionStorage.removeItem(STORAGE_KEYS.ROLE_UPN);
}

/**
 * Role mapping configuration - maps email domains or groups to roles.
 * In production, this would come from API or environment configuration.
 */
let roleMapping = {
  domains: {},
  groups: {},
  manualOverrides: {},
  orgDomain: "mdcc.com.ph",
};

/**
 * Initialize role detection with configuration from the gateway.
 *
 * @param {object} config - Role mapping configuration
 * @param {object} config.domains - Map email domains to roles
 * @param {object} config.groups - Map group names to roles
 * @param {object} config.manualOverrides - Manual user-to-role mappings
 * @param {string} [config.orgDomain] - Org email domain that defaults to commercial coaching
 */
export function initializeRoleDetection(config = {}) {
  if (!config || typeof config !== "object") {
    console.warn("[role-detection] Invalid config provided, using defaults");
    return;
  }

  roleMapping = {
    domains: config.domains || {},
    groups: config.groups || {},
    manualOverrides: config.manualOverrides || {},
    orgDomain: config.orgDomain || "mdcc.com.ph",
  };
}

/**
 * Detect the user's role based on their Entra account and configured mapping.
 *
 * Detection priority:
 * 1. Manual override (if user has explicit role assignment)
 * 2. Group membership (if user is in a mapped group)
 * 3. Email domain (if domain has default role)
 * 4. Default to generic viewer role
 *
 * @param {object} account - Entra account object
 * @returns {object} { primaryRole, secondaryRoles, detectionMethod }
 */
export function detectUserRole(account) {
  if (!account || !account.username) {
    return {
      primaryRole: null,
      secondaryRoles: [],
      detectionMethod: "no_account"
    };
  }
  
  const email = account.username.toLowerCase();
  const domain = email.split("@").pop();
  const username = email.split("@")[0];
  
  // Check for manual override
  if (roleMapping.manualOverrides[email]) {
    const overrideRole = roleMapping.manualOverrides[email];
    return {
      primaryRole: overrideRole,
      secondaryRoles: [],
      detectionMethod: "manual_override"
    };
  }
  
  // Check for group membership (would need group claims from token)
  if (account.idTokenClaims && account.idTokenClaims.groups) {
    const userGroups = account.idTokenClaims.groups;
    for (const group of userGroups) {
      if (roleMapping.groups[group]) {
        return {
          primaryRole: roleMapping.groups[group],
          secondaryRoles: [],
          detectionMethod: "group_membership"
        };
      }
    }
  }
  
  // Check for domain-based mapping
  if (roleMapping.domains[domain]) {
    const domainRole = roleMapping.domains[domain];
    return {
      primaryRole: domainRole,
      secondaryRoles: [],
      detectionMethod: "domain_mapping"
    };
  }
  
  // Default role based on email patterns
  if (email.includes("director") || email.includes("architect") || email.includes("design")) {
    return {
      primaryRole: "design_director",
      secondaryRoles: [],
      detectionMethod: "email_pattern"
    };
  }
  
  if (email.includes("procurement") || email.includes("purchasing") || email.includes("vendor")) {
    return {
      primaryRole: "procurement",
      secondaryRoles: [],
      detectionMethod: "email_pattern"
    };
  }
  
  if (email.includes("commercial") || email.includes("cost") || email.includes("estimator")) {
    return {
      primaryRole: "commercial",
      secondaryRoles: [],
      detectionMethod: "email_pattern"
    };
  }
  
  if (email.includes("production") || email.includes("manufacturing") || email.includes("fabrication")) {
    return {
      primaryRole: "production",
      secondaryRoles: [],
      detectionMethod: "email_pattern"
    };
  }

  // Org accounts default to commercial (operator-path education). Defaulting to
  // "vendor" taught catalog self-upload that is still admin-curated — that
  // mismatch blocked UAT education and looked like an access bug.
  const orgDomain = String(roleMapping.orgDomain || "mdcc.com.ph").toLowerCase();
  if (domain === orgDomain) {
    return {
      primaryRole: "commercial",
      secondaryRoles: [],
      detectionMethod: "org_default",
    };
  }

  return {
    primaryRole: "vendor",
    secondaryRoles: [],
    detectionMethod: "default",
  };
}

const _CLASS_TO_COACH = Object.freeze({
  design_director: "design_director",
  procurement: "procurement",
  commercial: "commercial",
  production: "production",
});

const _RANK_TO_COACH = Object.freeze({
  admin: "design_director",
  approver: "design_director",
  operator: "commercial",
  viewer: "commercial",
});

/**
 * Align coaching role with gateway `/v1/me` (server authority). Soft education
 * only — never invents capability; mutations still follow ACL.
 *
 * @param {object|null|undefined} me
 * @returns {{ primaryRole: string, detectionMethod: string }|null}
 */
export function syncRoleFromPrincipal(me) {
  if (!credentialsAreFresh()) {
    clearRoleData();
    return null;
  }
  if (!me || typeof me !== "object") return null;

  // Next planner RCD copy: operator+ can author SOS (runtime authorship).
  // STEP / PO "canApprove" panels still probe hasRole("approver") separately.
  try {
    const aclOn = Boolean(me.acl_configured);
    const rankProbe = [];
    for (const r of me.roles_global || []) {
      if (r) rankProbe.push(String(r).toLowerCase());
    }
    for (const pa of me.project_access || []) {
      for (const r of pa?.roles || []) {
        if (r) rankProbe.push(String(r).toLowerCase());
      }
    }
    setPlannerCanApprove(
      !aclOn ||
        rankProbe.includes("operator") ||
        rankProbe.includes("approver") ||
        rankProbe.includes("admin"),
    );
  } catch {
    /* planner sync is advisory */
  }

  const classIds = [];
  for (const c of me.classes_global || []) {
    if (c) classIds.push(String(c).toLowerCase());
  }
  for (const pa of me.project_access || []) {
    for (const c of pa?.classes || []) {
      if (c) classIds.push(String(c).toLowerCase());
    }
  }
  for (const cid of classIds) {
    const coach = _CLASS_TO_COACH[cid];
    if (coach && ROLE_CLASSES[coach]) {
      _bindRole(
        coach,
        "gateway_class",
        me.email || me.subject || getActiveAccount()?.username,
      );
      return { primaryRole: coach, detectionMethod: "gateway_class" };
    }
  }

  const ranks = [];
  for (const r of me.roles_global || []) {
    if (r) ranks.push(String(r).toLowerCase());
  }
  for (const pa of me.project_access || []) {
    for (const r of pa?.roles || []) {
      if (r) ranks.push(String(r).toLowerCase());
    }
  }
  const order = ["viewer", "operator", "approver", "admin"];
  let best = "";
  for (const r of ranks) {
    if (order.indexOf(r) > order.indexOf(best)) best = r;
  }
  const coach = _RANK_TO_COACH[best];
  if (coach && ROLE_CLASSES[coach]) {
    _bindRole(
      coach,
      "gateway_rank",
      me.email || me.subject || getActiveAccount()?.username,
    );
    return { primaryRole: coach, detectionMethod: "gateway_rank" };
  }
  return null;
}

/**
 * Get the user's current role information from session storage or detection.
 *
 * @returns {object} { roleId, roleClass, proficiencyLevel, detectionMethod }
 */
export function getUserRole() {
  if (!isAuthEnabled()) {
    return {
      roleId: null,
      roleClass: null,
      proficiencyLevel: null,
      detectionMethod: "auth_disabled"
    };
  }
  if (!credentialsAreFresh()) {
    clearRoleData();
    return {
      roleId: null,
      roleClass: null,
      proficiencyLevel: null,
      detectionMethod: "no_role_detected"
    };
  }

  const account = getActiveAccount();
  const accountUpn = _upnKey(account?.username);
  const storedRoleId = sessionStorage.getItem(STORAGE_KEYS.ROLE_ID);
  const storedUpn = _upnKey(sessionStorage.getItem(STORAGE_KEYS.ROLE_UPN));
  const storedProficiency = sessionStorage.getItem(STORAGE_KEYS.PROFICIENCY_LEVEL);
  const storedDetectionMethod = sessionStorage.getItem("luxon_detection_method");

  if (storedRoleId && ROLE_CLASSES[storedRoleId] && accountUpn && storedUpn && accountUpn !== storedUpn) {
    clearRoleData();
  } else if (storedRoleId && ROLE_CLASSES[storedRoleId]) {
    return {
      roleId: storedRoleId,
      roleClass: ROLE_CLASSES[storedRoleId],
      proficiencyLevel: storedProficiency || ROLE_CLASSES[storedRoleId].defaultProficiency,
      detectionMethod: storedDetectionMethod || "session_storage"
    };
  }

  if (account) {
    const detection = detectUserRole(account);
    _bindRole(detection.primaryRole, detection.detectionMethod, account.username);
    
    if (ROLE_CLASSES[detection.primaryRole]) {
      return {
        roleId: detection.primaryRole,
        roleClass: ROLE_CLASSES[detection.primaryRole],
        proficiencyLevel: ROLE_CLASSES[detection.primaryRole].defaultProficiency,
        detectionMethod: detection.detectionMethod
      };
    }
  }
  
  return {
    roleId: null,
    roleClass: null,
    proficiencyLevel: null,
    detectionMethod: "no_role_detected"
  };
}

/** Ordered proficiency ranks, lowest to highest. */
const PROFICIENCY_ORDER = Object.freeze(["beginner", "intermediate", "advanced", "expert"]);

/**
 * Check if a feature is available to the user.
 *
 * Two distinct vocabularies are intentionally kept separate:
 * - `ROLE_CLASSES[role].featurePermissions` are concrete UI surfaces a role is
 *   allowed to use at all (e.g. `vendor_dashboard`).
 * - `PROFICIENCY_LEVELS[level].unlockedFeatures` are generic capability tiers
 *   (e.g. `advanced_tools`) unlocked by demonstrated proficiency.
 *
 * A surface is available when the role permits it AND the user has reached an
 * optional minimum proficiency. Generic capability tiers are queried via
 * {@link getAvailableFeatures}.
 *
 * @param {string} featureId - Feature identifier to check
 * @param {string|null} minProficiency - Optional minimum proficiency level
 * @returns {boolean} True if feature is available
 */
export function isFeatureAvailable(featureId, minProficiency = null) {
  if (dayOneCoachOn()) return true;
  const userRole = getUserRole();

  if (!userRole.roleId || !userRole.proficiencyLevel) {
    return false;
  }

  const roleClass = ROLE_CLASSES[userRole.roleId];
  if (!roleClass) {
    return false;
  }

  // A concrete surface must be permitted by the role; a generic capability
  // tier may instead be unlocked by proficiency.
  const permittedByRole = roleClass.featurePermissions.includes(featureId);
  const unlockedByProficiency = (PROFICIENCY_LEVELS[userRole.proficiencyLevel]?.unlockedFeatures || []).includes(featureId);
  if (!permittedByRole && !unlockedByProficiency) {
    return false;
  }

  if (minProficiency) {
    const have = PROFICIENCY_ORDER.indexOf(userRole.proficiencyLevel);
    const need = PROFICIENCY_ORDER.indexOf(minProficiency);
    if (need >= 0 && have < need) {
      return false;
    }
  }

  return true;
}

/**
 * Get available features for the current user's role and proficiency.
 *
 * @returns {string[]} Array of available feature identifiers
 */
export function getAvailableFeatures() {
  if (dayOneCoachOn()) return [];
  const userRole = getUserRole();
  
  if (!userRole.roleId || !userRole.proficiencyLevel) {
    return [];
  }
  
  const proficiencyLevel = PROFICIENCY_LEVELS[userRole.proficiencyLevel];
  return proficiencyLevel ? proficiencyLevel.unlockedFeatures : [];
}

/**
 * Update user's proficiency level based on assessment score.
 *
 * @param {number} score - Assessment score (0-100)
 * @returns {object} { previousLevel, newLevel, unlockedFeatures }
 */
export function updateProficiencyLevel(score) {
  const userRole = getUserRole();
  const previousLevel = userRole.proficiencyLevel;
  if (dayOneCoachOn()) return { previousLevel, newLevel: previousLevel, unlockedFeatures: [] };

  let newLevel = previousLevel;
  
  // Determine new proficiency level based on score
  if (score >= PROFICIENCY_LEVELS.expert.minScore) {
    newLevel = "expert";
  } else if (score >= PROFICIENCY_LEVELS.advanced.minScore) {
    newLevel = "advanced";
  } else if (score >= PROFICIENCY_LEVELS.intermediate.minScore) {
    newLevel = "intermediate";
  } else {
    newLevel = "beginner";
  }
  
  // Store new level and score
  sessionStorage.setItem(STORAGE_KEYS.PROFICIENCY_LEVEL, newLevel);
  sessionStorage.setItem(STORAGE_KEYS.ASSESSMENT_SCORE, String(score));
  
  const newProficiency = PROFICIENCY_LEVELS[newLevel];
  const previousFeatures = previousLevel ? PROFICIENCY_LEVELS[previousLevel].unlockedFeatures : [];
  const unlockedFeatures = newProficiency.unlockedFeatures.filter(
    feature => !previousFeatures.includes(feature)
  );
  
  return {
    previousLevel,
    newLevel,
    unlockedFeatures
  };
}

/**
 * Get the user's current assessment score.
 *
 * @returns {number|null} Assessment score (0-100) or null if not assessed
 */
export function getAssessmentScore() {
  const score = sessionStorage.getItem(STORAGE_KEYS.ASSESSMENT_SCORE);
  return score ? parseInt(score, 10) : null;
}

/**
 * Check if the user has completed onboarding for their role.
 *
 * @returns {boolean} True if onboarding is complete
 */
export function hasCompletedOnboarding() {
  const userRole = getUserRole();
  if (!userRole.roleId) {
    return false;
  }
  
  const started = sessionStorage.getItem(STORAGE_KEYS.ONBOARDING_STARTED);
  if (!started) {
    return false;
  }
  
  const progress = getOnboardingProgress();
  return progress.completedSteps.length >= progress.totalSteps;
}

/**
 * Get the user's onboarding progress.
 *
 * @returns {object} { started, completedSteps, totalSteps, percentage, currentStep }
 */
function _readCompletedSteps() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(STORAGE_KEYS.COMPLETED_STEPS) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getOnboardingProgress() {
  const userRole = getUserRole();
  const started = sessionStorage.getItem(STORAGE_KEYS.ONBOARDING_STARTED);
  const completedSteps = _readCompletedSteps();
  
  if (!userRole.roleId) {
    return {
      started: false,
      completedSteps: [],
      totalSteps: 0,
      percentage: 0,
      currentStep: null
    };
  }
  
  const roleOnboarding = getRoleOnboarding(userRole.roleId);
  const totalSteps = roleOnboarding ? roleOnboarding.steps.length : 0;
  
  return {
    started: Boolean(started),
    completedSteps,
    totalSteps,
    percentage: totalSteps > 0 ? (completedSteps.length / totalSteps) * 100 : 0,
    currentStep: roleOnboarding && roleOnboarding.steps.length > completedSteps.length 
      ? roleOnboarding.steps[completedSteps.length] 
      : null
  };
}

/**
 * Mark an onboarding step as completed.
 *
 * @param {string} stepId - Step identifier to mark complete
 * @returns {object} Updated progress
 */
export function completeOnboardingStep(stepId) {
  const completedSteps = _readCompletedSteps();
  
  if (!completedSteps.includes(stepId)) {
    completedSteps.push(stepId);
    sessionStorage.setItem(STORAGE_KEYS.COMPLETED_STEPS, JSON.stringify(completedSteps));
  }
  
  return getOnboardingProgress();
}

/**
 * Start the onboarding process for the user's role.
 *
 * @returns {object} Onboarding configuration for the user's role
 */
export function startOnboarding() {
  const userRole = getUserRole();
  
  if (!userRole.roleId) {
    return null;
  }
  
  sessionStorage.setItem(STORAGE_KEYS.ONBOARDING_STARTED, new Date().toISOString());
  sessionStorage.setItem(STORAGE_KEYS.COMPLETED_STEPS, "[]");
  
  return getRoleOnboarding(userRole.roleId);
}

/**
 * Get role-specific onboarding configuration.
 *
 * @param {string} roleId - Role identifier
 * @returns {object|null} Onboarding configuration or null if role not found
 */
export function getRoleOnboarding(roleId) {
  const roleConfig = ROLE_CLASSES[roleId];
  if (!roleConfig) {
    return null;
  }
  
  // Import role-specific coaching modules dynamically
  // This would be implemented based on the coaching content structure
  return {
    roleId,
    roleClass: roleConfig,
    steps: getRoleOnboardingSteps(roleId),
    assessment: getRoleAssessment(roleId),
    estimatedDuration: getEstimatedOnboardingDuration(roleId)
  };
}

/**
 * Get onboarding steps for a specific role.
 *
 * @param {string} roleId - Role identifier
 * @returns {Array} Array of onboarding step configurations
 */
function getRoleOnboardingSteps(roleId) {
  const roleConfig = ROLE_CLASSES[roleId];
  const objectives = roleConfig?.learningObjectives || [];

  return [
    {
      id: "platform_overview",
      title: "Platform Purpose & Your Role",
      description: `Understand how ${roleConfig?.displayName || roleId} fits into the orchestration system`,
      durationMinutes: 5,
      learningObjectives: objectives.slice(0, 1),
      controls: []
    },
    {
      id: "guided_first_run",
      title: "Guided First Run",
      description: "Complete a guided walkthrough of your core responsibilities",
      durationMinutes: 20,
      learningObjectives: objectives,
      controls: ["#toggle_versions", "#toggle_governance"]
    },
    {
      id: "proficiency_assessment",
      title: "Skills Assessment",
      description: "Demonstrate your proficiency with role-specific tasks",
      durationMinutes: 10,
      learningObjectives: objectives,
      controls: []
    }
  ];
}

/**
 * Get role-specific assessment questions.
 *
 * @param {string} roleId - Role identifier
 * @returns {Array} Array of assessment questions
 */
function getRoleAssessment(roleId) {
  // This would be expanded based on role-specific learning objectives
  const roleConfig = ROLE_CLASSES[roleId];
  const learningObjectives = roleConfig?.learningObjectives || [];
  
  return learningObjectives.map((objective, index) => ({
    question: `How confident are you in your ability to ${formatObjective(objective)}?`,
    options: [
      { text: "Not confident - I need training", score: 0 },
      { text: "Somewhat confident - I can do it with guidance", score: 50 },
      { text: "Confident - I can do it independently", score: 75 },
      { text: "Very confident - I can teach others", score: 100 }
    ],
    explanation: `This assesses your capability in: ${formatObjective(objective)}`
  }));
}

/**
 * Format learning objective as a readable question.
 *
 * @param {string} objective - Learning objective identifier
 * @returns {string} Formatted question
 */
function formatObjective(objective) {
  return objective.replace(/_/g, " ");
}

/**
 * Get estimated onboarding duration for a role.
 *
 * @param {string} roleId - Role identifier
 * @returns {number} Estimated duration in minutes
 */
function getEstimatedOnboardingDuration(roleId) {
  const steps = getRoleOnboardingSteps(roleId);
  return steps.reduce((total, step) => total + step.durationMinutes, 0);
}

/**
 * Clear all role and onboarding data from session storage.
 * Used during sign-out or for testing purposes.
 */
export function clearRoleData() {
  Object.values(STORAGE_KEYS).forEach(key => {
    sessionStorage.removeItem(key);
  });
  sessionStorage.removeItem("luxon_detection_method");
}

// Export constants for testing
export { ROLE_CLASSES, PROFICIENCY_LEVELS, STORAGE_KEYS };