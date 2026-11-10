/**
 * Onboarding bootstrap integration.
 *
 * Initializes the role-specific onboarding system after authentication
 * and wires it into the app's main lifecycle. This module bridges the gap
 * between the generic welcome card flow and role-tailored journeys.
 *
 * Integration points:
 *   - Post-auth initialization (called after bootstrapAuth resolves)
 *   - Welcome card enhancement (adds role-aware messaging)
 *   - Progressive capability discovery (feature unlocking)
 *
 * Why this module exists
 * ====================
 *
 * The welcome card lives in frozen main.js, so the actual role detection
 * and onboarding orchestration is parked here to respect the file budget.
 * This module is called from main.js after the user is authenticated and
 * before the welcome card is mounted.
 */

import {
  getUserRole,
  isFeatureAvailable,
  getOnboardingProgress,
  hasCompletedOnboarding,
  clearRoleData
} from "./role_detection.js";
import { initializeOnboarding } from "./onboarding_engine.js";
import { shouldShowOnboardingPrompt, cleanupOnboardingState } from "./role_specific_onboarding.js";
import { createVendorDashboardPanel } from "./vendor_dashboard_panel.js";
import { setWelcomeOnboardingPrompt } from "./welcome_card.js";

export async function bootstrapOnboarding() {
  const engineInit = initializeOnboarding();
  const userRole = getUserRole();
  const onboardingProgress = getOnboardingProgress();

  const shouldPrompt = shouldShowOnboardingPrompt();
  const hasCompleted = hasCompletedOnboarding();

  const status = {
    enabled: engineInit.enabled,
    roleId: userRole.roleId,
    roleName: userRole.roleClass?.displayName || null,
    proficiencyLevel: userRole.proficiencyLevel,
    shouldPrompt,
    hasCompleted,
    onboardingProgress
  };

  // WFH-F5: if the welcome card is already up, surface the role prompt
  // there (never a second primary CTA — just an advisory line).
  try {
    const prompt = getOnboardingPromptMessage(status);
    if (prompt) setWelcomeOnboardingPrompt(prompt);
  } catch {
    /* advisory — never block boot */
  }

  return status;
}

/**
 * Check if a feature should be visible for the current user.
 *
 * This is a helper for progressive capability discovery — features
 * can conditionally render based on role and proficiency level.
 *
 * @param {string} featureId - Feature identifier
 * @param {string|null} minProficiency - Optional minimum proficiency level
 * @returns {boolean} True if feature should be visible
 */
export function isFeatureVisible(featureId, minProficiency = null) {
  return isFeatureAvailable(featureId, minProficiency);
}

/**
 * Create a vendor dashboard panel if the user has access.
 *
 * This provides a safe entry point for the vendor dashboard from any
 * part of the app. Returns null if the user lacks access or onboarding
 * isn't complete.
 *
 * @param {HTMLElement} container - Container element to render into
 * @returns {object|null} Panel controller or null if not available
 */
export function maybeCreateVendorDashboard(container) {
  if (!container) return null;
  
  const userRole = getUserRole();
  if (userRole.roleId !== "vendor" && userRole.roleId !== "factory") {
    return null;
  }
  
  if (!isFeatureAvailable("vendor_dashboard")) {
    return null;
  }
  
  try {
    return createVendorDashboardPanel(container);
  } catch (error) {
    console.error("[onboarding-bootstrap] failed to create vendor dashboard:", error);
    return null;
  }
}

/**
 * Resolve the onboarding prompt inputs from a fresh read of role + progress.
 *
 * Pure reads only (session storage + module state) — never starts the
 * role-specific coach. Used as the implicit status when the welcome-card
 * remount path calls getOnboardingPromptMessage() with no argument.
 *
 * @returns {{ enabled: boolean, roleId: string|null, roleName: string|null, shouldPrompt: boolean, hasCompleted: boolean }}
 */
function resolveOnboardingPromptStatus() {
  const userRole = getUserRole();
  return {
    enabled: Boolean(userRole.roleId),
    roleId: userRole.roleId,
    roleName: userRole.roleClass?.displayName || null,
    shouldPrompt: shouldShowOnboardingPrompt(),
    hasCompleted: hasCompletedOnboarding(),
  };
}

/**
 * Get the onboarding prompt message for the welcome card.
 *
 * Returns a role-specific message encouraging onboarding if it's
 * recommended for the user.
 *
 * The welcome card remounts and re-applies this prompt with no argument
 * (boot order is auth → bootstrapOnboarding → welcome card), so a missing
 * status must resolve itself from current role + progress rather than throw
 * on status.enabled (the throw was swallowed, so the prompt silently died).
 *
 * @param {object} [status] - Status from bootstrapOnboarding(); resolved from
 *   a fresh read when omitted.
 * @returns {string|null} Prompt message or null if no prompt needed
 */
export function getOnboardingPromptMessage(status) {
  const s = status || resolveOnboardingPromptStatus();
  if (!s.enabled || !s.shouldPrompt || s.hasCompleted) {
    return null;
  }
  
  const { roleId, roleName } = s;
  const progress = getOnboardingProgress();
  const percent = Math.round(progress.percentage);
  
  if (percent > 0) {
    return `Resume your ${roleName || roleId} onboarding (${percent}% complete).`;
  }
  
  return `Start your ${roleName || roleId} onboarding to unlock tailored workflows and features.`;
}

/**
 * Clean up onboarding state on sign-out.
 *
 * Clears session storage and resets module state so the next sign-in
 * starts fresh.
 */
export function cleanupOnboarding() {
  clearRoleData();
  cleanupOnboardingState();
}