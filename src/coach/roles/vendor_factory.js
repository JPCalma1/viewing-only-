/**
 * Vendor/Factory role-specific coaching module.
 *
 * Provides self-service onboarding for external vendors and factories,
 * focusing on profile setup, catalog management, and opportunity management.
 *
 * Spotlight `controls` must be mounted drawer surfaces only: Vendor Catalog
 * (`#vendor_catalog_panel` / `#toggle_vendor_catalog`) and Register vendor
 * (`#vendor_self_register_panel` / `#toggle_vendor_self_register`). The vendor
 * dashboard is leftover and unmounted — do not target it.
 */

import { tr } from "../../i18n.js";

export const vendorFactoryCoaching = {
  roleId: 'vendor',
  roleName: 'Vendor Partner',
  proficiencyLevel: 'beginner',
  
  learningObjectives: [
    'manage_vendor_profile',
    'manage_product_catalog',
    'respond_to_opportunities',
    'track_vendor_performance'
  ],
  
  steps: [
    {
      id: 'vf_1_portal_overview',
      title: tr('Vendor Portal Overview'),
      description: tr(
        'Welcome to the Vendor Partner Portal! This self-service platform lets you ' +
        'manage your profile, product catalog, respond to opportunities, and track ' +
        'your performance with MDCC.'
      ),
      durationMinutes: 5,
      learningObjectives: [
        'understand_portal_value',
        'navigate_vendor_catalog',
        'recognize_self_service_capabilities'
      ],
      // Live doors only — vendor dashboard is not mounted (see vendor_dashboard_panel.js).
      controls: [
        '#vendor_catalog_panel',
        '#toggle_vendor_catalog',
        '#vendor_self_register_panel',
        '#toggle_vendor_self_register'
      ],
      coachingTips: [
        'Your profile and catalog are your gateway to MDCC opportunities',
        'Maintain accurate data to improve your matching and ranking',
        'Performance tracking helps you improve and win more business'
      ]
    },
    {
      id: 'vf_2_profile_setup',
      title: tr('Profile & Capability Declaration'),
      description: tr(
        'Complete your vendor profile with company information, contact details, ' +
        'manufacturing capabilities, capacity specifications, and service regions.'
      ),
      durationMinutes: 20,
      learningObjectives: [
        'complete_company_info',
        'declare_capabilities',
        'specify_capacity',
        'upload_accreditation'
      ],
      controls: [
        '#vendor_self_register_panel',
        '#toggle_vendor_self_register'
      ],
      coachingTips: [
        'Capability declaration should be specific: processes, materials, envelope constraints',
        'Capacity includes throughput (units/week or kg/week) and lead time bands',
        'Accreditation documents: ISO 9001, safety certifications, trade licenses, insurance',
        'All profile changes require MDCC admin review before activation'
      ],
      assessmentQuestions: [
        {
          question: tr('What are the required components of a complete vendor profile?'),
          options: [
            { text: tr('Just company name and contact info'), score: 0 },
            { text: tr('Company info, contact details, and basic capabilities'), score: 40 },
            { text: tr('Company info, capabilities, capacity, and accreditation documents'), score: 100 },
            { text: tr('Company info, product catalog, and price list'), score: 40 }
          ],
          explanation: tr('A complete vendor profile requires: company information and contacts, manufacturing capabilities (processes, materials), capacity specifications (throughput, lead times), and accreditation documents (certifications, licenses, insurance).')
        },
        {
          question: tr('How should you declare your manufacturing capabilities?'),
          options: [
            { text: tr('Just list the processes you can perform'), score: 0 },
            { text: tr('Include processes, materials, and maximum envelope sizes'), score: 100 },
            { text: tr('List your available certifications and qualifications'), score: 40 },
            { text: tr('Describe your experience in the industry'), score: 0 }
          ],
          explanation: tr('Capability declarations should be specific: manufacturing processes (e.g., "CNC machining", "metal fabrication"), materials you work with (e.g., "steel", "aluminum"), and envelope constraints (maximum length/width/height) that define the size limits of work you can accept.')
        }
      ]
    },
    {
      id: 'vf_3_catalog_management',
      title: tr('Product Catalog Management'),
      description: tr(
        'Manage your product catalog with bulk uploads, product images, pricing, ' +
        'and specifications. Keep your catalog current to improve your matching.'
      ),
      durationMinutes: 15,
      learningObjectives: [
        'upload_product_data',
        'manage_product_images',
        'set_pricing_terms',
        'organize_by_category'
      ],
      controls: [
        '#vendor_catalog_panel',
        '#toggle_vendor_catalog'
      ],
      coachingTips: [
        'Use CSV/Excel templates for bulk product uploads',
        'Include product images for better visibility in proposals',
        'Set accurate lead times and unit prices for realistic quoting',
        'Organize products by categories for easier browsing'
      ],
      assessmentQuestions: [
        {
          question: tr('What information should every product in your catalog include?'),
          options: [
            { text: tr('Just the SKU and price'), score: 0 },
            { text: tr('SKU, description, price, and UOM'), score: 70 },
            { text: tr('SKU, description, specs, price, UOM, lead time, and images'), score: 100 },
            { text: tr('SKU, description, and packaging information'), score: 40 }
          ],
          explanation: tr('Complete product entries should include: SKU (unique identifier), description (what it is), specifications (detailed specs), price (unit cost), UOM (unit of measure), lead time (delivery time), and product images for visual reference.')
        },
        {
          question: tr('How do you update product pricing?'),
          options: [
            { text: tr('Contact MDCC directly with new prices'), score: 0 },
            { text: tr('Upload a new price list CSV which replaces the old one'), score: 100 },
            { text: tr('Edit individual products in the catalog editor'), score: 70 },
            { text: tr('Prices can only be changed during contract renewal'), score: 40 }
          ],
          explanation: tr('Update pricing by uploading a new CSV/Excel price list which replaces the previous version, or use the catalog editor to modify individual products. Both methods track version history for audit purposes.')
        }
      ]
    },
    {
      id: 'vf_4_opportunity_management',
      title: tr('Opportunity Management'),
      description: tr(
        'View and respond to RFQs, track your submissions, and manage ' +
        'order status from opportunity to delivery.'
      ),
      durationMinutes: 15,
      learningObjectives: [
        'view_opportunities',
        'submit_quotes',
        'track_submission_status',
        'manage_order_fulfillment'
      ],
      // No opportunity-center surface — Vendors is the live listing / price door.
      controls: [
        '#vendor_catalog_panel',
        '#toggle_vendor_catalog'
      ],
      coachingTips: [
        'Review RFQ requirements carefully before quoting',
        'Provide competitive but realistic pricing and lead times',
        'Track your quote status: submitted, under review, awarded, or not awarded',
        'Once awarded, use order tracking to monitor delivery and milestones'
      ],
      assessmentQuestions: [
        {
          question: tr('What information should you include in a competitive quote?'),
          options: [
            { text: tr('Just the total price and delivery date'), score: 0 },
            { text: tr('Price, lead time, and capacity commitment'), score: 70 },
            { text: tr('Price breakdown, lead time, capacity, and value proposition'), score: 100 },
            { text: tr('Price, terms, and contact information only'), score: 40 }
          ],
          explanation: tr('Competitive quotes should include: detailed pricing breakdown, realistic lead time, capacity commitment (what you can deliver when), and value proposition (why you\'re the best choice).')
        },
        {
          question: tr('How do you track your order fulfillment?'),
          options: [
            { text: tr('Contact MDCC for status updates'), score: 0 },
            { text: tr('Use the order tracking dashboard to see milestones'), score: 100 },
            { text: tr('Wait for MDCC to notify you when complete'), score: 40 },
            { text: tr('Orders don\'t require tracking once awarded'), score: 0 }
          ],
          explanation: tr('Use the order tracking dashboard to see production milestones, delivery status, and any issues that require your attention. Proactive monitoring improves relationships and performance scores.')
        }
      ]
    },
    {
      id: 'vf_5_performance_tracking',
      title: tr('Performance Analytics & Improvement'),
      description: tr(
        'Understand your performance metrics, benchmark against peers, and ' +
        'identify opportunities to improve your standing.'
      ),
      durationMinutes: 10,
      learningObjectives: [
        'understand_performance_metrics',
        'benchmark_against_peers',
        'identify_improvement_areas',
        'track_tier_progression'
      ],
      // No performance dashboard — accreditation / listing status lives on Vendors.
      controls: [
        '#vendor_catalog_panel',
        '#toggle_vendor_catalog'
      ],
      coachingTips: [
        'Performance metrics include on-time delivery, quality ratings, and communication',
        'Benchmarking helps you understand where you stand in the market',
        'Improvement recommendations provide concrete steps to advance your tier',
        'Higher tiers lead to more opportunities and strategic partnerships'
      ],
      assessmentQuestions: [
        {
          question: tr('What performance metrics are tracked for your vendor account?'),
          options: [
            { text: tr('Only on-time delivery rate'), score: 0 },
            { text: tr('On-time delivery, quality ratings, and communication scores'), score: 100 },
            { text: tr('Number of RFQs won and lost'), score: 40 },
            { text: tr('Revenue generated and profit margins'), score: 0 }
          ],
          explanation: tr('Vendor performance is tracked across multiple dimensions: on-time delivery rate, quality ratings (from post-delivery reviews), communication effectiveness, and overall tier status. Composite metrics drive your visibility in RFQs.')
        },
        {
          question: tr('How do you improve your vendor tier?'),
          options: [
            { text: tr('Tiers are fixed and cannot be changed'), score: 0 },
            { text: tr('Improve performance metrics over time and get promoted'), score: 100 },
            { text: tr('Request a tier upgrade from MDCC administrators'), score: 40 },
            { text: tr('Tiers are based only on years of relationship'), score: 0 }
          ],
          explanation: tr('Vendor tiers (strategic partner → preferred → approved) are based on sustained performance across dimensions. Consistent high performance, quality improvements, and relationship depth lead to tier progression.')
        }
      ]
    },
    {
      id: 'vf_6_guided_run',
      title: tr('Guided First Run'),
      description: tr(
        'Complete a practical walkthrough by uploading a sample product, ' +
        'responding to a sample RFQ, and exploring your vendor dashboard.'
      ),
      durationMinutes: 20,
      learningObjectives: [
        'upload_sample_product',
        'respond_to_sample_rfq',
        'explore_dashboard_features',
        'understand_notification_system'
      ],
      controls: [
        '#vendor_catalog_panel',
        '#toggle_vendor_catalog',
        '#vendor_self_register_panel',
        '#toggle_vendor_self_register'
      ],
      coachingTips: [
        'Start small: upload a few products to test your catalog',
        'Respond promptly to RFQs to stay competitive',
        'Check your dashboard daily for new opportunities',
        'Enable notifications for timely updates'
      ]
    }
  ],
  
  assessmentQuestions: [
    {
      question: tr('How confident are you in your ability to manage your vendor profile?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Vendor profile management is your foundation. This assesses your capability with maintaining accurate business information.')
    },
    {
      question: tr('How confident are you in your ability to manage your product catalog?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Product catalog management drives your ability to win business. This assesses your capability with maintaining an accurate, competitive catalog.')
    },
    {
      question: tr('How confident are you in your ability to respond to opportunities?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Opportunity response is your primary revenue generation activity. This assesses your capability with RFQ review and quote submission.')
    },
    {
      question: tr('How confident are you in your ability to track your performance?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Performance tracking helps you improve and advance. This assesses your capability with using analytics and improvement feedback.')
    },
    {
      question: tr('How confident are you in your ability to use vendor tools and dashboard?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Vendor tools and dashboard provide competitive advantage. This assesses your overall capability with the vendor platform.')
    }
  ],
  
  featureUnlockCriteria: {
    'vendor_dashboard': {
      requiredProficiency: 'beginner',
      requiredSteps: ['vf_1_portal_overview'],
      description: 'Vendor dashboard access'
    },
    'profile_management': {
      requiredProficiency: 'beginner',
      requiredSteps: ['vf_2_profile_setup'],
      description: 'Profile editing and management'
    },
    'catalog_self_service': {
      requiredProficiency: 'beginner',
      requiredSteps: ['vf_3_catalog_management'],
      description: 'Self-service catalog management'
    },
    'opportunity_management': {
      requiredProficiency: 'beginner',
      requiredSteps: ['vf_4_opportunity_management'],
      description: 'Opportunity viewing and response'
    },
    'performance_tracking': {
      requiredProficiency: 'beginner',
      requiredSteps: ['vf_5_performance_tracking'],
      description: 'Performance dashboard access'
    },
    'strategic_bidding': {
      requiredProficiency: 'intermediate',
      requiredSteps: ['vf_4_opportunity_management'],
      assessmentScore: 70,
      description: 'Advanced bidding and strategy tools'
    },
    'capacity_optimization': {
      requiredProficiency: 'advanced',
      assessmentScore: 90,
      description: 'Capacity planning and optimization tools'
    },
    'partnership_tools': {
      requiredProficiency: 'advanced',
      assessmentScore: 90,
      description: 'Strategic partnership development tools'
    }
  },
  
  helpTopics: [
    {
      id: 'vf_profile_setup',
      title: 'Profile Setup',
      keywords: ['profile', 'setup', 'company info', 'capability', 'capacity'],
      answer: tr(
        'Access your profile from the vendor dashboard. Complete company information, ' +
        'declare manufacturing capabilities (processes, materials, envelope constraints), ' +
        'specify capacity (throughput, lead times, regions), and upload accreditation ' +
        'documents (ISO 9001, safety certifications, trade licenses, insurance). Submit for ' +
        'MDCC admin review. Your profile must be approved before you can participate in ' +
        'opportunities.'
      )
    },
    {
      id: 'vf_catalog_upload',
      title: 'Product Catalog Upload',
      keywords: ['catalog', 'upload', 'products', 'bulk import'],
      answer: tr(
        'From the vendor dashboard, navigate to Catalog Management. Use bulk CSV/Excel ' +
        'import for multiple products, or use the product editor for individual items. Include ' +
        'SKU, description, specifications, price, UOM, lead time, and product images for best ' +
        'visibility. Ensure data accuracy to improve matching performance.'
      )
    },
    {
      id: 'vf_opportunity_response',
      title: 'Responding to Opportunities',
      keywords: ['opportunity', 'rfq', 'respond', 'quote'],
      answer: tr(
        'View available opportunities from the Opportunity Center dashboard. Each RFQ ' +
        'shows requirements, specifications, and deadline. Submit a structured quote with ' +
        'pricing, lead time, capacity commitment, and value proposition. Track your quote ' +
        'status: submitted (awaiting review), under review, awarded, or not awarded. Respond ' +
        'promptly to improve your win rate.'
      )
    },
    {
      id: 'vf_order_tracking',
      title: 'Order Tracking',
      keywords: ['order', 'tracking', 'delivery', 'milestones'],
      answer: tr(
        'Once awarded, access your orders from the Order Tracking dashboard. View ' +
        'production milestones, delivery status, and any issues requiring attention. ' +
        'Update milestone completion and communicate proactively. Good order management ' +
        'improves your performance metrics and vendor tier.'
      )
    },
    {
      id: 'vf_performance_dashboard',
      title: 'Performance Dashboard',
      keywords: ['performance', 'metrics', 'analytics', 'tier'],
      answer: tr(
        'The performance dashboard shows your metrics: on-time delivery rate, quality ratings, ' +
        'communication scores, and tier status. Compare your metrics to peer vendors and ' +
        'benchmark against industry standards. Review improvement recommendations to ' +
        'advance your tier and win more strategic opportunities.'
      )
    }
  ],
  
  scenarios: [
    {
      id: 'scenario_vf_1',
      title: 'Profile Rejection',
      description: 'What if my profile is rejected?',
      solution: tr(
        'Review the admin feedback provided with the rejection. Common reasons include: ' +
        'incomplete capability declaration, missing accreditation documents, insufficient ' +
        'capacity information, or unclear business structure. Address the issues and ' +
        'resubmit for review. Contact support if you need clarification.'
      )
    },
    {
      id: 'scenario_vf_2',
      title: 'No Opportunities',
      description: 'What if I\'m not seeing any opportunities?',
      solution: tr(
        'Ensure your profile is approved and your catalog is current. Check that your ' +
        'capability declarations match RFQ requirements. Update your profile and catalog ' +
        'if needed. Opportunities appear when your capabilities match project requirements. ' +
        'Contact MDCC if you believe you should be seeing opportunities but are not.'
      )
    },
    {
      id: 'scenario_vf_3',
      title: 'Quote Not Awarded',
      description: 'How can I improve my win rate?',
      solution: tr(
        'Review the award feedback if provided. Common reasons: pricing too high, lead time ' +
        'too long, capacity insufficient, or missing capabilities. Use performance ' +
        'analytics to identify improvement areas. Adjust your quoting strategy, update ' +
        'capabilities, or improve pricing based on insights. Focus on building strong ' +
        'relationships and delivering consistently excellent work.'
      )
    },
    {
      id: 'scenario_vf_4',
      title: 'Tier Stagnation',
      description: 'How do I advance my vendor tier?',
      solution: tr(
        'Vendor tiers advance through sustained high performance across multiple dimensions: ' +
        'maintain >90% on-time delivery, achieve high quality ratings, respond promptly ' +
        'to communications, deliver consistently on schedule. Tier advancement happens ' +
        'automatically based on sustained metrics, but you can accelerate it by exceeding ' +
        'expectations in key areas.'
      )
    },
    {
      id: 'scenario_vf_5',
      title: 'Competitive Pricing',
      description: 'How do I price competitively without losing margin?',
      solution: tr(
        'Use market intelligence to understand competitive rates for your products. ' +
        'Consider volume discounts for larger orders. Factor in your operational efficiency ' +
        'and capacity utilization. Balance competitiveness with profitability - avoid underpricing ' +
        'that harms long-term business. Use vendor catalog pricing strategically: ' +
        'declared prices set expectations, but actual quotes can vary based on quantity ' +
        'and relationship.'
      )
    }
  ]
};

export default vendorFactoryCoaching;