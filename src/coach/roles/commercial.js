/**
 * Commercial role-specific coaching module.
 *
 * Provides role-specific training for Commercial team members
 * focusing on BOQ review, market intelligence, cost analysis, and risk assessment.
 */

import { tr } from "../../i18n.js";

export const commercialCoaching = {
  roleId: 'commercial',
  roleName: 'Commercial',
  proficiencyLevel: 'beginner',
  
  learningObjectives: [
    'review_boq_pricing',
    'use_market_intelligence',
    'assess_commercial_risks',
    'optimize_costs'
  ],
  
  steps: [
    {
      id: 'com_1_commercial_overview',
      title: tr('Commercial Role in the Orchestration System'),
      description: tr(
        'Understand how Commercial fits into the orchestration system, managing ' +
        'pricing, cost analysis, and commercial risk assessment while collaborating ' +
        'with Design, Procurement, and Production teams.'
      ),
      durationMinutes: 5,
      learningObjectives: [
        'understand_commercial_role',
        'recognize_cost_impact',
        'understand_workflow_integration'
      ],
      controls: [
        '#commercial-analytics',
        '#cost-analysis-tools',
        '#risk-assessment'
      ],
      coachingTips: [
        'Commercial decisions affect project profitability and vendor selection',
        'Your pricing analysis feeds into vendor selection strategies',
        'Risk assessment protects against commercial surprises'
      ]
    },
    {
      id: 'com_2_boq_pricing',
      title: tr('BOQ and Pricing Review'),
      description: tr(
        'Master reviewing BOQ structure, validating pricing data, ' +
        'understanding the cost spine, and identifying commercial risks.'
      ),
      durationMinutes: 15,
      learningObjectives: [
        'validate_boq_structure',
        'review_pricing_data',
        'identify_cost_risks',
        'understand_pricing_hierarchy'
      ],
      controls: [
        '#boq-panel',
        '#cost-analysis',
        '#risk-dashboard',
        '#pricing-validators'
      ],
      coachingTips: [
        'BOQ structure should be: item code, description, UOM, quantity, amount',
        'Pricing follows: catalog price < historical median < market rate < custom quote',
        'Identify risks early: missing UOMs, zero quantities, inconsistent units'
      ],
      assessmentQuestions: [
        {
          question: tr('What information must every BOQ line contain?'),
          options: [
            { text: tr('Just the item name and price'), score: 0 },
            { text: tr('Item code, description, UOM, quantity, and amount'), score: 100 },
            { text: tr('Item code, description, and price'), score: 40 },
            { text: tr('Item name and price'), score: 0 }
          ],
          explanation: tr('Complete BOQ lines must include: item code (unique identifier), description, unit of measure, quantity, and amount. This ensures commercial traceability and pricing accuracy.')
        },
        {
          question: tr('How do you identify pricing risks?'),
          options: [
            { text: tr('Compare to last project only'), score: 0 },
            { text: tr('Compare to market rates and historical medians'), score: 100 },
            { text: tr('Check if total amount seems reasonable'), score: 40 },
            { text: tr('Vendor catalog prices are always accurate'), score: 0 }
          ],
          explanation: tr('Pricing risks: 1) Price significantly above market rates, 2) Total below minimum project threshold, 3) Vendor catalog prices may not be current, 4) Inconsistent UOMs or quantities between line items.')
        }
      ]
    },
    {
      id: 'com_3_market_intelligence',
      title: tr('Market Intelligence & Analytics'),
      description: tr(
        'Use market analytics to understand pricing trends, competitor strategies, ' +
        'market rates, and capacity planning for informed decision-making.'
      ),
      durationMinutes: 15,
      learningObjectives: [
        'understand_market_dynamics',
        'analyze_price_trends',
        'assess_capacity_planning',
        'identify_strategic_opportunities'
      ],
      controls: [
        '#market-intelligence',
        '#price-trends',
        '#capacity-planning',
        '#competitor-analysis'
      ],
      coachingTips: [
        'Market intelligence helps identify strategic sourcing opportunities',
        'Price trends inform timing and negotiation strategies',
        'Capacity planning helps balance demand across vendors'
      ],
      assessmentQuestions: [
        {
          question: tr('What factors should you analyze in market intelligence?'),
          options: [
            { text: tr('Just price trends'), score: 0 },
            { text: tr('Price trends, capacity availability, and competitive dynamics'), score: 100 },
            { text: tr('Vendor relationships and contract terms'), score: 40 },
            { text: tr('Only historical cost data'), score: 0 }
          ],
          explanation: tr('Market intelligence should analyze: pricing trends (up/down), capacity availability across vendors, competitive landscape, and contract terms. Multi-factor analysis is more robust than single-factor.')
        },
        {
          question: tr('How does capacity planning affect commercial decisions?'),
          options: [
            { text: tr('It\'s a production concern only'), score: 0 },
            { text: tr('It determines vendor capability and risk'), score: 100 },
            { text: tr('It affects delivery timelines but not vendor selection'), score: 40 },
            { text: tr('It\'s not relevant for commercial'), score: 0 }
          ],
          explanation: tr('Capacity planning is critical for commercial risk: vendors with no capacity risk delayed projects and force alternative vendor selection or expensive expedited solutions.')
        }
      ]
    },
    {
      id: 'com_4_risk_assessment',
      title: tr('Commercial Risk Assessment'),
      description: tr(
        'Identify, assess, and mitigate commercial risks in bid packages using ' +
        'risk analysis tools and scenario planning.'
      ),
      durationMinutes: 10,
      learningObjectives: [
        'identify_cost_risks',
        'assess_vendor_risks',
        'plan_contingency_scenarios',
        'develop_mitigation_strategies'
      ],
      controls: [
        '#risk-dashboard',
        '#scenario-planning',
        'mitigation-workflows'
      ],
      coachingTips: [
        'Common risks: single-source vendors, currency volatility, scope creep',
        'Document risk mitigation: multiple vendors, fixed-price contracts',
        'Always have a contingency plan for commercial risks'
      ],
      assessmentQuestions: [
        {
          question: tr('What is the primary commercial risk mitigation strategy?'),
          options: [
            { text: tr('Accept the lowest price'), score: 0 },
            { text: tr('Spread risk across multiple vendors'), score: 100 },
            { text: tr('Add contingency budget and proceed'), score: 40 },
            { text: tr('Scope change to lower requirements'), score: 40 }
          ],
          explanation: tr('The primary mitigation is risk spreading: diversifying vendors, avoiding single-source dependency, and using contingency budgets. Single-source acceptance concentrates all risk and creates the highest commercial exposure.')
        },
        {
          question: tr('How do you assess vendor concentration risk?'),
          options: [
            { text: tr('By total spend only'), score: 0 },
            { text: tr('By percentage of total spend and critical items'), score: 100 },
            { text: tr('By number of different vendors used'), score: 40 },
            { text: tr('Vendor concentration is not a risk factor'), score: 0 }
          ],
          explanation: tr('Vendor concentration risk is best assessed by both total spend (single-source vulnerability) and critical items (strategic component exclusivity). High spend + critical concentration = highest commercial risk.')
        }
      ]
    },
    {
      id: 'com_5_cross_bid_learning',
      title: tr('Cross-Bid Learning & Optimization'),
      description: tr(
        'Leverage historical bid data to identify pricing patterns, ' +
        'standardization opportunities, and strategic sourcing recommendations.'
      ),
      durationMinutes: 10,
      learningObjectives: [
        'identify_pricing_patterns',
        'find_standardization_opportunities',
        'develop_strategic_sourcing',
        'optimize_volume_pricing'
      ],
      controls: [
        '#cross-bid-analytics',
        '#pattern-recognition',
        '#standardization-recommendations'
      ],
      coachingTips: [
        'Cross-bid learning reveals market trends and efficiency patterns',
        'Standardization reduces M_t (distinct part types) and improves cost efficiency',
        'Strategic sourcing leverages historical purchasing power'
      ],
      assessmentQuestions: [
        {
          question: tr('How does cross-bid learning improve commercial outcomes?'),
          options: [
            { text: tr('It doesn\'t - bids are independent'), score: 0 },
            { text: tr('It enables competitive pricing via market awareness'), score: 100 },
            { text: tr('It provides better cost baselines'), score: 40 },
            { text: tr('It\'s primarily for historical analysis only'), score: 0 }
          ],
          explanation: tr('Cross-bid learning provides market intelligence for competitive pricing: knowing market rates helps negotiate better deals, while cost baselines improve by recognizing patterns across projects.')
        },
        {
          question: tr('What standardization opportunity should you pursue first?'),
          options: [
            { text: tr('Items that appear in most projects'), score: 100 },
            { text: tr('Items with highest value impact'), score: 70 },
            { text: tr('Items with most vendor competition'), score: 40 },
            { text: tr('New proprietary designs'), score: 0 }
          ],
          explanation: tr('Prioritize standardization opportunities by both prevalence (appears in many bids) and impact (value impact). High-impact items that appear in multiple projects provide maximum ROI from standardization.')
        }
      ]
    },
    {
      id: 'com_6_guided_run',
      title: tr('Guided First Run'),
      description: tr(
        'Complete a practical walkthrough with sample commercial analysis, ' +
        'risk assessment, and vendor pricing comparison.'
      ),
      durationMinutes: 20,
      learningObjectives: [
        'analyze_sample_boq',
        'assess_pricing_risks',
        'compare_vendor_quotes',
        'make_cost_decisions'
      ],
      controls: [
        '#boq-panel',
        '#vendor-catalog-panel',
        '#market-intelligence',
        '#risk-dashboard'
      ],
      coachingTips: [
        'Follow the spine: Understand (analyze requirements) → Decide (review proposals) → Issue (create POs)',
        'Use vendor catalog to compare pricing across vendors',
        'Check market intelligence to understand competitive landscape',
        'Use risk dashboard to identify and mitigate commercial risks'
      ]
    }
  ],
  
  assessmentQuestions: [
    {
      question: tr('How confident are you in your ability to review BOQ pricing?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('BOQ pricing review is a core Commercial responsibility. This assesses your capability with cost validation and risk identification.')
    },
    {
      question: tr('How confident are you in your ability to use market intelligence?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Market intelligence provides competitive intelligence for sourcing strategy. This assesses your capability with market analysis and strategic pricing.')
    },
    {
      question: tr('How confident are you in your ability to assess commercial risks?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Commercial risk assessment is essential for protecting project profitability. This assesses your capability with identifying and mitigating financial risks.')
    },
    {
      question: tr('How confident are you in your ability to optimize costs?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Cost optimization drives project profitability. This assesses your capability with strategic sourcing and financial optimization.')
    },
    {
      question: tr('How confident are you in your ability to drive commercial decisions?'),
      options: [
        { text: tr('Not confident - I need training'), score: 0 },
        { text: tr('Somewhat confident - I can do it with guidance'), score: 50 },
        { text: tr('Confident - I can do it independently'), score: 75 },
        { text: tr('Very confident - I can teach others'), score: 100 }
      ],
      explanation: tr('Commercial decision-making requires understanding trade-offs and implications. This assesses your capability with financial impact analysis.')
    }
  ],
  
  featureUnlockCriteria: {
    'commercial_analytics': {
      requiredProficiency: 'intermediate',
      requiredSteps: ['com_3_market_intelligence'],
      assessmentScore: 70,
      description: 'Market intelligence dashboard and analytics'
    },
    'risk_dashboard': {
      requiredProficiency: 'intermediate',
      requiredSteps: ['com_4_risk_assessment'],
      assessmentScore: 70,
      description: 'Risk assessment dashboard access'
    },
    'strategic_sourcing': {
      requiredProficiency: 'advanced',
      requiredSteps: ['com_5_cross_bid_learning'],
      assessmentScore: 90,
      description: 'Strategic sourcing tools and analytics'
    },
    'cross_bid_analytics': {
      requiredProficiency: 'advanced',
      assessmentScore: 90,
      description: 'Cross-bid learning and optimization tools'
    }
  },
  
  helpTopics: [
    {
      id: 'com_boq_review',
      title: 'BOQ Review Best Practices',
      keywords: ['boq review', 'boq structure', 'pricing validation'],
      answer: tr(
        'Review BOQ structure for completeness: item codes, descriptions, UOM, quantities, ' +
        'amounts. Validate pricing using vendor catalog prices and historical medians. Check for ' +
        'consistency: same item codes across lines should have matching UOMs. Flag ' +
        'unusual pricing: compare to catalog prices and historical medians.'
      )
    },
    {
      id: 'com_market_intelligence',
      title: 'Market Intelligence Overview',
      keywords: ['market intelligence', 'market trends', 'price analysis', 'competition'],
      answer: tr(
        'Use the market intelligence dashboard to understand market rates, pricing ' +
        'trends, and competitor strategies. Compare vendor catalog prices to market medians ' +
        'to identify market-competitive or market-disadvantaged positions.'
      )
    },
    {
      id: 'com_risk_assessment',
      title: 'Commercial Risk Assessment',
      keywords: ['risk assessment', 'commercial risk', 'cost risks', 'mitigation'],
      answer: tr(
        'Use the risk dashboard to identify commercial risks: ' +
        'vendor concentration (single-source dependency), price volatility (unstable material ' +
        'rates), scope creep, and contract risks. Document mitigation ' +
        'strategies and contingency plans.'
      )
    },
    {
      id: 'com_vendor_selection',
      title: 'Vendor Selection Strategy',
      keywords: ['vendor selection', 'choosing vendors', 'vendor strategy'],
      answer: tr(
        'Combine vendor catalog data with performance metrics and market intelligence. ' +
        'Prioritize vendors based on: capability fit, historical performance, ' +
        'pricing, and risk level. Use "Find factories" finder to match ' +
        'fabrication capabilities to specific parts.'
      )
    },
    {
      id: 'com_contract_review',
      title: 'Contract Review',
      keywords: ['contract review', 'contract terms', 'payment terms', 'liability'],
      answer: tr(
        'Review contract terms for business risk: payment terms, delivery penalties, ' +
        'liability clauses, warranty coverage, and change orders. Use procurement panel ' +
        'to track contract compliance and milestone completion.'
      )
    }
  ],
  
  scenarios: [
    {
      id: 'scenario_com_1',
      title: 'Price Discrepancy',
      description: 'What if my price analysis shows conflicting data?',
      solution: tr(
        'Reconcile data sources: vendor catalog prices (declared), ' +
        'historical medians (observed), and actual quotes (actuals). ' +
        'Understand that catalog prices are baseline expectations, actual quotes ' +
        'reflects market conditions and relationships.'
      )
    },
    {
      id: 'scenario_com_2',
      title: 'Single-Source Risk',
      description: 'What if vendor concentration is too high?',
      solution: tr(
        'Prioritize risk mitigation: diversify vendors, add contingency ' +
        'budget, specify delivery requirements, and consider alternative materials. ' +
        'Document why single-source is acceptable and get explicit approval for ' +
        'this risk.'
      )
    },
    {
      id: 'scenario_com_3',
      title: 'Scope Creep',
      description: 'What if project scope expands during execution?',
      solution: tr(
        'Document scope creep risks: unexpected additions, unclear scope boundaries, ' +
        'uncontrolled changes. Use the scope matrix and BOQ linkage to understand ' +
        'approved scope. Require change orders with justification before accepting ' +
        'scope increases.'
      )
    },
    {
      id: 'scenario_com_4',
      title: 'Currency Volatility',
      description: 'What if exchange rates fluctuate significantly?',
      solution: tr(
        'Use currency hedging strategies where available, specify prices in the ' +
        'original contract currency, and include currency clauses. Monitor exchange rate ' +
        'trends and consider forward contracts in procurement decisions.'
      )
    },
    {
      id: 'scenario_com_5',
      title: 'Delivery Delays',
      description: 'What if critical items are delayed?',
      solution: tr(
        'Track delivery timelines closely using order tracking. Communicate delays ' +
        'promptly. Identify impact on downstream activities and adjust sequence. ' +
        'Use vendor performance data to prioritize reliable vendors for time-critical items.'
      )
    }
  ]
};

export default commercialCoaching;