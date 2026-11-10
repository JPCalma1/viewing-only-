/**
 * Utility functions for the role-specific onboarding system.
 *
 * These functions provide common formatting and validation logic
 * used across all role coaching modules.
 */

/**
 * Format a learning objective as readable text.
 *
 * @param {string} objective - Learning objective identifier
 * @returns {string} Formatted objective text
 */
export function formatObjective(objective) {
  return objective.replace(/_/g, " ");
}

/**
 * Get training type icon for a training type.
 *
 * @param {string} type - Training type identifier
 * @returns {string} Icon character or emoji
 */
export function getTrainingTypeIcon(type) {
  const icons = {
    recommended_training: '📚',
    strategic_tools: '🎯',
    capacity_planning: '📊',
    relationship_management: '🤝',
    partnership_excellence: '⭐',
    onboarding: '🎓',
    fundamentals: '📚'
  };
  
  return icons[type] || '📚';
}

/**
 * Format tier level as human-readable text.
 *
 * @param {string} tier - Tier level identifier
 * @param {string} tierLabel - Optional custom label override
 * @returns {string} Formatted tier text
 */
export function formatTierLevel(tier, tierLabel = null) {
  const tierLabels = {
    strategic_partner: 'Strategic Partner',
    preferred_vendor: 'Preferred Vendor',
    approved_vendor: 'Approved Vendor',
    unaccredited_vendor: 'Unaccredited Vendor',
    provisional_vendor: 'Provisional Vendor'
  };
  
  return tierLabel || tierLabels[tier] || tier;
}

/**
 * Format proficiency level as human-readable text.
 *
 * @param {string} level - Proficiency level identifier
 * @param {string} levelLabel - Optional custom label override
 * @returns {string} Formatted level text
 */
export function formatProficiencyLevel(level, levelLabel = null) {
  const levelLabels = {
    beginner: 'Beginner',
    intermediate: 'Intermediate',
    advanced: 'Advanced',
    expert: 'Expert'
  };
  
  return levelLabel || levelLabels[level] || level;
}

/**
 * Validate step completion against required objectives.
 *
 * @param {object} step - Step configuration
 * @param {Array} completedObjectives - User's stated objectives
 * @returns {object} Validation result with isValid flag and missing items
 */
export function validateStepCompletion(step, completedObjectives) {
  const missingObjectives = step.learningObjectives.filter(
    obj => !completedObjectives.includes(obj)
  );
  
  return {
    isValid: missingObjectives.length === 0,
    missingObjectives,
    completedObjectives,
    totalObjectives: step.learningObjectives.length
  };
}

/**
 * Get feature unlock message for user feedback.
 *
 * @param {Array} unlockedFeatures - Features that were unlocked
 * @returns {string} Formatted unlock message
 */
export function getFeatureUnlockMessage(unlockedFeatures) {
  if (!unlockedFeatures || unlockedFeatures.length === 0) {
    return "";
  }
  
  const features = unlockedFeatures.slice(0, 3);
  const andMore = unlockedFeatures.length > 3 ? "..." : "";
  
  return `🔓 New features unlocked: ${features.join(", ")}${andMore}`;
}

/**
 * Create a timer for step duration tracking.
 *
 * @param {number} durationMinutes - Step duration in minutes
 * @returns {object} Timer control
 */
export function createStepTimer(durationMinutes) {
  const start = Date.now();
  const end = start + (durationMinutes * 60 * 1000);
  
  return {
    start,
    end,
    startReadable: new Date(start).toLocaleTimeString(),
    endReadable: new Date(end).toLocaleTimeString(),
    getRemaining: () => {
      const now = Date.now();
      const remainingSeconds = Math.max(0, Math.ceil((end - now) / 1000));
      return `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, "0")} remaining`;
    },
    isExpired: () => Date.now() >= end,
    getProgress: () => {
      const now = Date.now();
      const span = end - start;
      const progress = span > 0 ? Math.min(100, Math.round(((now - start) / span) * 100)) : 100;
      return `${progress}%`;
    },
    getTimeLeft: () => {
      const now = Date.now();
      const secondsLeft = Math.max(0, Math.ceil((end - now) / 1000));
      return secondsLeft <= 0 
        ? "Now" 
        : `${Math.floor(secondsLeft / 60)}m ${secondsLeft % 60}s remaining`;
    }
  };
}

/**
 * Validate assessment responses against correctness and completeness.
 *
 * @param {Array} responses - Assessment responses
 * @returns {object} Validation result
 */
export function validateAssessmentResponses(responses) {
  const results = [];
  
  responses.forEach((response, index) => {
    const stepErrors = [];
    
    // Check if response was provided
    if (!response || response.score === undefined || response.score === null) {
      stepErrors.push("No response provided");
    }
    
    // Check if score is valid (0-100)
    if (response.score !== undefined && (typeof response.score !== "number" || response.score < 0 || response.score > 100)) {
      stepErrors.push(`Invalid score: ${response.score}`);
    }
    
    // Check if explanation was provided when issues exist
    if (stepErrors.length > 0 && !response.explanation) {
      stepErrors.push("No explanation provided for errors");
    }
    
    results.push({
      index,
      valid: stepErrors.length === 0,
      errors: stepErrors,
      score: response.score || 0
    });
  });
  
  return {
    isValid: results.every(r => r.valid),
    results,
    averageScore: results.reduce((sum, r) => sum + (r.score || 0), 0) / results.length
  };
}

/**
 * Format proficiency score as level label.
 *
 * @param {number} score - Proficiency score (0-100)
 * @returns {string} Proficiency level label
 */
export function scoreToProficiencyLevel(score) {
  if (score >= 95) return 'expert';
  if (score >= 90) return 'advanced';
  if (score >= 70) return 'intermediate';
  if (score > 0) return 'beginner';
  return 'unknown';
}

/**
 * Get recommended training based on proficiency level.
 *
 * @param {string} proficiencyLevel - Proficiency level
 * @param {string} roleId - Role identifier
 * @returns {Array} Recommended training modules
 */
export function getRecommendedTrainingForLevel(proficiencyLevel, roleId) {
  const trainingMap = {
    design_director: {
      beginner: ['rcd_baseline_overview', 'governance_basics', 'step_approval_fundamentals'],
      intermediate: ['advanced_analytics', 'override_decision_making'],
      advanced: ['strategic_design', 'team_leadership'],
      expert: ['innovation_workshops', 'process_improvement']
    },
    procurement: {
      beginner: ['vendor_catalog_basics', 'rfq_creation_fundamentals', 'po_workflow_basics'],
      intermediate: ['strategic_vendor_tools', 'capacity_planning_basics'],
      advanced: ['strategic_sourcing', 'relationship_management'],
      expert: ['market_leadership', 'procurement_innovation']
    },
    commercial: {
      beginner: ['boq_pricing_fundamentals', 'market_intelligence_basics'],
      intermediate: ['market_intelligence', 'risk_assessment_basics'],
      advanced: ['strategic_pricing', 'cross_bid_optimization'],
      expert: ['market_leadership', 'commercial_innovation']
    },
    production: {
      beginner: ['step_generation_basics', 'factory_matching_basics', 'quality_fundamentals'],
      intermediate: ['factory_collaboration', 'quality_tracking_tools'],
      advanced: ['strategic_factory_relationships', 'process_optimization'],
      expert: ['production_leadership', 'innovation_programs']
    },
    vendor: {
      beginner: ['profile_setup', 'catalog_management_basics'],
      intermediate: ['opportunity_management', 'performance_tracking'],
      advanced: ['strategic_bidding', 'capacity_optimization'],
      expert: ['market_leadership', 'partnership_excellence']
    },
    factory: {
      beginner: ['capability_declaration', 'catalog_management', 'opportunity_basics'],
      intermediate: ['bidding_workflow', 'production_coordination'],
      advanced: ['capacity_optimization', 'relationship_building'],
      expert: ['market_leadership', 'industry_leadership']
    }
  };
  
  const roleTraining = trainingMap[roleId];
  if (!roleTraining) {
    return [];
  }
  return roleTraining[proficiencyLevel] || [];
}

/**
 * Check if training module exists for a role and proficiency level.
 *
 * @param {string} roleId - Role identifier
 * @param {string} proficiencyLevel - Proficiency level
 * @param {string} trainingModule - Training module identifier
 * @returns {boolean} True if module exists at the proficiency level
 */
export function hasTrainingModule(roleId, proficiencyLevel, trainingModule) {
  const trainingMap = {
    design_director: {
      beginner: ['rcd_baseline_overview', 'governance_basics', 'step_approval_fundamentals'],
      intermediate: ['advanced_analytics', 'override_decision_making'],
      advanced: ['strategic_design', 'team_leadership'],
      expert: ['innovation_workshops', 'process_improvement']
    },
    procurement: {
      beginner: ['vendor_catalog_basics', 'rfq_creation_fundamentals', 'po_workflow_basics'],
      intermediate: ['strategic_vendor_tools', 'capacity_planning_basics'],
      advanced: ['strategic_sourcing', 'relationship_management'],
      expert: ['market_leadership', 'procurement_innovation']
    },
    commercial: {
      beginner: ['boq_pricing_fundamentals', 'market_intelligence_basics'],
      intermediate: ['market_intelligence', 'risk_assessment_basics'],
      advanced: ['strategic_pricing', 'cross_bid_optimization'],
      expert: ['market_leadership', 'commercial_innovation']
    },
    production: {
      beginner: ['step_generation_basics', 'factory_matching_basics', 'quality_fundamentals'],
      intermediate: ['factory_collaboration', 'quality_tracking_tools'],
      advanced: ['strategic_factory_relationships', 'process_optimization'],
      expert: ['production_leadership', 'innovation_programs']
    },
    vendor: {
      beginner: ['profile_setup', 'catalog_management_basics'],
      intermediate: ['opportunity_management', 'performance_tracking'],
      advanced: ['strategic_bidding', 'capacity_optimization'],
      expert: ['market_leadership', 'partnership_excellence']
    },
    factory: {
      beginner: ['capability_declaration', 'catalog_management', 'opportunity_basics'],
      intermediate: ['bidding_workflow', 'production_coordination'],
      advanced: ['capacity_optimization', 'relationship_building'],
      expert: ['market_leadership', 'industry_leadership']
    }
  };
  
  const roleTraining = trainingMap[roleId];
  const levelTraining = roleTraining ? roleTraining[proficiencyLevel] : null;
  
  return Array.isArray(levelTraining) && levelTraining.includes(trainingModule);
}

/**
 * Get detailed description for a training module.
 *
 * @param {string} trainingModule - Training module identifier
 * @param {string} roleId - Role identifier
 * @returns {string} Detailed description
 */
export function getTrainingModuleDescription(trainingModule, roleId) {
  const descriptions = {
    design_director: {
      rcd_baseline_overview: 'Deep dive into project-baseline components and authoring workflow',
      advanced_analytics: 'Advanced analytics tools for design impact analysis',
      override_decision_making: 'Learn to make and justify governance override decisions',
      strategic_design: 'Strategic design leadership and team mentoring capabilities',
      team_leadership: 'Leading and mentoring other design professionals'
    },
    procurement: {
      vendor_catalog_basics: 'Fundamental vendor catalog navigation and management',
      strategic_vendor_tools: 'Advanced vendor management tools and strategies',
      capacity_planning_basics: 'Capacity planning fundamentals for procurement optimization',
      strategic_sourcing: 'Strategic sourcing decision frameworks',
      relationship_management: 'Building and maintaining strategic vendor relationships',
      market_leadership: 'Market leadership and industry trend leadership',
      procurement_innovation: 'Innovation programs for procurement process improvement'
    },
    commercial: {
      boq_pricing_fundamentals: 'Core BOQ pricing principles and validation',
      market_intelligence_basics: 'Market intelligence basics and trend analysis',
      risk_assessment_basics: 'Risk identification and mitigation strategies',
      strategic_pricing: 'Advanced pricing strategy and optimization techniques',
      cross_bid_optimization: 'Cross-bid learning and optimization',
      market_leadership: 'Market trend analysis and industry leadership',
      commercial_innovation: 'Innovation programs for commercial process improvement'
    },
    production: {
      step_generation_basics: 'STEP generation fundamentals for fabrication output',
      factory_matching_basics: 'Factory capability matching fundamentals',
      quality_fundamentals: 'Quality management basics for production',
      factory_collaboration: 'Factory communication and collaboration basics',
      quality_tracking_tools: 'Performance tracking tools basics',
      strategic_factory_relationships: 'Strategic factory relationship development',
      process_optimization: 'Production process optimization techniques',
      production_leadership: 'Production leadership capabilities',
      innovation_programs: 'Production innovation programs'
    },
    vendor: {
      profile_setup: 'Profile setup and management basics',
      opportunity_management: 'Opportunity viewing and response management basics',
      performance_tracking: 'Performance tracking and analytics basics',
      strategic_bidding: 'Strategic bidding fundamentals',
      capacity_optimization: 'Capacity planning optimization',
      partnership_excellence: 'Partnership excellence development',
      market_leadership: 'Market leadership and industry trend leadership'
    },
    factory: {
      capability_declaration: 'Capability declaration fundamentals',
      catalog_management: 'Catalog management fundamentals',
      opportunity_basics: 'Opportunity viewing and response basics',
      bidding_workflow: 'Bidding workflow fundamentals',
      production_coordination: 'Production coordination basics',
      relationship_building: 'Relationship building fundamentals'
    }
  };
  
  return descriptions[roleId]?.[trainingModule] || null;
}

/**
 * Get sample recommended training for demonstrating the onboarding system.
 *
 * @returns {Array} Array of sample training modules
 */
export function getSampleTrainingForDemonstration() {
  return [
    {
      roleId: 'vendor',
      proficiencyLevel: 'beginner',
      trainingModule: 'profile_setup'
    },
    {
      roleId: 'factory',
      proficiencyLevel: 'beginner',
      trainingModule: 'capability_declaration'
    },
    {
      roleId: 'procurement',
      proficiencyLevel: 'beginner',
      trainingModule: 'vendor_catalog_basics'
    },
    {
      roleId: 'design_director',
      proficiencyLevel: 'beginner',
      trainingModule: 'rcd_baseline_overview'
    },
    {
      roleId: 'production',
      proficiencyLevel: 'beginner',
      trainingModule: 'step_generation_basics'
    }
  ];
}

/**
 * Create feature unlock notification message.
 *
 * @param {Array} unlockedFeatures - Features that were unlocked
 * @returns {string} Formatted message
 */
export function formatFeatureUnlockMessage(unlockedFeatures) {
  if (!unlockedFeatures || unlockedFeatures.length === 0) {
    return "";
  }
  
  const features = unlockedFeatures.slice(0, 3);
  const andMore = unlockedFeatures.length > 3 ? "..." : "";
  
  return `🔓 New features unlocked: ${features.join(", ")}${andMore}`;
}