/**
 * Production role-specific coaching module.
 *
 * Provides role-specific training for Production team members
 * focusing on manufacturing handoff, factory collaboration, quality management,
 * and production coordination.
 */

import { tr } from "../../i18n.js";

export const productionCoaching = {
  roleId: 'production',
  roleName: 'Production',
  proficiencyLevel: 'beginner',
  
  learningObjectives: [
    'manage_step_handoffs',
    'collaborate_with_factories',
    'track_quality',
    'coordinate_production'
  ],
  
  steps: [
    {
      id: 'prod_1_production_overview',
      title: tr('Production Role in Orchestration System'),
      description: tr(
        'Understand how Production fits into the orchestration system, managing ' +
        'manufacturing handoffs, factory collaboration, and quality management.'
      ),
      durationMinutes: 5,
      learningObjectives: [
        'understand_production_role',
        'recognize_manufacturing_handoff',
        'understand_factory_collaboration',
        'understand_quality_importance'
      ],
      controls: [
        '#step-decisions-drawer',
        '#factory-collaboration-portal',
        '#quality-management-tools'
      ],
      coachingTips: [
        'Your work ensures fabrication readiness and delivery quality',
        'Collaboration with factories improves communication and issue resolution',
        'Quality management prevents costly rework and delays'
      ]
    },
    {
      id: 'prod_2_step_handoffs',
      title: tr('STEP Handoff Management'),
      description: tr(
        'Learn to review, approve, and manage STEP fabrication handoffs, ' +
        'ensuring only fabrication-ready geometry is released to factories.'
      ),
      durationMinutes: 15,
      learningObjectives: [
        'review_step_queue',
        'make_step_decisions',
        'approve_fabrication_outputs',
        'withdraw_deliverables'
      ],
      controls: [
        '#step-decisions-drawer',
        '#issue-outputs',
        '#manufacturing-view-mode'
      ],
      coachingTips: [
        'STEP is for high-precision fabrication, not coordination (use IFC for that)',
        'Review STEP quality bar before approving - it checks geometry and validity',
        'Only approved STEP files are issued to factories'
      ],
      assessmentQuestions: [
        {
          question: tr('When is a STEP handoff required?'),
          options: [
            { text: tr('For all items that need fabrication'), score: 0 },
            { text: tr('Only for high-value, complex geometries'), score: 70 },
            { text: tr('Only for items where IFC geometry is insufficient'), score: 100 },
            { text: tr('Never - use IFC for everything'), score: 0 }
          ],
          explanation: tr('STEP handoffs are required when geometry precision is needed beyond what IFC provides: complex 3D geometries, high-value parts, or proprietary components. If IFC is sufficient, STEP is optional.')
        },
        {
          question: tr('How do you validate STEP geometry quality?'),
          options: [
            { text: tr('I accept files without checking them'), score: 0 },
            { text: tr('I check the STEP quality bar and review geometry before approving'), score: 100 },
            { text: tr('I only review the file name'), score: 0 },
            { text: tr('I don\'t validate geometry'), score: 0 }
          ],
          explanation: tr('STEP geometry quality is validated via the quality bar: manifold checks, tolerance verification, envelope constraints, and unit checks. Review the quality bar before approving to ensure fabrication readiness.')
        },
        {
          question: tr('Who can approve STEP handoffs?'),
          options: [
            { text: tr('Any team member can approve'), score: 0 },
            { text: tr('Only the fabrication lead can approve'), score: 50 },
            { text: tr('Design Director or designated approver'), score: 100 },
            { text: tr('Production team can self-approve'), score: 0 }
          ],
          explanation: tr('STEP handoff approval requires approver-level permissions to ensure design intent is maintained and inappropriate STEP is not issued.')
        }
      ]
    },
    {
      id: 'prod_3_factory_collaboration',
      title: tr('Factory Collaboration Portal'),
      description: tr(
        'Learn to use the factory collaboration portal for production tracking, ' +
        'issue resolution, milestone tracking, and change orders.'
      ),
      durationMinutes: 15,
      learningObjectives: [
        'track_production_milestones',
        'manage_issue_resolution',
        'coordinate_change_orders',
        'update_production_calendar'
      ],
      controls: [
        '#factory-collaboration-portal',
        '#issue-resolution',
        '#change-order-workflow'
      ],
      coachingTips: [
        'Track production milestones to stay ahead of schedule',
        'Communicate issues early and document resolution',
        'Use change order workflow for design revisions'
      ],
      assessmentQuestions: [
        {
          question: tr('How do you track production milestones?'),
          options: [
            { text: tr('Contact factories directly via email'), score: 0 },
            { text: tr('Use the factory collaboration portal dashboard'), score: 100 },
            { text: tr('Follow up with schedulers by phone'), score: 40 },
            { text: tr('Wait for status updates in the portal'), score: 0 }
          ],
          explanation: tr('The factory collaboration portal provides real-time milestone tracking. Communicating directly by email creates data gaps. Use the portal for the most current information.')
        },
        {
          question: tr('How do you handle design revisions during production?'),
          options: [
            { text: tr('Notify factories and hope for understanding'), score: 0 },
            { text: tr('Use the change order workflow with documentation'), score: 100 },
            { text: tr('Stop production and re-start after revision'), score: 0 },
            { text: tr('Email revised drawings to all factories'), score: 40 }
          ],
          explanation: tr('Change order workflow with documentation is the proper approach. It tracks revision changes, provides audit trail, and ensures all factories get the latest information simultaneously.')
        }
      ]
    },
    {
      id: 'prod_4_quality_management',
      title: tr('Quality Management & Tracking'),
      description: tr(
        'Understand quality metrics, defect tracking, root cause analysis, ' +
        'continuous improvement programs, and relationship scoring.'
      ),
      durationMinutes: 15,
      learningObjectives: [
        'understand_quality_metrics',
        'track_defects',
        'perform_root_cause_analysis',
        'improve_quality_scores'
      ],
      controls: [
        '#quality-dashboard',
        '#defect-tracking',
        'improvement-programs',
        '#relationship-scoring'
      ],
      coachingTips: [
        'Quality metrics track on-time delivery, quality ratings, and communication',
        'Every defect should have root cause analysis documented',
        'Relationship scoring helps vendors advance their tiers'
      ],
      assessmentQuestions: [
        {
          question: tr('What constitutes a quality defect in fabrication?'),
          options: [
            { text: tr('Any item that doesn\'t meet specs'), score: 0 },
            { text: tr('Items that deviate from approved STEP or IFC'), score: 100 },
            { text: tr('Items that fail during quality inspection'), score: 50 },
            { text: tr('Items delivered late'), score: 0 }
          ],
          explanation: tr('Quality defects include: geometry deviation from approved STEP/IFC, items that fail quality inspection, or items delivered late. The distinction matters: geometry deviation prevents fabrication, inspection failures disrupt production, and late delivery impacts schedules.')
        },
        {
          question: tr('How do you improve quality scores?'),
          options: [
            { text: tr('Ship faster to avoid delays'), score: 0 },
            { text: tr('Resolve defects faster and more completely'), score: 100 },
            { text: tr('Provide more detailed drawings upfront'), score: 50 },
            { text: tr('Use better materials and specifications'), score: 40 }
          ],
          explanation: tr('Quality improvement requires: faster resolution of defects, more detailed upfront specifications, and using better materials. Track defect root causes to prevent recurrence.')
        }
      ]
    },
    {
      id: 'prod_5_production_coordination',
      title: tr('Production Coordination'),
      description: tr(
        'Learn to coordinate production schedules, balance work packages across ' +
        'multiple factories, and manage installation timing and sequencing.'
      ),
      durationMinutes: 10,
      learningObjectives: [
        'coordinate_production_schedules',
        'balance_work_packages',
        'manage_installation_timing',
        'coordinate_installation'
      ],
      controls: [
        '#production-schedule',
        '#package-balancing',
        '#installation-timing'
      ],
      coachingTips: [
        'Coordinate production schedules with installation requirements',
        'Balance work packages to optimize factory utilization',
        'Avoid sequencing conflicts between different trades'
      ],
      assessmentQuestions: [
        {
          question: tr('How do you avoid sequencing conflicts?'),
          options: [
            { text: tr('Let schedulers figure it out'), score: 0 },
            { text: tr('Use production coordination tools to identify conflicts'), score: 100 },
            { text: tr('Sequence trades in the timeline order'), score: 70 },
            { text: tr('Let each trade manage its own schedule'), score: 0 }
          ],
          explanation: tr('Production coordination tools help identify timeline conflicts early. Coordinate trades in the timeline order and use the coordination panel to resolve conflicts.')
        },
        {
          question: tr('What is the goal of work package balancing?'),
          options: [
            { text: tr('Use all available factory capacity evenly'), score: 0 },
            { text: tr('Optimize for utilization and cost efficiency'), score: 100 },
            { text: tr('Prioritize critical path items regardless of cost'), score: 70 },
            { text: tr('Assign work packages to the lowest bidder'), score: 0 }
          ],
          explanation: tr('Work package balancing optimizes both utilization (not overloading any factory) and cost efficiency (finding best-value manufacturing). The goal is total system optimization.')
        }
      ]
    },
    {
      id: 'prod_6_guided_run',
      title: tr('Guided First Run'),
      description: tr(
        'Complete a practical walkthrough with STEP handoff review, factory ' +
        'collaboration portal, quality management, and production coordination.'
      ),
      durationMinutes: 20,
      learningObjectives: [
        'review_step_queue',
        'practice_factory_collaboration',
        'manage_quality_tracking',
        'coordinate_production_schedule'
      ],
      controls: [
        '#step-decisions-drawer',
        '#factory-collaboration-portal',
        '#quality-dashboard',
        '#production-schedule'
      ],
      coachingTips: [
        'Follow the spine: Understand (analyze) → Decide (review proposals) → Issue (issue STEP)',
        'Use factory collaboration for any communication with factories',
        'Check quality dashboard to track your vendor relationships'
      ]
    }
  ],
  
  assessmentQuestions: [
    {
      question: tr('How confident are you in your ability to manage STEP handoffs?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('STEP handoff management is a core Production responsibility. This assesses your capability with fabrication gatekeeping.')
    },
    {
      question: tr('How confident are you in your ability to collaborate with factories?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Factory collaboration enables issue resolution, milestone tracking, and change order management. This assesses your capability with factory relationship management.')
    },
    {
      question: tr('How confident are you in your ability to track quality?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Quality tracking helps improve vendor relationships and your tier status. This assesses your capability with performance analytics and improvement.')
    },
    {
      question: tr('How confident are you in your ability to coordinate production?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Production coordination affects multiple trades. This assesses your capability with schedule management and conflict resolution.')
    }
  ],
  
  featureUnlockCriteria: {
    'quality_dashboard': {
      requiredProficiency: 'beginner',
      requiredSteps: ['prod_4_quality_management'],
      assessmentScore: 70,
      description: 'Quality dashboard and analytics'
    },
    'step_decisions_drawer': {
      requiredProficiency: 'beginner',
      requiredSteps: ['prod_2_step_handoffs'],
      description: 'STEP decisions drawer access'
    },
    'factory_collaboration_portal': {
      requiredProficiency: 'beginner',
      requiredSteps: ['prod_3_factory_collaboration'],
      description: 'Factory collaboration portal access'
    },
    'change_order_workflow': {
      requiredProficiency: 'intermediate',
      requiredSteps: ['prod_3_factory_collaboration'],
      assessmentScore: 70,
      description: 'Change order workflow'
    },
    'strategic_factory_relationships': {
      requiredProficiency: 'advanced',
      assessmentScore: 90,
      description: 'Strategic factory relationship development'
    }
  },
  
  helpTopics: [
    {
      id: 'prod_step_management',
      title: 'STEP Handoff Management',
      keywords: ['step', 'handoff', 'fabrication', 'approval'],
      answer: tr(
        'Access STEP Decisions from the Decide stage. Review ' +
        'each queued item. Confirm (required STEP) or waive (no STEP ' +
        'needed). Only approved STEP files are issued to factories.'
      )
    },
    {
      id: 'prod_factory_collaboration',
      title: 'Factory Collaboration Portal',
      keywords: ['factory collaboration', 'portal', 'tracking', 'milestones'],
      answer: tr(
        'Access Factory Collaboration from the Issue stage. Track production ' +
        'milestones, communicate issues, and manage change orders in the factory ' +
        'collaboration portal. This is your primary interface with factory partners.'
      )
    },
    {
      id: 'prod_quality_tracking',
      title: 'Quality Tracking Dashboard',
      keywords: ['quality', 'tracking', 'dashboard', 'defects', 'root cause'],
      answer: tr(
        'The quality dashboard tracks performance metrics: on-time delivery, quality ratings, ' +
        'communication scores, and tier status. Use it to identify improvement areas, ' +
        'track trends, and understand your competitive position.'
      )
    },
    {
      id: 'prod_production_coordination',
      title: 'Production Coordination',
      keywords: ['production coordination', 'scheduling', 'coordination', 'timeline'],
      answer: tr(
        'Coordinate production schedules using the production coordination tools. This ' +
        'helps balance work packages across factories, avoid timeline conflicts, and ' +
        'ensure smooth installation sequencing. Coordinate with installation teams to prevent ' +
        'sequencing conflicts that could stall production.'
      )
    },
    {
      id: 'prod_risk_mitigation',
      title: 'Risk Mitigation',
      keywords: ['risk mitigation', 'contingency planning', 'delivery delays'],
      answer: tr(
        'Use risk mitigation tools to identify and plan for: vendor concentration ' +
        '(single-source dependency), price volatility (unstable materials), scope creep ' +
        '(uncontrolled expansion), and delivery delays. Document mitigation strategies ' +
        'and contingency planning to protect against these risks.'
      )
    }
  ],
  
  scenarios: [
    {
      id: 'scenario_prod_1',
      title: 'Quality Decline',
      description: 'What if a factory\'s quality rating declines?',
      solution: tr(
        'Review the quality dashboard to understand the trend. Engage with ' +
        'the factory to understand the issue and their improvement plan. Offer ' +
        'joint improvement programs. Focus on consistent delivery quality to recover ' +
        'your tier status.'
      )
    },
    {
      id: 'scenario_prod_2',
      title: 'Timeline Compression',
      description: 'What if project timeline is compressed?',
      solution: tr(
        'Review production coordination to identify bottlenecks. Engage with ' +
        'affected factories to understand their capacity constraints. Offer to ' +
        'priority loading, additional capacity, or schedule adjustments. Document ' +
        'timeline impacts for downstream activities.'
      )
    },
    {
      id: 'scenario_prod_3',
      title: 'Multi-Factory Coordination',
      description: 'How do you coordinate multiple factories?',
      solution: tr(
        'Use the factory collaboration portal to track all factory commitments. The ' +
        'production coordination tools show balanced work package allocations. Coordinate ' +
        'installation sequencing, milestone alignment, and change orders to keep ' +
        'all stakeholders synchronized and informed.'
      )
    },
    {
      id: 'scenario_prod_4',
      title: 'Design Revision During Production',
      description: 'What if design changes during production?',
      solution: tr(
        'Use the change order workflow: document the revision, update specifications, ' +
        'notify affected factories via collaboration portal, adjust work packages, ' +
        'and document changes in the system. This maintains audit trail and ' +
        'keeps everyone synchronized.'
      )
    }
  ]
};

export default productionCoaching;