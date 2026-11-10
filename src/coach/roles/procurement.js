/**
 * Procurement role-specific coaching module.
 *
 * Provides role-specific training content for Procurement team members
 * focusing on vendor catalog management, RFQ creation, and PO workflows.
 */

import { tr } from "../../i18n.js";
import { AS_BUILT_PROCUREMENT_FACE } from "../../sos_doctrine.js";

export const procurementCoaching = {
  roleId: 'procurement',
  roleName: 'Procurement',
  proficiencyLevel: 'beginner',
  
  learningObjectives: [
    'manage_vendor_catalog',
    'create_rfqs',
    'manage_purchase_orders',
    'develop_vendor_relationships'
  ],
  
  steps: [
    {
      id: 'proc_1_procurement_overview',
      title: tr('Procurement in the Orchestration Loop'),
      description: tr(
        'Understand how Procurement fits into the orchestration system, managing ' +
        'vendor relationships, RFQs, and purchase orders while collaborating with ' +
        'Design, Commercial, and Production teams.'
      ),
      durationMinutes: 5,
      learningObjectives: [
        'understand_procurement_role',
        'recognize_vendor_importance',
        'understand_workflow_integration'
      ],
      controls: [
        '#vendor-catalog-panel',
        '#procurement-panel',
        '#issue-outputs'
      ],
      coachingTips: [
        AS_BUILT_PROCUREMENT_FACE,
        'Procurement decisions affect vendor selection and project costs',
        'Your work connects design intent to factory reality',
        'Use vendor catalog to understand declared vs observed capabilities'
      ]
    },
    {
      id: 'proc_2_vendor_catalog',
      title: tr('Vendor Catalog Management'),
      description: tr(
        'Learn to browse, search, and understand vendor catalogs, accreditation ' +
        'status, and capability declarations for informed vendor selection.'
      ),
      durationMinutes: 15,
      learningObjectives: [
        'browse_vendor_catalog',
        'understand_accreditation',
        'interpret_capability_data'
      ],
      controls: [
        '#vendor-catalog-panel',
        '#accreditation-status',
        '#capability-matching'
      ],
      coachingTips: [
        'Accreditation status: provisional, accredited, suspended, or expired',
        'Declared capabilities come from vendors (what they say they can do)',
        'Observed capabilities come from actual performance (what they have proven)',
        'Cross-vendor pricing helps with competitive analysis'
      ],
      assessmentQuestions: [
        {
          question: tr('What is the difference between declared and observed vendor data?'),
          options: [
            { text: tr('No difference - they are the same'), score: 0 },
            { text: tr('Declared = what vendors say they can do, Observed = what they have proven'), score: 100 },
            { text: tr('Declared = pricing, Observed = capabilities'), score: 0 },
            { text: tr('Declared = new vendors, Observed = established vendors'), score: 40 }
          ],
          explanation: tr('Declared data comes from vendor self-declaration (what they say), while observed data comes from actual project performance (what they have proven). Both are important for vendor selection.')
        },
        {
          question: tr('How do you check a vendor\'s accreditation status?'),
          options: [
            { text: tr('It\'s shown in the vendor catalog panel'), score: 100 },
            { text: tr('You need to contact the vendor directly'), score: 0 },
            { text: tr('All vendors start as accredited'), score: 0 },
            { text: tr('Accreditation is only for factories, not suppliers'), score: 40 }
          ],
          explanation: tr('Vendor catalog panel shows accreditation status badges: provisional (in review), accredited (approved), suspended (temporarily disabled), or expired (needs renewal).')
        }
      ]
    },
    {
      id: 'proc_3_rfq_creation',
      title: tr('RFQ Creation and Management'),
      description: tr(
        'Master creating Request for Quotations from bid requirements, targeting ' +
        'vendors by capability, and managing the RFQ response process.'
      ),
      durationMinutes: 15,
      learningObjectives: [
        'create_rfq_from_requirements',
        'target_vendors_by_capability',
        'manage_rfq_responses'
      ],
      controls: [
        '#rfq-wizard',
        '#vendor-selector',
        '#rfq-tracking'
      ],
      coachingTips: [
        'Use capability matching to find relevant vendors automatically',
        'Set clear deadlines and response requirements',
        'Track RFQ responses and follow up with non-responders'
      ],
      assessmentQuestions: [
        {
          question: tr('What are the key components of an effective RFQ?'),
          options: [
            { text: tr('Just the part list and quantity'), score: 0 },
            { text: tr('Requirements, specifications, timeline, and delivery terms'), score: 100 },
            { text: tr('Budget, timeline, and contact info'), score: 0 },
            { text: tr('Design drawings and bill of materials'), score: 40 }
          ],
          explanation: tr('Effective RFQs include clear requirements (what we need), specifications (standards), timeline (when we need it), and delivery terms (where and how).')
        }
      ]
    },
    {
      id: 'proc_4_po_workflow',
      title: tr('Purchase Order Workflow'),
      description: tr(
        'Learn the complete PO workflow from drafting through confirmation, ' +
        'including soft gates, overrides, and order tracking.'
      ),
      durationMinutes: 10,
      learningObjectives: [
        'draft_purchase_orders',
        'submit_for_approval',
        'track_order_status',
        'handle_soft_gates'
      ],
      controls: [
        '#procurement-panel',
        '#po-draft-form',
        '#approval-workflow'
      ],
      coachingTips: [
        'Draft POs against vendor catalog prices for accuracy',
        'Soft gates warn about stale drawings or boq-only items',
        'Provide override notes for any soft gate warnings'
      ],
      assessmentQuestions: [
        {
          question: tr('What triggers a soft gate during PO confirmation?'),
          options: [
            { text: tr('A red release gate'), score: 0 },
            { text: tr('Items on stale drawings or boq-only status'), score: 100 },
            { text: tr('When the PO total exceeds budget limits'), score: 0 },
            { text: tr('When the vendor is not accredited'), score: 40 }
          ],
          explanation: tr('Soft gates warn (never block) when ordering items with stale design revisions or items that are still boq-only (no design context). This prevents premature ordering when design is still changing.')
        },
        {
          question: tr('Who can confirm a purchase order?'),
          options: [
            { text: tr('Any operator can confirm'), score: 0 },
            { text: tr('Only the approver role can confirm'), score: 100 },
            { text: tr('The creator can confirm their own POs'), score: 0 },
            { text: tr('Admin confirmation is always required'), score: 40 }
          ],
          explanation: tr('PO confirmation requires approver-level permissions to ensure financial governance and prevent unauthorized spending.')
        }
      ]
    },
    {
      id: 'proc_5_strategic_vendor',
      title: tr('Strategic Vendor Management'),
      description: tr(
        'Understand vendor tiering, relationship scoring, capacity planning, ' +
        'and strategic partnership development for long-term value.'
      ),
      durationMinutes: 10,
      learningObjectives: [
        'understand_vendor_tiering',
        'track_vendor_performance',
        'plan_vendor_capacity',
        'develop_partnerships'
      ],
      controls: [
        '#vendor-relationship-dashboard',
        '#capacity-planning-tools',
        '#performance-analytics'
      ],
      coachingTips: [
        'Vendor tiers: strategic partners, preferred suppliers, approved vendors',
        'Track performance to identify improvement opportunities',
        'Plan capacity based on vendor capabilities and project demand'
      ],
      assessmentQuestions: [
        {
          question: tr('What are the three vendor tier levels?'),
          options: [
            { text: tr('Small, medium, and large vendors'), score: 0 },
            { text: tr('Strategic, preferred, and approved'), score: 100 },
            { text: tr('New, returning, and exclusive'), score: 0 },
            { text: tr('Local, regional, and international'), score: 40 }
          ],
          explanation: tr('Vendor tiers reflect strategic relationship depth: strategic partners (highest priority), preferred suppliers (good performance), and approved vendors (qualified but not preferred).')
        }
      ]
    },
    {
      id: 'proc_6_guided_run',
      title: tr('Guided First Run'),
      description: tr(
        'Complete a practical walkthrough with sample RFQ and PO creation, ' +
        'practicing vendor selection, quote comparison, and approval workflow.'
      ),
      durationMinutes: 20,
      learningObjectives: [
        'create_sample_rfq',
        'compare_vendor_quotes',
        'draft_and_approve_po',
        'track_order_delivery'
      ],
      controls: [
        '#vendor-catalog-panel',
        '#procurement-panel',
        '#rfq-management',
        '#purchase-orders'
      ],
      coachingTips: [
        'Follow the spine: Understand (analyze requirements) → Decide (select vendors) → Issue (create PO)',
        'Use the vendor catalog to find best prices and capabilities',
        'Track orders to ensure on-time delivery'
      ]
    }
  ],
  
  assessmentQuestions: [
    {
      question: tr('How confident are you in your ability to manage the vendor catalog?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Vendor catalog management is a core Procurement responsibility. This assesses your fundamental capability with vendor data.')
    },
    {
      question: tr('How confident are you in your ability to create and manage RFQs?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('RFQ creation and management is essential for competitive vendor selection. This assesses your capability with the procurement sourcing process.')
    },
    {
      question: tr('How confident are you in your ability to manage the PO workflow?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('PO workflow management is critical for financial governance. This assesses your capability with the purchase order lifecycle and approval gates.')
    },
    {
      question: tr('How confident are you in your ability to develop vendor relationships?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Strategic vendor relationships drive long-term value and competitive advantage. This assesses your capability with vendor partnership development.')
    },
    {
      question: tr('How confident are you in your ability to use strategic vendor tools?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Strategic vendor tools provide competitive advantage through capacity planning, performance tracking, and relationship analytics. This assesses your capability with strategic procurement.')
    }
  ],
  
  featureUnlockCriteria: {
    'vendor_catalog_panel': {
      requiredProficiency: 'beginner',
      requiredSteps: ['proc_2_vendor_catalog'],
      description: 'Vendor catalog panel access'
    },
    'rfq_management': {
      requiredProficiency: 'beginner',
      requiredSteps: ['proc_3_rfq_creation'],
      description: 'RFQ creation and management'
    },
    'procurement_panel': {
      requiredProficiency: 'beginner',
      requiredSteps: ['proc_4_po_workflow'],
      description: 'Purchase order workflow access'
    },
    'strategic_vendor_tools': {
      requiredProficiency: 'intermediate',
      requiredSteps: ['proc_5_strategic_vendor'],
      assessmentScore: 70,
      description: 'Strategic vendor management tools'
    },
    'capacity_planning': {
      requiredProficiency: 'advanced',
      requiredSteps: ['proc_5_strategic_vendor'],
      assessmentScore: 90,
      description: 'Capacity planning and forecasting'
    },
    'relationship_management': {
      requiredProficiency: 'advanced',
      assessmentScore: 90,
      description: 'Strategic relationship development'
    }
  },
  
  helpTopics: [
    {
      id: 'proc_asbuilt_boq',
      title: 'Final as-built and BOQ',
      keywords: ['as-built', 'asbuilt', 'boq', 'procurement tip', 'final drawing'],
      answer: tr(AS_BUILT_PROCUREMENT_FACE),
    },
    {
      id: 'proc_vendor_catalog',
      title: 'Vendor Catalog Access',
      keywords: ['vendor catalog', 'vendor list', 'accreditation', 'capability'],
      answer: tr(
        'Access the Vendor Catalog from Bring in → Vendors. Browse all vendors ' +
        'with their accreditation status, declared capabilities, and product catalogs. ' +
        'Expand any vendor to see their products, capabilities, and performance history.'
      )
    },
    {
      id: 'proc_rfq_creation',
      title: 'Creating RFQs',
      keywords: ['rfq', 'request for quotation', 'create rfq', 'rfq wizard'],
      answer: tr(
        'Create RFQs from bid requirements: Navigate to Issue → Purchase Orders, ' +
        'click "Create RFQ", select the scope items, define requirements, set deadline, ' +
        'and target vendors. The system suggests vendors based on capability matching.'
      )
    },
    {
      id: 'proc_po_workflow',
      title: 'Purchase Order Workflow',
      keywords: ['purchase order', 'po workflow', 'draft po', 'approve po'],
      answer: tr(
        'Draft POs from the Issue → Purchase Orders panel: Add items (from part catalog ' +
        'or boq lines), select vendor, and review terms. Submit for approver confirmation. ' +
        'Soft gates warn about stale drawings or boq-only items. Approver confirmation ' +
        'creates the official purchase order.'
      )
    },
    {
      id: 'proc_vendor_selection',
      title: 'Vendor Selection Strategy',
      keywords: ['vendor selection', 'choosing vendors', 'vendor comparison'],
      answer: tr(
        'Combine vendor catalog data with capability matching and observed performance. ' +
        'Consider: accreditation status, demonstrated capabilities, pricing, lead times, ' +
        'and capacity. Use the "Find factories" finder to match capabilities to specific parts.'
      )
    }
  ],
  
  scenarios: [
    {
      id: 'scenario_proc_1',
      title: 'Vendor Not in Catalog',
      description: 'What if I need a vendor that\'s not in the catalog?',
      solution: tr(
        'Contact the platform team to add the vendor to the catalog, or use the ' +
        '"Find factories" finder to discover fabricators. New vendors require ' +
        'profile setup, accreditation documents, and capability declaration before ' +
        'they can participate in RFQs.'
      )
    },
    {
      id: 'scenario_proc_2',
      title: 'RFQ No Responses',
      description: 'What if vendors don\'t respond to my RFQ?',
      solution: tr(
        'Check RFQ requirements are clear and realistic. Review targeted vendors ' +
        'for capability fit. Follow up with non-responders. Consider expanding the ' +
        'vendor pool or adjusting requirements. The RFQ tracking panel shows response ' +
        'status for follow-up.'
      )
    },
    {
      id: 'scenario_proc_3',
      title: 'PO Soft Gate',
      description: 'What does a soft gate warning mean?',
      solution: tr(
        'Soft gates warn but never block. They appear when ordering items on ' +
        'stale drawings or boq-only status. Provide an override note explaining why ' +
        'you\'re ordering ahead of design freeze (e.g., long-lead items, bulk commodities). ' +
        'This documents your decision for audit purposes.'
      )
    },
    {
      id: 'scenario_proc_4',
      title: 'Vendor Performance',
      description: 'How do I track vendor performance?',
      solution: tr(
        'Vendor catalog shows observed performance (on-time rate, proven capability). ' +
        'For deeper analytics, use the vendor dashboard (if available) to see performance ' +
        'trends, comparisons, and improvement recommendations. Share feedback with ' +
        'vendors to help them improve.'
      )
    },
    {
      id: 'scenario_proc_5',
      title: 'Price Discrepancies',
      description: 'What if catalog prices don\'t match actual quotes?',
      solution: tr(
        'Catalog prices are declared starting points. Actual quotes may differ due to ' +
        'quantity discounts, shipping costs, or market conditions. Review quote variations ' +
        'and select based on total value, not just unit price. Document price ' +
        'discrepancies in your PO notes for transparency.'
      )
    }
  ]
};

export default procurementCoaching;