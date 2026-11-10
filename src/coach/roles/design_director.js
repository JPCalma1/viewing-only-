/**
 * Design Director role-specific coaching module.
 *
 * Provides role-specific training content and guidance for Design Directors
 * focusing on RCD baseline authoring, governance responsibilities, and
 * design impact analytics.
 *
 * This module is loaded dynamically based on the user's detected role.
 */

import { tr } from "../../i18n.js";
import { applyAaSeatCoach } from "../../aa_seat_coach.js";

/**
 * Design Director coaching module configuration.
 * Defines all steps, learning objectives, and assessment questions for the
 * Design Director onboarding journey.
 */
export const designDirectorCoaching = {
  roleId: 'design_director',
  roleName: 'Design Director',
  proficiencyLevel: 'beginner',
  
  /**
   * Core learning objectives for Design Directors
   */
  learningObjectives: [
    'author_rcd_baseline',
    'review_governance',
    'approve_step_handoffs',
    'understand_design_impact',
    'use_analytics_tools'
  ],
  
  /**
   * Onboarding steps in order
   */
  steps: [
    {
      id: 'dd_1_platform_purpose',
      title: tr('Platform Purpose & Your Role'),
      description: tr(
        'AEP AI is a live industrialized-construction orchestration system, ' +
        'not a BIM viewer. As Design Director, you play a critical role in authoring ' +
        'design-intent pack baselines and ensuring design intent translates ' +
        'properly to fabrication.'
      ),
      durationMinutes: 5,
      learningObjectives: [
        'explain_platform_purpose',
        'understand_director_role',
        'recognize_governance_importance'
      ],
      controls: [
        '#rcd-window',
        '#governance-panel',
        '#release-gate'
      ],
      coachingTips: [
        'Project baselines are your project\'s approved design specifications',
        'Your decisions directly impact fabrication and procurement',
        'Vendor Links and Platform Command are the human gates — old Governance is Menu-only'
      ]
    },
    {
      id: 'dd_2_rcd_basics',
      title: tr('Project baseline fundamentals'),
      description: tr(
        'Learn to author and update project baselines that define ' +
        'the approved design constraints, datums, clearances, and regulatory minima ' +
        'for your project.'
      ),
      durationMinutes: 15,
      learningObjectives: [
        'understand_rcd_components',
        'author_basic_baseline',
        'identify_quality_checks'
      ],
      controls: [
        '#rcd-window',
        '#view-baseline',
        '#ingest-baseline'
      ],
      coachingTips: [
        'Baseline components: datums, spatial constraints, clearances, regulatory minima',
        'Always validate baselines against current design documents',
        'Use the "Ingest / Update baseline" button to make changes'
      ],
      assessmentQuestions: [
        {
          question: tr('What are the three main components of a project baseline?'),
          options: [
            { text: tr('Dimensions, materials, and finishes'), score: 0 },
            { text: tr('Datums, clearances, and regulatory minima'), score: 100 },
            { text: tr('IFC models, BOQ data, and drawings'), score: 0 },
            { text: tr('Coordinates, elevations, and plans'), score: 0 }
          ],
          explanation: tr('Project baselines define spatial reference systems, required clearances, and minimum regulatory requirements.')
        },
        {
          question: tr('When should you update a project baseline?'),
          options: [
            { text: tr('Never once approved'), score: 0 },
            { text: tr('Only when major design changes occur'), score: 70 },
            { text: tr('Whenever any stakeholder requests it'), score: 40 },
            { text: tr('When regulatory or fabrication requirements change'), score: 100 }
          ],
          explanation: tr('Project baselines should be updated when material changes affect fabrication compliance or regulatory requirements change.')
        }
      ]
    },
    {
      id: 'dd_3_governance_basics',
      title: tr('Decision Space — Accept / Reject'),
      description: tr(
        'Decide home is Decision Space. Accept or Reject what holds the bid, with one reason. Vendor Links (Menu) after types exist. ' +
        'Clearance lives on Platform Command. Old Governance is Menu-only.'
      ),
      durationMinutes: 10,
      learningObjectives: [
        'review_governance_proposals',
        'understand_release_gate',
        'make_acceptance_decisions'
      ],
      controls: [
        '#decision_space_panel',
        '#manufacturing_panel'
      ],
      coachingTips: [
        'Accept, Reject, or Defer on Vendor Links after types exist',
        'Clearance / release gate lives on Platform Command',
        'Old Governance is Menu-only — not the Decide home'
      ],
      assessmentQuestions: [
        {
          question: tr('What are the three possible release gate states?'),
          options: [
            { text: tr('Pass, fail, warning'), score: 0 },
            { text: tr('Go, hold, no-go'), score: 100 },
            { text: tr('Approved, pending, rejected'), score: 0 },
            { text: tr('Ready, review needed, blocked'), score: 40 }
          ],
          explanation: tr('Release gates use Go (pass), Hold (review needed), and No-go (block) states to clearly communicate readiness.')
        }
      ]
    },
    {
      id: 'dd_4_step_approval',
      title: tr('STEP Handoff Decisions'),
      description: tr(
        'Learn to review and approve STEP fabrication handoffs, ensuring that ' +
        'only fabrication-ready geometry is released to factories.'
      ),
      durationMinutes: 10,
      learningObjectives: [
        'review_step_queue',
        'make_step_decisions',
        'approve_fabrication_outputs'
      ],
      controls: [
        '#step-decisions-drawer',
        '#decide-stage',
        '#issue-outputs'
      ],
      coachingTips: [
        'STEP is for fabrication precision, not coordination (use IFC for that)',
        'Review each STEP handoff request against design requirements',
        'Only approve STEP files that are truly fabrication-ready'
      ],
      assessmentQuestions: [
        {
          question: tr('What is the primary purpose of STEP files in AEP AI?'),
          options: [
            { text: tr('Building coordination and visualization'), score: 0 },
            { text: tr('High-precision fabrication and manufacturing handoff'), score: 100 },
            { text: tr('Document archiving and revision tracking'), score: 0 },
            { text: tr('Cross-team communication and collaboration'), score: 0 }
          ],
          explanation: tr('STEP files are specifically for high-precision fabrication geometry and manufacturing handoff, not for building coordination.')
        },
        {
          question: tr('Who should approve STEP handoffs?'),
          options: [
            { text: tr('Any team member can approve'), score: 0 },
            { text: tr('Only the fabrication lead'), score: 50 },
            { text: tr('Design Director or designated approver'), score: 100 },
            { text: tr('No approval needed'), score: 0 }
          ],
          explanation: tr('STEP handoff approvals require Design Director or approver-level permissions to ensure design intent is maintained.')
        }
      ]
    },
    {
      id: 'dd_5_design_analytics',
      title: tr('Design Impact Analytics'),
      description: tr(
        'Understand how your design decisions impact downstream processes like ' +
        'fabrication, vendor selection, and procurement.'
      ),
      durationMinutes: 10,
      learningObjectives: [
        'understand_downstream_impact',
        'use_analytics_tools',
        'consider_fabrication_constraints'
      ],
      controls: [
        '#analytics-dashboard',
        '#reuse-ratio-display',
        '#fabrication-impact'
      ],
      coachingTips: [
        'Your design choices affect vendor capability requirements',
        'High reuse ratio reduces fabrication complexity and cost',
        'Analytics help you make DFMA-optimal design decisions'
      ],
      assessmentQuestions: [
        {
          question: tr('What is the prime directive that AEP AI optimizes for?'),
          options: [
            { text: tr('Minimize cost and maximize profit'), score: 0 },
            { text: tr('Minimize distinct part types (M_t) and maximize deployment (I_s)'), score: 100 },
            { text: tr('Maximize production speed and minimize lead time'), score: 0 },
            { text: tr('Minimize vendor count and maximize quality'), score: 40 }
          ],
          explanation: tr('The prime directive is to minimize the number of distinct manufacturable types (M_t) while maximizing deployment (I_s) - expressed as reuse ratio I_s / M_t.')
        }
      ]
    },
    {
      id: 'dd_6_guided_run',
      title: tr('Guided First Run'),
      description: tr(
        'Complete a guided walkthrough with a sample bid, practicing project-baseline review, ' +
        'governance approval, and understanding your role in the decide loop.'
      ),
      durationMinutes: 20,
      learningObjectives: [
        'practice_rcd_review',
        'practice_governance_review',
        'practice_step_approval',
        'navigate_decide_loop'
      ],
      controls: [
        '#toggle_versions',
        '#toggle_governance',
        '#step-decisions-drawer',
        '#issue-outputs'
      ],
      coachingTips: [
        'Tabs are a guide: Bring in · Understand · Decide · Issue — yellow What\'s next owns the click',
        'Take your time to understand each proposal before deciding',
        'Use the "Next" hint to understand what to do next'
      ]
    }
  ],
  
  /**
   * Final proficiency assessment questions
   */
  assessmentQuestions: [
    {
      question: tr('How confident are you in your ability to author project baselines?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Project baseline authoring is a core Design Director responsibility. This assesses your fundamental capability.')
    },
    {
      question: tr('How confident are you in your ability to Accept, Reject, or Defer?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Decide is Decision Space — Accept / Reject what holds the bid, with one reason. Vendor Links is in Menu after types exist. Clearance lives on Platform Command. This assesses your decision-making capability.')
    },
    {
      question: tr('How confident are you in your ability to approve STEP handoffs?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('STEP handoff approval requires understanding of fabrication requirements and geometry quality. This assesses your fabrication gatekeeping capability.')
    },
    {
      question: tr('How confident are you in your ability to use design analytics?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Design analytics help you understand the impact of your choices and make DFMA-optimized decisions. This assesses your analytical capability.')
    },
    {
      question: tr('How confident are you in your ability to drive the decide loop?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('The decide loop is your primary workflow. This assesses your ability to navigate Bring in → Understand → Decide → Issue effectively.')
    }
  ],
  
  /**
   * Progressive feature unlock criteria
   */
  featureUnlockCriteria: {
    'basic_navigation': {
      requiredProficiency: 'beginner',
      requiredSteps: ['dd_1_platform_purpose'],
      description: 'Basic navigation and panel access'
    },
    'rcd_window': {
      requiredProficiency: 'beginner',
      requiredSteps: ['dd_2_rcd_basics'],
      description: 'Project baseline window access'
    },
    'governance_panel': {
      requiredProficiency: 'beginner',
      requiredSteps: ['dd_3_governance_basics'],
      description: 'Vendor Links access (old Governance is Menu-only)'
    },
    'step_decisions_drawer': {
      requiredProficiency: 'beginner',
      requiredSteps: ['dd_4_step_approval'],
      description: 'STEP decisions drawer access'
    },
    'advanced_analytics': {
      requiredProficiency: 'intermediate',
      requiredSteps: ['dd_5_design_analytics'],
      assessmentScore: 70,
      description: 'Advanced design analytics dashboard'
    },
    'override_capable': {
      requiredProficiency: 'intermediate',
      requiredSteps: ['dd_3_governance_basics'],
      assessmentScore: 70,
      description: 'Ability to override clearance on Platform Command'
    },
    'strategic_tools': {
      requiredProficiency: 'advanced',
      requiredSteps: ['dd_5_design_analytics'],
      assessmentScore: 90,
      description: 'Strategic design and analysis tools'
    },
    'team_leadership': {
      requiredProficiency: 'advanced',
      assessmentScore: 90,
      description: 'Team mentoring and leadership features'
    }
  },
  
  /**
   * Role-specific help topics for Product Help system
   */
  helpTopics: [
    {
      id: 'dd_rcd_baseline',
      title: 'Project baseline authoring',
      keywords: ['rcd', 'baseline', 'reference condition', 'datum', 'clearance', 'regulatory'],
      answer: tr(
        'The design-intent pack is your project\'s approved design baseline. ' +
        'To author or update a project baseline: Open the baseline window in Understand, click ' +
        '"Ingest / Update baseline," provide the baseline configuration file, and submit for ' +
        'approval. The runtime uses your approved baseline to validate all fabrication ' +
        'decisions and guidance.'
      )
    },
    {
      id: 'dd_governance',
      title: 'Vendor Links and Decide',
      keywords: ['governance', 'proposal', 'approve', 'reject', 'defer', 'gate', 'vendor links'],
      answer: tr(
        'Decision Space is the Decide home. Accept / Reject what holds this bid, with one reason. ' +
        'Vendor Links is a Menu panel after types exist. Clearance lives on Platform Command. Old Governance is ' +
        'Menu-only — not the Decide home. Every decision is audited.'
      )
    },
    {
      id: 'dd_step_handoff',
      title: 'STEP Handoff Decisions',
      keywords: ['step', 'handoff', 'fabrication', 'approve', 'waive'],
      answer: tr(
        'STEP handoffs determine which BOQ items require fabrication-grade geometry. ' +
        'Review the queue in the STEP Decisions drawer. You can Confirm (requires STEP) ' +
        'or Waive (no STEP needed). Only fabrication handoffs that pass quality checks ' +
        'should be confirmed. This gates what geometry is released to factories.'
      )
    },
    {
      id: 'dd_release_gate',
      title: 'Release Gate Authority',
      keywords: ['release gate', 'go', 'hold', 'no-go', 'authority'],
      answer: tr(
        'The release gate is the final quality gate before results are issued. ' +
        'As Design Director, you have approval authority. Go = ready to issue, Hold = ' +
        'needs review, No-go = blocked. You can override a No-go with a documented ' +
        'justification, but this should be rare and exceptional.'
      )
    },
    {
      id: 'dd_design_impact',
      title: 'Design Impact on Fabrication',
      keywords: ['design impact', 'fabrication', 'vendor', 'analytics'],
      answer: tr(
        'Your design decisions directly affect fabrication complexity and vendor ' +
        'selection. High reuse ratios reduce fabrication cost, while complex geometries ' +
        'limit vendor options. Use design analytics to understand these impacts ' +
        'before finalizing design decisions.'
      )
    }
  ],
  
  /**
   * Common scenarios and solutions for Design Directors
   */
  scenarios: [
    {
      id: 'scenario_dd_1',
      title: 'Approving a STEP handoff',
      description: 'How do I know if a STEP file is ready for fabrication?',
      solution: tr(
        'Review the STEP Decisions drawer. Check that: 1) The IFC has usable ' +
        'dimensions, 2) The geometry quality bar passes, 3) The STEP satisfies ' +
        'fabrication requirements. Only confirm when all three conditions are met.'
      )
    },
    {
      id: 'scenario_dd_2',
      title: 'Updating an approved baseline',
      description: 'Can I change a project baseline after it\'s approved?',
      solution: tr(
        'Yes, but with governance. Use "Ingest / Update baseline" to submit changes. ' +
        'The system tracks baseline versions; every save records the status a person ' +
        'chose (draft or approved) — the platform never approves a baseline on its own.'
      )
    },
    {
      id: 'scenario_dd_3',
      title: 'Overriding a No-go gate',
      description: 'When can I override a No-go release gate?',
      solution: tr(
        'Override a No-go only when there\'s a documented business justification ' +
        'and you accept the responsibility. Document why the gate is No-go, your ' +
        'rationale for overriding, and any risks. This creates an audit trail.'
      )
    },
    {
      id: 'scenario_dd_4',
      title: 'Multiple baseline versions',
      description: 'How do I manage multiple baseline versions?',
      solution: tr(
        'The baseline window shows version history. Each version has a status (draft, ' +
        'approved, superseded). Only the approved version is used by the runtime. ' +
        'Superseded versions remain for audit but don\'t affect active runs.'
      )
    },
    {
      id: 'scenario_dd_5',
      title: 'Collaborative baseline development',
      description: 'Can multiple people work on a project baseline?',
      solution: tr(
        'Currently baseline authoring is single-author (Design Director). For collaborative ' +
        'development, create the baseline as a team, then submit for approval. ' +
        'Future enhancements may support collaborative drafting workflows.'
      )
    }
  ]
};

/**
 * Get a specific coaching step for the Design Director role.
 *
 * @param {string} stepId - Step identifier
 * @returns {object|null} Step configuration or null if not found
 */
export function getDesignDirectorStep(stepId) {
  return designDirectorCoaching.steps.find(step => step.id === stepId) || null;
}

/**
 * Get the next coaching step for the Design Director role.
 *
 * @param {Array} completedSteps - Array of completed step IDs
 * @returns {object|null} Next step or null if complete
 */
export function getNextDesignDirectorStep(completedSteps) {
  return designDirectorCoaching.steps.find(
    step => !completedSteps.includes(step.id)
  ) || null;
}

/**
 * Get help topics relevant to Design Directors.
 *
 * @returns {Array} Array of help topic objects
 */
export function getDesignDirectorHelpTopics() {
  return designDirectorCoaching.helpTopics;
}

/**
 * Get scenario guidance for a specific situation.
 *
 * @param {string} scenarioId - Scenario identifier
 * @returns {object|null} Scenario solution or null if not found
 */
export function getDesignDirectorScenario(scenarioId) {
  return designDirectorCoaching.scenarios.find(
    scenario => scenario.id === scenarioId
  ) || null;
}

/**
 * Get all Design Director assessment questions.
 *
 * @returns {Array} Array of assessment question objects
 */
export function getDesignDirectorAssessment() {
  return designDirectorCoaching.assessmentQuestions;
}

/**
 * Check if a feature is available for the Design Director at a given proficiency level.
 *
 * @param {string} featureId - Feature identifier
 * @param {string} proficiencyLevel - Current proficiency level
 * @returns {boolean} True if feature is available
 */
export function isDesignDirectorFeatureAvailable(featureId, proficiencyLevel) {
  const criteria = designDirectorCoaching.featureUnlockCriteria[featureId];
  
  if (!criteria) {
    return false;
  }
  
  // Check proficiency level requirement
  const proficiencyLevels = ['beginner', 'intermediate', 'advanced', 'expert'];
  const currentLevelIndex = proficiencyLevels.indexOf(proficiencyLevel);
  const requiredLevelIndex = proficiencyLevels.indexOf(criteria.requiredProficiency);
  
  if (currentLevelIndex < requiredLevelIndex) {
    return false;
  }
  
  // Check assessment score requirement if specified
  if (criteria.assessmentScore !== undefined) {
    // Score would need to be retrieved from assessment results
    // This is a placeholder - actual implementation would check real scores
    return false; // Would check against actual assessment score
  }
  
  return true;
}

applyAaSeatCoach(designDirectorCoaching);

export default designDirectorCoaching;