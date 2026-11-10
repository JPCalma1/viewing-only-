/**
 * Help topic: the five labeled API families (tap points). Leaf module so
 * product_help.js stays under the file budget. Answer mirrors GET
 * /v1/api-faces — Planning is live-read, never a Gantt; flags off are said.
 */

export const API_TAP_POINTS_HELP = Object.freeze({
  id: "api_tap_points",
  title: "API faces — what you are tapping",
  keywords: [
    "api",
    "tap point",
    "tap points",
    "api faces",
    "planning api",
    "vendor api",
    "engineering api",
    "commercial api",
    "boq api",
    "costing api",
    "costing face",
    "endpoint",
    "capabilities",
  ],
  answer:
    "Every gateway surface belongs to one of five named families — feed in from SharePoint, outcome out from the platform. " +
    "Planning API: live-read data service GET /v1/planning/fleet (ACL fleet consolidations) plus Production Command / sequence CSVs — never a Gantt, never a write. " +
    "Vendor API: bid Catalog pull (label=Catalog) lands vendor files on the bid; Fernane Graph door is retired (status never 404s); factory alignment; vendor extract is flag-gated (the catalog says flag off when it is). " +
    "Engineering API: members and multi-project browse — RCD, ONM, parts bank, presence. " +
    "BOQ & Commercial API: commercial feed → procurement ledger, deliverables, drawer; costing data service GET /v1/costing/fleet (advisory historical hints — never a bid total, never a write; projector ?face=costing); FIDIC commercial terms only when the commercial-standard flag is on. " +
    "Runtime & Evidence API: capability probes, evidence verify, loop_context (tool calls flag-gated). " +
    "Catalog with live statuses: GET /v1/api-faces (flags off are said, not hidden).",
});
