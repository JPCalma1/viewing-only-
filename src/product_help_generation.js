/**
 * Help topic: generation staging — what the platform generates, honestly.
 * Leaf module (product_help.js stays under budget). Map, not live numbers —
 * live counts come from the generation glance / Chat "what did we mint".
 */

export const GENERATION_STAGING_HELP = Object.freeze({
  id: "generation_staging",
  title: "What the platform generates (staged)",
  keywords: [
    "generate",
    "generation",
    "mint",
    "minted",
    "what did we mint",
    "document family",
    "geometry family",
    "envelope dxf",
    "cut list",
    "generation staging",
  ],
  answer:
    "Generation is staged from the normal entry — a PDF-only bid. " +
    "Document family (from PDFs alone): BOQ proposals, sheet register, document control, plan index — all CSV. " +
    "Geometry family (when CAD lands in the kit): STEP (linked / parametric mint / OCC B-rep when the droplet flag is on), envelope-DXF cut-list blanks (L × W × T per manufacturable part — never tool-paths), GLB/XKT for the viewer. " +
    "PDF→BIM stays out of policy — geometry is never faked from sheets. Authored DWG/DXF come from people and are lifecycle-managed here. " +
    "Ask Chat \"what did this bid generate?\" for live counts after Approve writes live, or probe GET /v1/api-faces/generation. " +
    "Request reprocess starts a dry; Approve writes live; Open loads the snapshot. " +
    "The general flow is the file transformer — Ask Chat \"file transformer\".",
});
