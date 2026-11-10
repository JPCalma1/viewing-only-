/**
 * Onboarding engine for role-specific, progressive user education.
 *
 * This module manages the onboarding state machine, tracks progress, and
 * provides the foundation for role-specific journeys. It integrates with the
 * role detection system to deliver personalized onboarding experiences.
 *
 * Why this module exists
 * ======================
 *
 * Generic onboarding doesn't serve different stakeholder groups effectively.
 * This engine provides structured onboarding with role detection, progress
 * tracking, and proficiency assessment to deliver personalized journeys.
 *
 * Design rules
 * ============
 *
 * 1. **Session-scoped state.** All onboarding state lives in sessionStorage,
 *    automatically cleared on sign-out.
 * 2. **Progressive disclosure.** Steps unlock based on completion of previous
 *    steps and demonstrated proficiency.
 * 3. **Non-blocking.** Users can skip onboarding and return later; progress is
 *    preserved across sessions.
 * 4. **Assessment-driven.** Proficiency progression is based on demonstrated
 *    skills, not just completion of steps.
 */

import {
  getUserRole,
  getRoleOnboarding,
  startOnboarding,
  completeOnboardingStep,
  getOnboardingProgress,
  updateProficiencyLevel,
  getAssessmentScore,
  getAvailableFeatures,
  PROFICIENCY_LEVELS
} from "./role_detection.js";

/**
 * Onboarding state machine states.
 * @typedef {enum} OnboardingState
 */
const ONBOARDING_STATES = Object.freeze({
  NOT_STARTED: "not_started",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  SKIPPED: "skipped",
  ASSESSMENT_PENDING: "assessment_pending"
});

/**
 * Current onboarding state in session storage.
 */
let currentOnboardingState = ONBOARDING_STATES.NOT_STARTED;

/**
 * Event bus for onboarding events.
 * @type {Map<string, Function[]>}
 */
const eventListeners = new Map();

/**
 * Onboarding event types.
 * @enum {string}
 */
export const ONBOARDING_EVENTS = Object.freeze({
  STARTED: "onboarding_started",
  STEP_STARTED: "onboarding_step_started",
  STEP_COMPLETED: "onboarding_step_completed",
  STEP_SKIPPED: "onboarding_step_skipped",
  ASSESSMENT_STARTED: "onboarding_assessment_started",
  ASSESSMENT_COMPLETED: "onboarding_assessment_completed",
  PROFICIENCY_UPDATED: "onboarding_proficiency_updated",
  FEATURE_UNLOCKED: "onboarding_feature_unlocked",
  COMPLETED: "onboarding_completed",
  SKIPPED: "onboarding_skipped",
  ERROR: "onboarding_error"
});

/**
 * Initialize the onboarding engine for the current user.
 *
 * @returns {object} Onboarding session information
 */
export function initializeOnboarding() {
  const userRole = getUserRole();
  
  if (!userRole.roleId) {
    console.warn("[onboarding-engine] No user role detected, skipping onboarding");
    return {
      enabled: false,
      reason: "no_role_detected"
    };
  }
  
  const progress = getOnboardingProgress();
  
  if (progress.started) {
    currentOnboardingState = ONBOARDING_STATES.IN_PROGRESS;
    return {
      enabled: true,
      roleId: userRole.roleId,
      state: currentOnboardingState,
      progress
    };
  }
  
  return {
    enabled: true,
    roleId: userRole.roleId,
    state: currentOnboardingState,
    progress
  };
}

/**
 * Start the onboarding process for the user's role.
 *
 * @returns {object} Onboarding configuration and first step
 */
export async function startOnboardingJourney() {
  const userRole = getUserRole();
  
  if (!userRole.roleId) {
    emitError("Cannot start onboarding: no user role detected");
    return null;
  }
  
  try {
    currentOnboardingState = ONBOARDING_STATES.IN_PROGRESS;
    const onboardingConfig = startOnboarding();
    
    emitEvent(ONBOARDING_EVENTS.STARTED, {
      roleId: userRole.roleId,
      config: onboardingConfig
    });
    
    if (onboardingConfig && onboardingConfig.steps.length > 0) {
      const firstStep = onboardingConfig.steps[0];
      return {
        config: onboardingConfig,
        currentStep: firstStep,
        totalSteps: onboardingConfig.steps.length,
        progress: getOnboardingProgress()
      };
    }
    
    return {
      config: onboardingConfig,
      currentStep: null,
      totalSteps: 0,
      progress: getOnboardingProgress()
    };
  } catch (error) {
    emitError(`Failed to start onboarding: ${error.message}`);
    return null;
  }
}

/**
 * Get the next onboarding step for the user.
 *
 * @returns {object|null} Next step configuration or null if complete
 */
export function getNextOnboardingStep() {
  const userRole = getUserRole();
  const progress = getOnboardingProgress();
  
  if (!userRole.roleId || !progress.started) {
    return null;
  }
  
  const onboardingConfig = getRoleOnboarding(userRole.roleId);
  if (!onboardingConfig) {
    return null;
  }
  
  const completedSteps = progress.completedSteps;
  const allSteps = onboardingConfig.steps;
  
  // Find the first step not yet completed
  const nextStep = allSteps.find(step => !completedSteps.includes(step.id));
  
  if (nextStep) {
    return {
      step: nextStep,
      stepNumber: completedSteps.length + 1,
      totalSteps: allSteps.length,
      progressPercentage: (completedSteps.length / allSteps.length) * 100
    };
  }
  
  // All steps completed, ready for assessment
  return {
    step: null,
    stepNumber: allSteps.length,
    totalSteps: allSteps.length,
    progressPercentage: 100,
    readyForAssessment: true
  };
}

/**
 * Complete the current onboarding step.
 *
 * @param {string} stepId - Step identifier
 * @param {object} stepData - Optional data collected during the step
 * @returns {object} Updated progress and next step
 */
export async function completeStep(stepId, stepData = {}) {
  try {
    const progress = completeOnboardingStep(stepId);
    
    emitEvent(ONBOARDING_EVENTS.STEP_COMPLETED, {
      stepId,
      stepData,
      progress
    });
    
    const nextStep = getNextOnboardingStep();
    
    if (nextStep.readyForAssessment) {
      currentOnboardingState = ONBOARDING_STATES.ASSESSMENT_PENDING;
    }
    
    return {
      progress,
      nextStep
    };
  } catch (error) {
    emitError(`Failed to complete step ${stepId}: ${error.message}`);
    return null;
  }
}

/**
 * Skip the current onboarding step.
 *
 * @param {string} stepId - Step identifier
 * @param {string} reason - Reason for skipping
 * @returns {object} Updated progress and next step
 */
export async function skipStep(stepId, reason = "") {
  try {
    const progress = completeOnboardingStep(stepId);
    
    emitEvent(ONBOARDING_EVENTS.STEP_SKIPPED, {
      stepId,
      reason,
      progress
    });
    
    const nextStep = getNextOnboardingStep();
    
    return {
      progress,
      nextStep
    };
  } catch (error) {
    emitError(`Failed to skip step ${stepId}: ${error.message}`);
    return null;
  }
}

/**
 * Start the proficiency assessment for the user's role.
 *
 * @returns {object} Assessment configuration
 */
export function startProficiencyAssessment() {
  const userRole = getUserRole();
  
  if (!userRole.roleId) {
    emitError("Cannot start assessment: no user role detected");
    return null;
  }
  
  currentOnboardingState = ONBOARDING_STATES.ASSESSMENT_PENDING;
  
  const onboardingConfig = getRoleOnboarding(userRole.roleId);
  
  emitEvent(ONBOARDING_EVENTS.ASSESSMENT_STARTED, {
    roleId: userRole.roleId,
    assessment: onboardingConfig?.assessment
  });
  
  return {
    assessment: onboardingConfig?.assessment || [],
    roleId: userRole.roleId,
    roleClass: userRole.roleClass
  };
}

/**
 * Submit proficiency assessment responses.
 *
 * @param {Array} responses - Array of assessment responses
 * @returns {object} Assessment results and proficiency update
 */
export function submitProficiencyAssessment(responses) {
  try {
    const userRole = getUserRole();
    
    if (!userRole.roleId) {
      emitError("Cannot submit assessment: no user role detected");
      return null;
    }
    
    // Calculate proficiency score based on responses
    const score = calculateProficiencyScore(responses);
    
    // Update proficiency level based on score
    const proficiencyUpdate = updateProficiencyLevel(score);
    
    emitEvent(ONBOARDING_EVENTS.ASSESSMENT_COMPLETED, {
      roleId: userRole.roleId,
      score,
      responses
    });
    
    if (proficiencyUpdate.unlockedFeatures.length > 0) {
      emitEvent(ONBOARDING_EVENTS.FEATURE_UNLOCKED, {
        unlockedFeatures: proficiencyUpdate.unlockedFeatures,
        newLevel: proficiencyUpdate.newLevel
      });
    }
    
    emitEvent(ONBOARDING_EVENTS.PROFICIENCY_UPDATED, {
      roleId: userRole.roleId,
      previousLevel: proficiencyUpdate.previousLevel,
      newLevel: proficiencyUpdate.newLevel,
      score
    });
    
    // Mark onboarding as completed if assessment score is sufficient
    if (score >= PROFICIENCY_LEVELS.intermediate.minScore) {
      currentOnboardingState = ONBOARDING_STATES.COMPLETED;
      emitEvent(ONBOARDING_EVENTS.COMPLETED, {
        roleId: userRole.roleId,
        proficiencyLevel: proficiencyUpdate.newLevel
      });
    }
    
    return {
      score,
      proficiencyUpdate,
      assessmentComplete: true
    };
  } catch (error) {
    emitError(`Failed to submit assessment: ${error.message}`);
    return null;
  }
}

/**
 * Skip the entire onboarding process.
 *
 * @param {string} reason - Reason for skipping
 * @returns {object} Skip confirmation
 */
export function skipOnboarding(reason = "") {
  try {
    currentOnboardingState = ONBOARDING_STATES.SKIPPED;
    
    emitEvent(ONBOARDING_EVENTS.SKIPPED, {
      reason,
      progress: getOnboardingProgress()
    });
    
    return {
      skipped: true,
      reason
    };
  } catch (error) {
    emitError(`Failed to skip onboarding: ${error.message}`);
    return {
      skipped: false,
      error: error.message
    };
  }
}

/**
 * Calculate proficiency score from assessment responses.
 *
 * @param {Array} responses - Assessment responses
 * @returns {number} Proficiency score (0-100)
 */
function calculateProficiencyScore(responses) {
  if (!responses || responses.length === 0) {
    return 0;
  }
  
  let totalScore = 0;
  let validResponses = 0;
  
  responses.forEach(response => {
    if (response && typeof response.score === "number") {
      totalScore += response.score;
      validResponses++;
    }
  });
  
  if (validResponses === 0) {
    return 0;
  }
  
  return Math.round(totalScore / validResponses);
}

/**
 * Get recommended training for the user's current proficiency level.
 *
 * @returns {Array} Recommended training modules
 */
export function getRecommendedTraining() {
  const userRole = getUserRole();
  
  if (!userRole.roleId || !userRole.proficiencyLevel) {
    return [];
  }
  
  const proficiencyLevel = PROFICIENCY_LEVELS[userRole.proficiencyLevel];
  
  if (!proficiencyLevel) {
    return [];
  }
  
  // Map training recommendations to onboarding modules
  const trainingMap = {
    design_director: {
      beginner: ["rcd_baseline_overview", "governance_basics", "step_approval_fundamentals"],
      intermediate: ["advanced_analytics", "override_decision_making"],
      advanced: ["strategic_design", "team_leadership"],
      expert: ["innovation_workshops", "process_improvement"]
    },
    procurement: {
      beginner: ["vendor_catalog_basics", "rfq_creation_fundamentals", "po_workflow_basics"],
      intermediate: ["strategic_vendor_tools", "capacity_planning_basics"],
      advanced: ["strategic_sourcing", "relationship_management"],
      expert: ["market_leadership", "procurement_innovation"]
    },
    commercial: {
      beginner: ["boq_review_basics", "pricing_fundamentals", "cost_validation"],
      intermediate: ["market_intelligence", "risk_assessment_basics"],
      advanced: ["strategic_pricing", "cross_bid_optimization"],
      expert: ["market_leadership", "commercial_innovation"]
    },
    production: {
      beginner: ["step_generation_basics", "factory_matching_basics", "quality_fundamentals"],
      intermediate: ["production_tracking", "quality_management_tools"],
      advanced: ["strategic_factory_relationships", "process_optimization"],
      expert: ["production_leadership", "innovation_programs"]
    },
    vendor: {
      beginner: ["profile_setup", "catalog_management_basics"],
      intermediate: ["opportunity_management", "performance_tracking"],
      advanced: ["strategic_bidding", "capacity_optimization"],
      expert: ["market_leadership", "partnership_excellence"]
    },
    factory: {
      beginner: ["capability_declaration", "catalog_management", "opportunity_basics"],
      intermediate: ["bidding_workflow", "production_coordination"],
      advanced: ["performance_optimization", "relationship_building"],
      expert: ["market_leadership", "industry_leadership"]
    }
  };
  
  const roleTraining = trainingMap[userRole.roleId];
  const levelTraining = roleTraining ? roleTraining[userRole.proficiencyLevel] : [];
  
  return levelTraining || [];
}

/**
 * Check if a specific feature should be promoted to the user.
 *
 * @param {string} featureId - Feature identifier
 * @returns {boolean} True if feature should be promoted
 */
export function shouldPromoteFeature(featureId) {
  const userRole = getUserRole();
  
  if (!userRole.roleId || !userRole.proficiencyLevel) {
    return false;
  }
  
  const proficiencyLevel = PROFICIENCY_LEVELS[userRole.proficiencyLevel];
  
  if (!proficiencyLevel) {
    return false;
  }
  
  // Promote features that are newly unlocked at current level
  const currentFeatures = proficiencyLevel.unlockedFeatures;
  const previousLevel = getPreviousProficiencyLevel(userRole.proficiencyLevel);
  const previousFeatures = previousLevel ? previousLevel.unlockedFeatures : [];
  
  const newlyUnlocked = currentFeatures.filter(
    feature => !previousFeatures.includes(feature)
  );
  
  return newlyUnlocked.includes(featureId);
}

/**
 * Get the previous proficiency level for progression tracking.
 *
 * @param {string} currentLevel - Current proficiency level
 * @returns {object|null} Previous proficiency level or null
 */
function getPreviousProficiencyLevel(currentLevel) {
  const levels = ["beginner", "intermediate", "advanced", "expert"];
  const currentIndex = levels.indexOf(currentLevel);
  
  if (currentIndex > 0) {
    const previousLevelId = levels[currentIndex - 1];
    return PROFICIENCY_LEVELS[previousLevelId];
  }
  
  return null;
}

/**
 * Subscribe to onboarding events.
 *
 * @param {string} eventType - Event type from ONBOARDING_EVENTS
 * @param {Function} callback - Callback function
 * @returns {Function} Unsubscribe function
 */
export function subscribeToOnboarding(eventType, callback) {
  if (!eventListeners.has(eventType)) {
    eventListeners.set(eventType, []);
  }
  
  eventListeners.get(eventType).push(callback);
  
  // Return unsubscribe function
  return () => {
    const listeners = eventListeners.get(eventType);
    if (listeners) {
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  };
}

/**
 * Emit an onboarding event to all subscribers.
 *
 * @param {string} eventType - Event type
 * @param {object} eventData - Event data
 */
function emitEvent(eventType, eventData = {}) {
  const listeners = eventListeners.get(eventType);
  
  if (listeners && listeners.length > 0) {
    listeners.forEach(callback => {
      try {
        callback(eventData);
      } catch (error) {
        console.error(`[onboarding-engine] Error in event handler for ${eventType}:`, error);
      }
    });
  }
}

/**
 * Emit an error event.
 *
 * @param {string} errorMessage - Error message
 */
function emitError(errorMessage) {
  emitEvent(ONBOARDING_EVENTS.ERROR, {
    message: errorMessage,
    timestamp: new Date().toISOString(),
    state: currentOnboardingState
  });
}

/**
 * Get the current onboarding state.
 *
 * @returns {string} Current state from ONBOARDING_STATES
 */
export function getOnboardingState() {
  return currentOnboardingState;
}

/**
 * Get complete onboarding status for UI display.
 *
 * @returns {object} Comprehensive onboarding status
 */
export function getOnboardingStatus() {
  const userRole = getUserRole();
  const progress = getOnboardingProgress();
  
  return {
    state: currentOnboardingState,
    roleId: userRole.roleId,
    roleName: userRole.roleClass?.displayName || "",
    proficiencyLevel: userRole.proficiencyLevel,
    assessmentScore: getAssessmentScore(),
    progress,
    recommendedTraining: getRecommendedTraining(),
    availableFeatures: getAvailableFeatures(),
    canSkip: currentOnboardingState === ONBOARDING_STATES.NOT_STARTED || 
             currentOnboardingState === ONBOARDING_STATES.IN_PROGRESS
  };
}

/**
 * Export constants for testing. (ONBOARDING_EVENTS is already exported above.)
 */
export { ONBOARDING_STATES };