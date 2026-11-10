/**
 * Material-Aware Parts Bank — Extends parts bank with material database integration.
 *
 * This module extends the existing parts bank with material-aware matching,
 * STEP material compliance checking, and material constraint enrichment for new parts.
 *
 * Integration points:
 * - Works alongside existing parts_bank.js for document ID matching
 * - Adds material specification matching layer
 * - Provides material compliance checks for STEP reuse
 * - Enriches parts with material constraints from approved vendor catalog
 *
 * Workflow:
 * 1. Document ID match (existing parts bank logic)
 * 2. Material specification match (material properties, vendor info)
 * 3. Material compliance check (STEP files with approved materials)
 * 4. Material constraint enrichment for new parts
 *
 * Note: This module interfaces with the Python Material Parts Bridge API endpoints.
 * The bridge runs on the server side; this client handles the HTTP communication
 * through the configured gateway (same auth as every other panel).
 */

import { resolveGatewayAuth } from "../gateway_settings.js";
import { fetchWithDeadline } from "../fetch_deadline.js";

// API endpoints
const MATERIAL_MATCH_ENDPOINT = "/v1/material-parts-bridge/match";
const COMPLIANCE_CHECK_ENDPOINT = "/v1/material-parts-bridge/check-compliance";
const ENRICH_ENDPOINT = "/v1/material-parts-bridge/enrich";
const SUGGEST_MATERIALS_ENDPOINT = "/v1/material-parts-bridge/suggest-materials";

/** POST a JSON payload to the gateway; returns parsed JSON or null (best-effort). */
async function _bridgePost(path, payload) {
  try {
    const auth = await resolveGatewayAuth();
    if (!auth.configured) return null;
    const url = auth.gatewayUrl.replace(/\/+$/, "") + path;
    const response = await fetchWithDeadline(url, {
      method: "POST",
      mode: "cors",
      cache: "no-store",
      headers: {
        Authorization: auth.authorization,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch (error) {
    console.warn(`[Material Parts Bank] Bridge call ${path} failed:`, error);
    return null;
  }
}

/** GET a drawer file via the gateway; returns text or null (best-effort). */
async function _drawerFileText(projectSlug, bidSlug, relPath) {
  try {
    const auth = await resolveGatewayAuth();
    if (!auth.configured) return null;
    const key = `luxon/${projectSlug}/${bidSlug}/${String(relPath || "").replace(/^\/+/, "")}`;
    const url =
      auth.gatewayUrl.replace(/\/+$/, "") +
      `/v1/projects/${encodeURIComponent(projectSlug)}/bids/${encodeURIComponent(bidSlug)}/drawer/file?key=${encodeURIComponent(key)}`;
    const response = await fetchWithDeadline(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

function _keyPrefix(projectSlug, bidSlug) {
  const p = String(projectSlug || "").trim();
  const b = String(bidSlug || "").trim();
  // Prod bids root is luxon/ (luxon-bids/ is legacy alias only).
  return p && b ? `luxon/${p}/${b}` : "";
}

// Data class definitions (client-side versions)
class MaterialPartsBridge {
  constructor() {
    this.material_database = new Map(); // material_id -> material data
    this.step_material_linkages = new Map(); // step_id -> linkage data
  }
  
  add_step_material_linkage(linkage) {
    this.step_material_linkages.set(linkage.step_id, linkage);
  }
  
  get_step_material_linkage(step_id) {
    return this.step_material_linkages.get(step_id);
  }
  
  get_materials_for_step(step_id) {
    const linkage = this.get_step_material_linkage(step_id);
    if (!linkage) return [];
    return (linkage.materials || []).map(material_id => this.material_database.get(material_id)).filter(m => m);
  }
  
  get_material_by_id(material_id) {
    return this.material_database.get(material_id);
  }
  
  get_all_materials() {
    return Array.from(this.material_database.values());
  }
  
  get_materials_by_category(category) {
    return this.get_all_materials().filter(m => m.category === category);
  }
  
  find_materials_by_keywords(keywords, minMatches = 1) {
    const allMaterials = this.get_all_materials();
    return allMaterials.filter(m => {
      const materialKeywords = (m.keywords || []).map(k => k.toLowerCase());
      const keywordsLower = keywords.map(k => k.toLowerCase());
      const matches = keywordsLower.filter(k => materialKeywords.includes(k));
      return matches.length >= minMatches;
    });
  }
  
  get_approved_materials() {
    return this.get_all_materials().filter(m => m.status === "approved" && m.confidence_score >= 0.9);
  }
}

class MaterialAwareMatch {
  constructor(data = {}) {
    this.matched = data.matched || false;
    this.match_level = data.match_level || "";
    this.confidence = data.confidence || 0.0;
    this.doc_id = data.doc_id || "";
    this.part_name = data.part_name || "";
    this.material_id = data.material_id || "";
    this.material_name = data.material_name || "";
    this.material_category = data.material_category || "";
    this.material_status = data.material_status || "";
    this.material_compliance = data.material_compliance || "";
    this.vendor_id = data.vendor_id || "";
    this.vendor_name = data.vendor_name || "";
    this.vendor_reliability = data.vendor_reliability || 0.0;
    this.vendor_lead_time = data.vendor_lead_time || 0;
    this.has_step = data.has_step || false;
    this.step_path = data.step_path || "";
    this.step_url = data.step_url || "";
    this.step_material_compliance = data.step_material_compliance || "";
    this.compliance_score = data.compliance_score || 0.0;
    this.has_historical_rate = data.has_historical_rate || false;
    this.historical_rate_median = data.historical_rate_median || 0;
    this.maturity_stage = data.maturity_stage || "";
    this.material_violations = data.material_violations || [];
    this.material_warnings = data.material_warnings || [];
    this.reuse_recommendation = data.reuse_recommendation || "";
    this.reuse_rationale = data.reuse_rationale || "";
  }
}

class STEPFileMaterialLinkage {
  constructor(data = {}) {
    this.step_id = data.step_id || "";
    this.step_path = data.step_path || "";
    this.step_url = data.step_url || "";
    this.controlling_doc_id = data.controlling_doc_id || "";
    this.boq_line_id = data.boq_line_id || "";
    this.materials = data.materials || [];
    this.primary_material_id = data.primary_material_id || "";
    this.material_compliance_status = data.material_compliance_status || "";
    this.compliance_score = data.compliance_score || 0.0;
    this.manufacturing_component = data.manufacturing_component || false;
    this.fabrication_methods = data.fabrication_methods || [];
    this.vendor_id = data.vendor_id || "";
    this.vendor_name = data.vendor_name || "";
    this.created_at = data.created_at || "";
    this.updated_at = data.updated_at || "";
    this.linked_by = data.linked_by || "";
  }
}

/**
 * Load material database from output drawer.
 * 
 * @param {string} projectSlug - Project identifier
 * @param {string} bidSlug - Bid identifier
 * @returns {Promise<MaterialPartsBridge>} - Initialized bridge instance
 */
export async function loadMaterialDatabase(projectSlug, bidSlug) {
  const bridge = new MaterialPartsBridge();

  const materialsText =
    (await _drawerFileText(
      projectSlug,
      bidSlug,
      "_outputs/drawer/rcd/structured_attributes/material_database.jsonl",
    )) ||
    (await _drawerFileText(projectSlug, bidSlug, "_outputs/drawer/material_database.jsonl"));
  if (materialsText) {
    for (const line of materialsText.split("\n")) {
      if (!line.trim()) continue;
      try {
        const materialData = JSON.parse(line);
        bridge.material_database.set(materialData.material_id, materialData);
      } catch (parseError) {
        console.warn('[Material Parts Bank] Failed to parse material line:', parseError);
      }
    }
  }

  const linkagesText =
    (await _drawerFileText(
      projectSlug,
      bidSlug,
      "_outputs/drawer/cpc/step_material_linkages.jsonl",
    )) ||
    (await _drawerFileText(projectSlug, bidSlug, "_outputs/drawer/step_material_linkages.jsonl"));
  if (linkagesText) {
    for (const line of linkagesText.split("\n")) {
      if (!line.trim()) continue;
      try {
        bridge.add_step_material_linkage(new STEPFileMaterialLinkage(JSON.parse(line)));
      } catch (parseError) {
        console.warn('[Material Parts Bank] Failed to parse linkage line:', parseError);
      }
    }
  }

  return bridge;
}

/**
 * Match part with material-aware matching via API.
 * 
 * @param {object} entry - Part entry with name, material info, etc.
 * @param {string} projectSlug - Project identifier
 * @param {string} bidSlug - Bid identifier
 * @param {object} existingMatch - Existing parts bank match (document ID based)
 * @returns {Promise<MaterialAwareMatch>} - Combined match result
 */
export async function matchPartMaterialAware(entry, projectSlug, bidSlug, existingMatch = null) {
  const name = String((entry && entry.name) || "");
  
  // Start with document ID match if available
  let match;
  if (existingMatch && existingMatch.matched) {
    match = {
      matched: true,
      match_level: existingMatch.match_level,
      confidence: existingMatch.hint ? (existingMatch.hint.hasHistoricalRate ? 0.8 : 0.6) : 0.5,
      doc_id: existingMatch.hint ? existingMatch.hint.docId : "",
      part_name: name,
      has_step: existingMatch.hint ? existingMatch.hint.hasStep : false,
      step_path: existingMatch.hint ? existingMatch.hint.stepPath : "",
      step_url: existingMatch.hint ? existingMatch.hint.stepUrl : "",
      has_historical_rate: existingMatch.hint ? existingMatch.hint.hasHistoricalRate : false,
      historical_rate_median: existingMatch.hint ? existingMatch.hint.medianPhp : 0,
      maturity_stage: existingMatch.hint ? existingMatch.hint.maturity : "",
      material_id: "",
      material_name: "",
      material_compliance: "",
      reuse_recommendation: existingMatch.hint && existingMatch.hint.hasStep ? "reuse" : "create_new",
      reuse_rationale: existingMatch.hint && existingMatch.hint.hasStep ? 
        "Document ID match with existing STEP" : "Document ID match, new STEP needed",
      material_violations: [],
      material_warnings: [],
    };
  } else {
    match = {
      matched: false,
      match_level: "",
      confidence: 0.0,
      part_name: name,
      has_step: false,
      reuse_recommendation: "create_new",
      reuse_rationale: "No matching document found",
      material_violations: [],
      material_warnings: [],
    };
  }
  
  // Extract material keywords from entry
  const materialKeywords = extractMaterialKeywords(entry, name);
  
  const keyPrefix = _keyPrefix(projectSlug, bidSlug);

  if (materialKeywords.length > 0) {
    // Try material specification matching via API
    {
      const materialMatches = await _bridgePost(MATERIAL_MATCH_ENDPOINT, {
        part_name: name,
        material_keywords: materialKeywords,
        tolerance: 0.7,
        key_prefix: keyPrefix || undefined,
      });

      if (Array.isArray(materialMatches)) {
        if (materialMatches.length > 0) {
          // Enhance match with material information
          const bestMaterialMatch = materialMatches[0];
          
          if (!match.matched || bestMaterialMatch.confidence > match.confidence) {
            match = {
              ...match,
              matched: true,
              match_level: "material_spec",
              confidence: Math.max(match.confidence, bestMaterialMatch.confidence),
              material_id: bestMaterialMatch.material_id,
              material_name: bestMaterialMatch.material_name,
              material_category: bestMaterialMatch.material_category,
              material_status: bestMaterialMatch.material_status,
              material_compliance: bestMaterialMatch.material_compliance,
              vendor_id: bestMaterialMatch.vendor_id,
              vendor_name: bestMaterialMatch.vendor_name,
              vendor_reliability: bestMaterialMatch.vendor_reliability,
              reuse_recommendation: bestMaterialMatch.reuse_recommendation,
              reuse_rationale: bestMaterialMatch.reuse_rationale || "Material specification match",
            };
          } else {
            // Combine document match with material info
            match = {
              ...match,
              material_id: bestMaterialMatch.material_id,
              material_name: bestMaterialMatch.material_name,
              material_category: bestMaterialMatch.material_category,
              material_compliance: bestMaterialMatch.material_compliance,
              vendor_name: bestMaterialMatch.vendor_name,
              vendor_reliability: bestMaterialMatch.vendor_reliability,
            };
            
            // Update reuse recommendation based on material compliance
            if (bestMaterialMatch.material_compliance === "compliant") {
              match.reuse_recommendation = match.reuse_recommendation === "create_new" ? 
                "reuse" : match.reuse_recommendation;
              match.reuse_rationale += " + Material compliant";
            }
          }
        }
      }
    }
  }

  // If we have a STEP file, check material compliance
  if (match.has_step && match.step_path) {
    const compliance = await _bridgePost(COMPLIANCE_CHECK_ENDPOINT, {
      step_id: extractStepIdFromPath(match.step_path),
      key_prefix: keyPrefix || undefined,
    });
    if (compliance) {
      match.material_compliance = compliance.compliance_status;
      match.compliance_score = compliance.compliance_score;

      if (compliance.violations && compliance.violations.length > 0) {
        match.material_violations = compliance.violations;
        match.reuse_recommendation = "create_new";
        match.reuse_rationale = "Material violations prevent reuse";
      } else if (compliance.warnings && compliance.warnings.length > 0) {
        match.material_warnings = compliance.warnings;
        if (match.reuse_recommendation === "reuse") {
          match.reuse_recommendation = "modify";
          match.reuse_rationale = "Material warnings suggest modifications";
        }
      }
    }
  }

  return match;
}

/**
 * Enrich part data with material constraints for new STEP creation via API.
 * 
 * @param {object} partData - Existing part data (from components.csv)
 * @param {string} projectSlug - Project identifier
 * @param {string} bidSlug - Bid identifier
 * @param {Array<string>} suggestedMaterials - List of suggested material IDs
 * @returns {Promise<object>} - Enriched part data with material constraints
 */
export async function enrichPartWithMaterialConstraints(partData, projectSlug, bidSlug, suggestedMaterials = []) {
  // If no suggested materials, try to suggest based on part info
  if (suggestedMaterials.length === 0) {
    const partName = partData.description || partData.controlling_doc_id || "";
    const partCategory = inferPartCategory(partData);
    const suggested = await _bridgePost(SUGGEST_MATERIALS_ENDPOINT, {
      part_name: partName,
      part_category: partCategory,
    });
    if (Array.isArray(suggested)) {
      suggestedMaterials = suggested.map(m => m.material_id);
    }
  }

  if (suggestedMaterials.length === 0) {
    return partData;
  }

  const enriched = await _bridgePost(ENRICH_ENDPOINT, {
    part_data: partData,
    suggested_material_ids: suggestedMaterials,
  });
  if (enriched && enriched.part_data) {
    return enriched.part_data;
  }
  return partData;
}

/**
 * Suggest materials for a new part via API.
 * 
 * @param {string} partName - Part name or description
 * @param {string} partCategory - Optional part category
 * @param {object} context - Additional context (dimensions, application, etc.)
 * @param {string} projectSlug - Project identifier
 * @param {string} bidSlug - Bid identifier
 * @returns {Promise<Array<object>>} - List of suggested material specifications
 */
export async function suggestMaterialsForPart(partName, partCategory = null, context = null, projectSlug, bidSlug) {
  const suggestions = await _bridgePost(SUGGEST_MATERIALS_ENDPOINT, {
    part_name: partName,
    part_category: partCategory,
    context: context,
  });
  if (Array.isArray(suggestions)) {
    return suggestions;
  }
  return [];
}

/**
 * Check STEP material compliance via API.
 * 
 * @param {string} stepId - STEP file ID
 * @param {object} requiredConstraints - Required material constraints
 * @returns {Promise<object>} - Compliance check result
 */
export async function checkStepMaterialCompliance(stepId, requiredConstraints = null) {
  const compliance = await _bridgePost(COMPLIANCE_CHECK_ENDPOINT, {
    step_id: stepId,
    required_constraints: requiredConstraints,
  });
  return compliance || {
    compliance_status: "unknown",
    compliance_score: 0.0,
    violations: [],
    warnings: [],
    materials: []
  };
}

/**
 * Extract material keywords from entry and name.
 * 
 * @param {object} entry - Part entry
 * @param {string} name - Part name
 * @returns {Array<string>} - Material keywords
 */
function extractMaterialKeywords(entry, name) {
  const keywords = [];
  const nameLower = String(name || "").toLowerCase();
  const descriptionLower = String((entry && entry.description) || "").toLowerCase();
  
  // Common material keywords
  const materialKeywords = [
    "steel", "galvanized", "aluminum", "concrete", "wood", "timber",
    "glass", "drywall", "plaster", "insulation", "waterproofing",
    "structural", "architectural", "mep", "fire", "finish",
    "hss", "beam", "column", "slab", "wall", "floor", "roof",
    "panel", "sheet", "pipe", "tube", "angle", "channel",
    "bolts", "screws", "nails", "weld", "casting"
  ];
  
  // Extract from name
  materialKeywords.forEach(keyword => {
    if (nameLower.includes(keyword)) {
      keywords.push(keyword);
    }
  });

  // Extract from description
  materialKeywords.forEach(keyword => {
    if (descriptionLower.includes(keyword) && !keywords.includes(keyword)) {
      keywords.push(keyword);
    }
  });
  
  return keywords;
}

/**
 * Infer part category from part data.
 * 
 * @param {object} partData - Part data
 * @returns {string} - Inferred category
 */
function inferPartCategory(partData) {
  const description = String((partData && partData.description) || "").toLowerCase();
  const boqLineId = String((partData && partData.boq_line_id) || "").toLowerCase();
  
  // Infer category from description or BOQ line prefix
  if (description.includes("structural") || description.includes("beam") || description.includes("column")) {
    return "structural";
  }
  if (description.includes("wall") || description.includes("partition") || description.includes("ceiling")) {
    return "architectural";
  }
  if (description.includes("pipe") || description.includes("duct") || description.includes("wire")) {
    return "mep";
  }
  if (description.includes("fire") || description.includes("sprinkler") || description.includes("alarm")) {
    return "fire_protection";
  }
  
  // Infer from BOQ line prefix
  if (boqLineId.startsWith("s-") || boqLineId.startsWith("struct-")) {
    return "structural";
  }
  if (boqLineId.startsWith("a-") || boqLineId.startsWith("arch-")) {
    return "architectural";
  }
  if (boqLineId.startsWith("m-") || boqLineId.startsWith("mep-")) {
    return "mep";
  }
  
  return "";
}

/**
 * Extract STEP ID from file path.
 * 
 * @param {string} stepPath - STEP file path
 * @returns {string} - STEP ID
 */
function extractStepIdFromPath(stepPath) {
  const path = String(stepPath || "");
  const filename = path.split('/').pop().split('\\').pop();
  const stepId = filename.replace('.step', '').replace(/\W+/g, '_');
  return stepId;
}

/**
 * Material-aware parts bank summary.
 * 
 * @param {Array<object>} matches - Material-aware matches
 * @returns {object} - Summary statistics
 */
export function materialAwareSummary(matches) {
  const list = Array.isArray(matches) ? matches : [];
  
  const matched = list.filter(m => m.matched);
  const materialMatches = matched.filter(m => m.match_level === "material_spec");
  const stepReady = matched.filter(m => m.has_step && m.material_compliance === "compliant");
  const materialCompliant = matched.filter(m => m.material_compliance === "compliant");
  const materialViolations = matched.filter(m => m.material_violations && m.material_violations.length > 0);
  
  // Find first STEP-ready match with compliant materials
  const firstReusable = stepReady.find(m => m.has_step && m.step_url);
  
  return {
    total: list.length,
    matched: matched.length,
    material_matches: materialMatches.length,
    step_ready: stepReady.length,
    material_compliant: materialCompliant.length,
    material_violations: materialViolations.length,
    first_reusable_step_url: firstReusable ? firstReusable.step_url : "",
    reuse_recommendations: {
      reuse: matched.filter(m => m.reuse_recommendation === "reuse").length,
      modify: matched.filter(m => m.reuse_recommendation === "modify").length,
      create_new: matched.filter(m => m.reuse_recommendation === "create_new").length,
    },
  };
}
