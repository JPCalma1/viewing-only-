/**
 * Role-specific onboarding journey coordinator.
 *
 * Extends the existing first-run journey system to provide role-tailored
 * onboarding experiences based on the user's detected role and proficiency level.
 *
 * This module integrates with the role detection system and coaching modules
 * to deliver personalized onboarding journeys.
 */

import {
  getUserRole,
  getRoleOnboarding,
  getOnboardingProgress,
  getAssessmentScore,
  clearRoleData
} from "./role_detection.js";
import {
  startOnboardingJourney,
  getNextOnboardingStep,
  completeStep,
  skipStep,
  startProficiencyAssessment,
  submitProficiencyAssessment,
  getRecommendedTraining,
  getOnboardingState,
  shouldPromoteFeature,
  subscribeToOnboarding,
  ONBOARDING_EVENTS,
  ONBOARDING_STATES
} from "./onboarding_engine.js";
import { createCoachOverlay } from "./coach/coach_overlay.js";

/**
 * Role-specific journey configurations mapping.
 * Maps role IDs to a loader for their coaching module's default export.
 */
const ROLE_JOURNEY_MODULES = {
  design_director: () => import("./coach/roles/design_director.js"),
  procurement: () => import("./coach/roles/procurement.js"),
  commercial: () => import("./coach/roles/commercial.js"),
  production: () => import("./coach/roles/production.js"),
  vendor: () => import("./coach/roles/vendor_factory.js"),
  factory: () => import("./coach/roles/vendor_factory.js")
};

/**
 * Journey state for managing multi-session onboarding.
 */
let journeyState = {
  activeJourney: null,
  currentStep: null,
  completedSteps: [],
  totalSteps: 0,
  roleModule: null,
  coachOverlay: null,
  eventUnsubscribers: []
};

/**
 * Start a role-specific onboarding journey for the current user.
 *
 * @returns {Promise<object>} Onboarding session information or null if not applicable
 */
export async function startRoleSpecificOnboarding() {
  const userRole = getUserRole();
  
  if (!userRole.roleId) {
    return null;
  }
  
  try {
    const journeyConfig = getRoleOnboarding(userRole.roleId);
    
    if (!journeyConfig || journeyConfig.steps.length === 0) {
      console.warn(`[onboarding-coordinator] No onboarding config found for role: ${userRole.roleId}`);
      return null;
    }
    
    // Load role-specific coaching module
    const roleModuleLoader = ROLE_JOURNEY_MODULES[userRole.roleId];
    if (!roleModuleLoader) {
      console.warn(`[onboarding-coordinator] No coaching module for role: ${userRole.roleId}`);
      return null;
    }
    
    const roleModule = (await roleModuleLoader()).default;
    
    // Create coach overlay for role-specific coaching
    const coachOverlay = createCoachOverlay();
    const onboardingState = startOnboardingJourney();
    
    // Setup journey state
    journeyState = {
      activeJourney: onboardingState.config,
      currentStep: onboardingState.currentStep,
      completedSteps: onboardingState.progress.completedSteps,
      totalSteps: journeyConfig.steps.length,
      roleModule,
      coachOverlay,
      eventUnsubscribers: []
    };
    
    // Subscribe to onboarding events for progress tracking
    const unsubscribers = [
      subscribeToOnboarding(ONBOARDING_EVENTS.STARTED, handleJourneyStarted),
      subscribeToOnboarding(ONBOARDING_EVENTS.STEP_STARTED, handleStepStarted),
      subscribeToOnboarding(ONBOARDING_EVENTS.STEP_COMPLETED, handleStepCompleted),
      subscribeToOnboarding(ONBOARDING_EVENTS.ASSESSMENT_STARTED, handleAssessmentStarted),
      subscribeToOnboarding(ONBOARDING_EVENTS.ASSESSMENT_COMPLETED, handleAssessmentCompleted),
      subscribeToOnboarding(ONBOARDING_EVENTS.PROFICIENCY_UPDATED, handleProficiencyUpdated),
      subscribeToOnboarding(ONBOARDING_EVENTS.FEATURE_UNLOCKED, handleFeatureUnlocked),
      subscribeToOnboarding(ONBOARDING_EVENTS.COMPLETED, handleJourneyCompleted),
      subscribeToOnboarding(ONBOARDING_EVENTS.SKIPPED, handleJourneySkipped),
      subscribeToOnboarding(ONBOARDING_EVENTS.ERROR, handleJourneyError)
    ];
    
    journeyState.eventUnsubscribers = unsubscribers;
    
    
    return {
      journeyConfig,
      currentStep: journeyState.currentStep,
      totalSteps: journeyState.totalSteps,
      progress: getOnboardingProgress(),
      roleModule
    };
  } catch (error) {
    console.error(`[onboarding-coordinator] Failed to start onboarding:`, error);
    return null;
  }
}

/**
 * Navigate to the next onboarding step in the role-specific journey.
 *
 * @returns {Promise<object>} Next step information or null if complete
 */
export async function advanceToNextStep() {
  if (!journeyState.activeJourney) {
    const started = await startRoleSpecificOnboarding();
    if (!started) {
      return null;
    }
  }
  
  try {
    const nextStep = getNextOnboardingStep(journeyState.completedSteps);
    
    if (!nextStep || nextStep.readyForAssessment) {
      if (nextStep && nextStep.readyForAssessment) {
        // All steps complete, ready for assessment
        return await startProficiencyAssessment();
      }
      return null; // All complete or no steps
    }
    
    journeyState.currentStep = nextStep.step;
    
    // Load role-specific coaching content for this step
    const stepContent = await loadStepContent(nextStep.step);
    
    // Present the step using the coach overlay
    await presentStepWithOverlay(stepContent);
    
    emitEvent("step_advanced", {
      stepId: nextStep.step.id,
      stepTitle: nextStep.step.title,
      role: journeyState.roleModule.roleId
    });
    
    return {
      step: nextStep.step,
      progress: getOnboardingProgress(),
      stepContent
    };
  } catch (error) {
    console.error(`[onboarding-coordinator] Failed to advance step:`, error);
    return null;
  }
}

/**
 * Load role-specific coaching content for a step.
 *
 * @param {object} step - Step configuration
 * @returns {Promise<object>} Step content with coaching details
 */
async function loadStepContent(step) {
  if (!journeyState.roleModule) {
    return null;
  }
  
  const roleModule = journeyState.roleModule;
  
  // Find step details in role module
  const stepDetails = roleModule.steps.find(s => s.id === step.id);
  
  if (!stepDetails) {
    console.warn(`[onboarding-coordinator] No content found for step: ${step.id}`);
    return null;
  }
  
  return {
    step: stepDetails,
    learningObjectives: stepDetails.learningObjectives,
    controls: stepDetails.controls,
    coachingTips: stepDetails.coachingTips,
    assessmentQuestions: stepDetails.assessmentQuestions || [],
    durationMinutes: stepDetails.durationMinutes
  };
}

/**
 * Present a step using the coach overlay with role-specific coaching.
 *
 * @param {object} stepContent - Step content with coaching details
 * @returns {Promise<void>}
 */
async function presentStepWithOverlay(stepContent) {
  if (!journeyState.coachOverlay) {
    return;
  }
  
  const step = stepContent.step;
  
  // Build role-specific narration
  const narration = `
    ${step.title}
    
    ${step.description}
    
    What you'll learn in this step:
    ${step.learningObjectives.map((obj, i) => `${i + 1}. ${formatObjective(obj)}`).join('\n')}
    
    ${step.coachingTips.length > 0 ? `\n\nTips:\n${step.coachingTips.map((tip, i) => `${i + 1}. ${tip}`).join('\n')}` : ''}
  `;
  
  // Highlight relevant controls if specified. Overlay resolveTarget takes a
  // selector *string* (comma list, first visible match) — same shape as
  // first_run_journey. Role modules store an array of real panel/toggle ids.
  const targets = step.controls || [];
  const targetSelector = Array.isArray(targets)
    ? targets.filter(Boolean).join(", ")
    : String(targets || "");
  
  try {
    await journeyState.coachOverlay.spotlight(
      targetSelector || null,
      {
        text: narration,
        label: step.title,
        total: journeyState.totalSteps,
        awaitTopic: "step:advanced", // Event name for custom signaling
        advanceOnTargetClick: true,
        timeoutMs: step.durationMinutes * 60 * 1000
      }
    );
    
    emitEvent("step_presented", {
      stepId: step.id,
      stepTitle: step.title,
      role: journeyState.roleModule.roleId
    });
  } catch (error) {
    console.error(`[onboarding-coordinator] Failed to present step:`, error);
  }
}

/**
 * Format a learning objective as readable text.
 *
 * @param {string} objective - Learning objective identifier
 * @returns {string} Formatted objective text
 */
function formatObjective(objective) {
  return objective.replace(/_/g, " ");
}

/**
 * Handle step completion event.
 *
 * @param {object} eventData - Event data
 */
function handleStepCompleted(eventData) {
  
  journeyState.completedSteps.push(eventData.stepId);
  
  emitEvent("step_progress", {
    completedSteps: journeyState.completedSteps,
    totalSteps: journeyState.totalSteps,
    percentage: (journeyState.completedSteps.length / journeyState.totalSteps) * 100
  });
}

/**
 * Handle step started event.
 *
 * @param {object} eventData - Event data
 */
function handleStepStarted(eventData) {
}

/**
 * Handle assessment started event.
 *
 * @param {object} eventData - Event data
 */
function handleAssessmentStarted(eventData) {
}

/**
 * Handle assessment completed event.
 *
 * @param {object} eventData - Event data
 */
function handleAssessmentCompleted(eventData) {
  
  // Store assessment score for session
  sessionStorage.setItem("luxon_assessment_score", String(eventData.score));
  
  emitEvent("assessment_complete", {
    score: eventData.score,
    recommendations: getRecommendedTraining()
  });
}

/**
 * Handle proficiency updated event.
 *
 * @param {object} eventData - Event data
 */
function handleProficiencyUpdated(eventData) {
  
  // Feature unlocks are delivered via the dedicated FEATURE_UNLOCKED event.
  if (Array.isArray(eventData?.unlockedFeatures) && eventData.unlockedFeatures.length > 0) {
    showFeatureUnlocksNotification(eventData);
  }
}

/**
 * Handle feature unlocked event.
 *
 * @param {object} eventData - Event data
 */
function handleFeatureUnlocked(eventData) {
  
  showFeatureUnlocksNotification(eventData);
}

/**
 * Handle journey completed event.
 *
 * @param {object} eventData - Event data
 */
function handleJourneyCompleted(eventData) {
  
  // Mark onboarding as complete for this role
  sessionStorage.setItem("luxon_onboarding_complete", new Date().toISOString());
}

/**
 * Handle journey skipped event.
 *
 * @param {object} eventData - Event data
 */
function handleJourneySkipped(eventData) {
}

/**
 * Handle journey error event.
 *
 * @param {object} eventData - Event data
 */
function handleJourneyError(eventData) {
  console.error("[onboarding-coordinator] Journey error:", eventData.message);
}

/**
 * Show notification for newly unlocked features.
 *
 * @param {object} unlockData - Feature unlock data
 */
function showFeatureUnlocksNotification(unlockData) {
  // This would integrate with the notification center
  const notification = {
    type: "feature_unlock",
    title: "New Features Unlocked!",
    message: `You now have access to: ${unlockData.unlockedFeatures.join(", ")}`,
    priority: "info",
    persistent: false
  };
  
  // Emit event for notification center to display
  emitEvent("notification", notification);
}

/**
 * Get the current onboarding status and recommendations.
 *
 * @returns {object} Comprehensive onboarding status
 */
export function getRoleOnboardingStatus() {
  const userRole = getUserRole();
  const progress = getOnboardingProgress();
  
  if (!userRole.roleId) {
    return {
      status: "no_role",
      canStartOnboarding: false,
      recommendations: []
    };
  }
  
  const state = getOnboardingState();
  const assessmentScore = getAssessmentScore();
  const recommendedTraining = getRecommendedTraining();
  
  const canStartOnboarding = state === ONBOARDING_STATES.NOT_STARTED ||
                              state === ONBOARDING_STATES.IN_PROGRESS;
  
  const recommendations = [];

  if (canStartOnboarding && progress.started && progress.percentage < 50) {
    recommendations.push({
      type: "resume_onboarding",
      priority: "high",
      title: "Resume Onboarding",
      description: "You have an incomplete onboarding journey. Resume where you left off.",
      action: "advance_to_step"
    });
  }
  
  if (state === ONBOARDING_STATES.IN_PROGRESS && progress.percentage >= 50) {
    recommendations.push({
      type: "complete_steps",
      priority: "medium",
      title: "Complete Remaining Steps",
      description: `${Math.round(progress.percentage)}% complete. Finish the remaining ${progress.totalSteps - progress.completedSteps.length} steps.`,
      action: "advance_to_step"
    });
  }
  
  if (state === ONBOARDING_STATES.NOT_STARTED || state === ONBOARDING_STATES.IN_PROGRESS) {
    const proficiencyLevel = assessmentScore >= 70 ? "intermediate" : "beginner";
    recommendations.push({
      type: "start_onboarding",
      priority: "high",
      title: "Start Onboarding",
      description: "Begin your role-specific onboarding journey to learn core capabilities.",
      action: "start_onboarding"
    });
  }
  
  if (recommendedTraining && recommendedTraining.length > 0) {
    recommendations.push({
      type: "recommended_training",
      priority: "medium",
      title: "Recommended Training",
      description: `Based on your proficiency level, consider: ${recommendedTraining.slice(0, 2).join(", ")}${recommendedTraining.length > 2 ? "..." : ""}`,
      action: "view_training"
    });
  }
  
  return {
    status: state,
    canStartOnboarding,
    progress,
    proficiencyLevel: userRole.proficiencyLevel,
    assessmentScore,
    recommendations,
    userRole
  };
}

/**
 * Complete the current onboarding step and advance.
 *
 * @param {object} stepData - Data collected during the step
 * @returns {Promise<object>} Updated progress and next step
 */
export async function completeAndAdvanceStep(stepData = {}) {
  try {
    // Complete current step
    const completed = await completeStep(journeyState.currentStep.id, stepData);
    
    // Show completion feedback
    showStepCompletionFeedback(journeyState.currentStep.id, true);
    
    // Advance to next step
    const advanced = await advanceToNextStep();
    
    return {
      progress: getOnboardingProgress(),
      nextStep: advanced ? advanced.currentStep : null,
      completed
    };
  } catch (error) {
    console.error("[onboarding-coordinator] Failed to complete step:", error);
    return null;
  }
}

/**
 * Show step completion feedback to the user.
 *
 * @param {string} stepId - Completed step identifier
 * @param {boolean} successful - Whether the step was completed successfully
 */
function showStepCompletionFeedback(stepId, successful = true) {
  // This would integrate with the notification system
  const notification = {
    type: "step_completion",
    title: successful ? "Step Complete!" : "Step Skipped",
    message: successful 
      ? `Great job completing "${stepId}!"` 
      : `You skipped "${stepId}" and can return to it later.`,
    priority: "info",
    persistent: false
  };
  
  emitEvent("notification", notification);
}

/**
 * Skip the current onboarding step.
 *
 * @param {string} reason - Reason for skipping
 * @returns {Promise<object>} Updated progress
 */
export async function skipCurrentStep(reason = "") {
  try {
    const skipped = await skipStep(journeyState.currentStep.id, reason);
    
    showStepCompletionFeedback(journeyState.currentStep.id, false);
    
    // Advance to next step
    const advanced = await advanceToNextStep();
    
    return {
      progress: getOnboardingProgress(),
      nextStep: advanced ? advanced.currentStep : null,
      skipped
    };
  } catch (error) {
    console.error("[onboarding-coordinator] Failed to skip step:", error);
    return null;
  }
}

/**
 * Start the proficiency assessment for the user's role.
 *
 * @returns {Promise<object>} Assessment configuration
 */
export async function startRoleProficiencyAssessment() {
  try {
    const assessment = await startProficiencyAssessment();
    
    if (!assessment) {
      console.warn("[onboarding-coordinator] Failed to start assessment");
      return null;
    }
    
    return assessment;
  } catch (error) {
    console.error("[onboarding-coordinator] Failed to start assessment:", error);
    return null;
  }
}

/**
 * Submit proficiency assessment responses.
 *
 * @param {Array} responses - Assessment responses
 * @returns {Promise<object>} Assessment results
 */
export async function submitRoleProficiencyAssessment(responses) {
  try {
    const results = await submitProficiencyAssessment(responses);
    
    if (!results) {
      console.warn("[onboarding-coordinator] Failed to submit assessment");
      return null;
    }
    
    return results;
  } catch (error) {
    console.error("[onboarding-coordinator] Failed to submit assessment:", error);
    return null;
  }
}

/**
 * Get recommended training modules for the current user.
 *
 * @returns {Array<string>} Array of training module identifiers
 */
export function getRoleRecommendedTraining() {
  try {
    const training = getRecommendedTraining();
    return training || [];
  } catch (error) {
    console.error("[onboarding-coordinator] Failed to get recommended training:", error);
    return [];
  }
}

/**
 * Check if the user should see an onboarding prompt.
 *
 * @returns {boolean} True if onboarding prompt should be shown
 */
export function shouldShowOnboardingPrompt() {
  const status = getRoleOnboardingStatus();
  
  // Show prompt if user has not completed onboarding and can start it
  return status.canStartOnboarding && 
         !status.progress.started &&
         status.status !== ONBOARDING_STATES.COMPLETED &&
         status.status !== ONBOARDING_STATES.SKIPPED;
}

/**
 * Get the onboarding completion percentage.
 *
 * @returns {number} Percentage complete (0-100)
 */
export function getOnboardingCompletionPercentage() {
  const progress = getOnboardingProgress();
  return progress.percentage;
}

/**
 * Check if the user is eligible for feature unlocks.
 *
 * @param {string} featureId - Feature identifier to check
 * @returns {boolean} True if feature should be available
 */
export function isFeatureUnlocked(featureId) {
  return shouldPromoteFeature(featureId);
}

/**
 * Clean up onboarding state (called on sign-out).
 */
export function cleanupOnboardingState() {
  if (journeyState.eventUnsubscribers) {
    journeyState.eventUnsubscribers.forEach(unsub => unsub());
    journeyState.eventUnsubscribers = [];
  }
  
  journeyState = {
    activeJourney: null,
    currentStep: null,
    completedSteps: [],
    totalSteps: 0,
    roleModule: null,
    coachOverlay: null,
    eventUnsubscribers: []
  };
  
  clearRoleData();
}

/**
 * Emit a coordinator event (placeholder for notification-center integration).
 *
 * @param {string} eventType - Event type identifier
 * @param {object} payload - Event payload
 */
function emitEvent(eventType, payload = {}) {
}

// Export constants for testing
export {
  ROLE_JOURNEY_MODULES,
  ONBOARDING_EVENTS
};