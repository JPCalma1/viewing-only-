/**
 * Spine of Spine (SOS) — Interior DFMA order of thought.
 *
 * Authoritative prose: app/docs/SPINE_OF_SPINE.md
 * This module is the UI-facing frozen ladder so Help, drawer hints, and
 * empty states stay aligned without inventing a parallel product stack.
 *
 * Founder north star (build filter + mission outer ring):
 * {@link FOUNDER_NORTH_STAR} — intent · scope · schedule → pre-engineered
 * assemblies → WFH back office. Day-to-day face remains Platform Command.
 */

/**
 * Founder north star — outer mission for product + build decisions.
 * Not a drawer headline. Prefer Platform Command chrome for operators.
 * Maps: intent→Design Intent/RCD · scope→STEP library/coverage ·
 * schedule→Issue/Production outcomes · assemblies→Pattern→Form·Formless·Fix ·
 * WFH back office→this portal, powered by runtime (shortens knowledge gaps
 * and training); humans Approve.
 * Role: founder as marketer — this sentence is the client promise.
 */
export const FOUNDER_NORTH_STAR =
  "Build anything the client wants from intent, scope, and schedule — using pre-engineered assembly systems — with all back office WFH.";

/**
 * Product closed loop (outer ring) — not a twin of the engineering RCD→REI loop.
 * Founder (marketer) names the promise; command centre clears problems to keep it.
 */
export const FOUNDER_COMMAND_CLOSED_LOOP =
  "Founder as marketer names the client promise; everything points down to the problem-solving dashboard (command centre) that keeps it and triggers CPU compute today — paid GPU only when the advance unlocks it — to clear gaps. That closed loop is the product.";

/**
 * WFH back office is runtime-powered — shortens knowledge gaps and training.
 * Suggested next + pathways carry the climb; Approve stays human.
 */
export const WFH_RUNTIME_ONE_LINER =
  "WFH back office is powered by the runtime — it shortens knowledge gaps and training so operators confirm gates instead of memorizing every step.";

/**
 * Category ambition (founder framing) — short chrome face.
 * Not a claim that Luxon is a twin of AutoCAD / SolidWorks / Primavera / Odoo / PowerBI.
 */
export const FOUNDER_CATEGORY_DISRUPTION_FACE =
  "Runtime SOS DFMA ops — collapses work split across CAD, STEP fab, planning boards, ERP, and BI into one command centre (LLM assists; gates stay human).";

/**
 * Category ambition + honesty — Help / handbook DNA.
 * Ambition names the tool-split we displace; honesty names what is shipped today.
 */
export const FOUNDER_CATEGORY_DISRUPTION =
  "Category ambition: one runtime SOS DFMA platform aims to displace the tool-split of AutoCAD-class drafting, SolidWorks-class STEP fab CAD, Primavera-class planning, Odoo-class ERP, and PowerBI-class dashboards — inside MDCC's WFH portal. Honesty today: Formless/RCD CAD package path (not draft-in-AEP AI); AEP AI owns the fab STEP library + hand-off; schedule = Issue / Production Command outcomes (not a Gantt); Odoo stays outside via ERP pack / optional push; Platform Command is the problem-solving dashboard (not inventable BI or agent scorecards). Integration noun = SOS + DFMA runtime + human Approve — LLM assists; rule-based writers and release gates commit; never the LLM as system of record.";

/**
 * Workspaces expandable — sealed in code (workspace_picker drills this path).
 * Not docs-only. Per-employee delegated Graph first; gateway fallback; mock is practice.
 */
export const WORKSPACE_EXPANDABLE_ONE_LINER =
  "Workspaces are expandable — Files → From SharePoint drills libraries → folders → files (breadcrumbs), then Pull into the bid.";

export const WORKSPACE_EXPANDABLE_BRIDGE =
  "Workspace picker is selection-only: browse libraries → folders → files, multi-select, Pull with source revision. Per-employee delegated Graph first (MDCC Microsoft sign-in). Gateway OPENCLAW_SHAREPOINT_* is the shared-allowlist fallback. Mock is practice when neither live lane is on. Not inventable trees when disconnected.";

/**
 * Employee SharePoint = constant Feed lane — UX already shipped.
 * Not a sync dashboard. Chat cannot ingest. Scheduled tenant sync is not this seal.
 */
export const WORKSPACE_FEED_FACE =
  "Employee SharePoint is the constant Feed lane. Sign in with your MDCC Microsoft account → Add Files → From SharePoint → browse → Pull → Process → Open. Chat cannot ingest. Practice files are not live. Re-pull when drawings revise, then Process → Open. Leftover Process after Open does not re-lock.";

export const WORKSPACE_FEED_BRIDGE =
  "Per-employee delegated Graph first (their sign-in is the permission). Gateway OPENCLAW_SHAREPOINT_* is the shared-allowlist fallback. Mock is practice when neither live lane is on — honestly labeled. Workspaces stay expandable (libraries → folders → files). Revision tags + picker delta stay; scheduled tenant sync is not this seal. Do not invent a SharePoint dashboard, silent sync, or wait-on-Chat. Yellow What's next still owns the click.";

/**
 * Compute upgrade aspiration — not live SoR (see CONTINUOUS_RUNTIME_NORTH_STAR.md).
 * Deterministic Suggested next needs no GPU; LLM assists under policy; Approve stays human.
 */
export const CONTINUOUS_RUNTIME_ASPIRATION_ONE_LINER =
  "Continuous GPU co-eval + LLM as workflow director = compute upgrade aspiration — not live SoR. Today: deterministic Suggested next (no GPU required) + optional LLM chat/orch under cap; Approve stays human.";

/**
 * Commercial path that funds the GPU upgrade per project.
 * Advance fee = customer pays so their project can be optimized faster (gap closure);
 * GPU accelerates that work — never invents FIT/OSM zeroes or silent commits.
 */
export const GPU_OPTIMIZATION_ADVANCE_ONE_LINER =
  "Customer advance may fund CER GPU optimization for that project. The portal does not meter, bill, or auto-unlock GPU today; deterministic Suggested next clears gaps without it. When the CER optimization sidecar is deployed, ops can activate paid compute commercially.";

export const GPU_OPTIMIZATION_ADVANCE_BRIDGE =
  "CER optimization GPU is separate from the existing PDF/OCR GPU path. Any advance is recorded commercially outside the portal; only deployed CER runtime state may report off / queued / running. No fake meters, no silent commits, and Approve stays human.";

/**
 * Premium client → stronger OpenClaw power-lane model (Opus-class when available).
 * Ops points OPENCLAW_ORCH_MODEL_POWER at the real slug; LLM never SoR.
 */
export const PREMIUM_LLM_POWER_ONE_LINER =
  "Ops may configure a stronger OpenClaw power-lane model for a commercially engaged project when a real supported slug exists. There is no client model picker or per-project premium flag today; never LLM as SoR, and Approve stays human.";

export const PREMIUM_LLM_POWER_BRIDGE =
  "Ops path today: OPENCLAW_ORCH_MODEL_POWER (and optional OPENCLAW_ORCH_LLM_*_POWER) on the gateway — default fleet keeps cheap composers; power lane gets the premium model. When a newer Opus ships, change the env slug — no product rewrite. Per-project premium flag can follow commercially; do not invent a client-facing model picker that greenwashes spend.";

/**
 * Odoo doctrine — Luxon SoR for PO + fab/BOM; pack always; live sync optional.
 */
export const ODOO_OUTSIDE_ONE_LINER =
  "Odoo stays outside — AEP AI SoR for confirmed PO + fab/BOM; always Download ERP pack; live Push only when ODOO_* is configured.";

/**
 * Outputs drawer honesty — what dual-writes today vs legacy-only paths.
 */
export const OUTPUT_DRAWER_WIRED_ONE_LINER =
  "Outputs drawer dual-writes today: RCD baseline, Scene Distribution CSV, CPC sprint JSON, pattern/module libraries, PPA BOQ, generated STEP drafts (CPC product_definition + legacy _generated_step/). CPC / PPA folders are leftover partitions — not taught stages. Other producers may still land only on legacy _outputs/ until wired — empty Outputs phase = honest quiet.";

/**
 * How to deposit the parts bank (designed path — not a dump tray).
 * Identity is publish-minted; Interior DFMA SOS excludes structural.
 * Kit is always ID + MEP together (never MEP-only / never ID-only dump).
 */
export const PARTS_BANK_DEPOSIT_ONE_LINER =
  "Deposit parts bank the designed way: You do not need a STEP library file first. Bring in intentional ID + MEP kit (finishes and services together) with the bid → Versions Process/Open → STEP library fills from publish (part_index + STEP atoms). Envelope of the current structure — not a dump tray. Not vendor CSV. Not structural on Interior DFMA SOS.";

export const PARTS_BANK_DEPOSIT_BRIDGE =
  "Best deposit: 1) Package intentional ID + MEP parts (finishes, panels, services cavities — never ID-only dump, never MEP-only dump) with IFC/drawings/BOQ · 2) Versions → Process until done (STEP atoms mint here — not a prior library row) · 3) Open published bid → Understand → STEP library (This bid) — SOS ① needs STEP-backed atoms · 4) Then Pattern → ONM → compound · 5) Vendor Links only after types exist. Never: dump structural into this SOS · seed from price lists · invent part_type_id by hand · wait for a STEP library file before Process.";

/**
 * Bring-in ingest contract — honesty face (not Platform Zero).
 * Filenames stay; supported CAD processes; DWG/RVT/SKP export = platform gap;
 * Approve / Pattern = human gate. Amber allow — never block Process for gaps.
 */
export const INGEST_CONTRACT_FACE =
  "Filenames stay. We Process IFC · STEP · DXF + BOQ + PDFs. DWG / Revit / SketchUp need export first — platform gap until native ingest. ID + MEP together. Open after Process. You Approve.";

/** When publish runner reports dwg_convert.live (LUXON_DWG_CONVERT + backend). */
export const INGEST_CONTRACT_FACE_DWG_LIVE =
  "Filenames stay. We Process IFC · STEP · DXF + BOQ + PDFs. DWG auto-converts to DXF on Process when the runner converter is live. Revit / SketchUp still need export. ID + MEP together. Open after Process. You Approve.";

export const INGEST_CONTRACT_ONE_LINER =
  "Ingest contract (PARTIAL, not Platform Zero): original filenames stay — Process does not rename them. Publish extracts geometry from IFC · STEP · STPZ · DXF when present, plus BOQ workbooks and PDF sheet inventory. DWG / Revit (.rvt) / SketchUp (.skp) may be stored under CAD typing but are not extracted today — export to IFC/DXF/STEP first; that prep is a platform gap, not user naming error. PDF→BIM is out of policy. Pack intentional ID + MEP together (never MEP-only). After Process: Versions → Open → STEP library (Feed until types). Authored Promote identifies Formations (Loop Monitor). Platform Command is Detail. Approve / Pattern green / ONM bind stay human gates — silence ≠ consent. Process still runs when gaps are present (amber honesty).";

export const INGEST_CONTRACT_ONE_LINER_DWG_LIVE =
  "Ingest contract (DWG convert live): original filenames stay. When the publish runner has LUXON_DWG_CONVERT=1 and ODA File Converter or dwg2dxf, Process writes a sibling .dxf beside each .dwg (never renames the DWG) then runs the DXF extractor. Revit (.rvt) / SketchUp (.skp) still need export. PDF→BIM stays out of policy. ID + MEP together. After Process: Open → STEP library (Feed until types). Authored Promote identifies Formations (Loop Monitor). Platform Command is Detail. Approve stays human.";

export const INGEST_DEFECT_VS_GATE_FACE =
  "Export DWG/RVT/SKP → IFC/DXF/STEP = platform gap. Open · Approve · Pattern green = human gate.";

export const INGEST_DEFECT_VS_GATE_FACE_DWG_LIVE =
  "DWG auto-converts on Process when runner convert is live. Revit/SKP export = platform gap. Open · Approve · Pattern green = human gate.";

/** Short use-case face for Platform Command chrome (not a second dashboard). */
export const FOUNDER_USE_CASE_FACE =
  "Use case: client intent, scope, and schedule — via pre-engineered assemblies — WFH back office powered by runtime.";

/**
 * Clickable use-case lanes on the command centre (panel pathways).
 * @type {ReadonlyArray<{ id: string, label: string, short: string, panelId: string, pathLabel: string }>}
 */
export const FOUNDER_USE_CASE_LANES = Object.freeze([
  Object.freeze({
    id: "intent",
    label: "Intent",
    short: "Design Intent / RCD",
    panelId: "rcd",
    pathLabel: "Open RCD",
  }),
  Object.freeze({
    id: "scope",
    label: "Scope",
    short: "STEP library / coverage",
    panelId: "components",
    pathLabel: "Open STEP library",
  }),
  Object.freeze({
    id: "schedule",
    label: "Schedule",
    short: "Issue outcomes here",
    panelId: "manufacturing",
    pathLabel: "Stay on command centre",
  }),
  Object.freeze({
    id: "assemblies",
    label: "Assemblies",
    short: "Form · Formless · Fix — three modalities",
    panelId: "loop_monitor",
    pathLabel: "Open Pattern",
  }),
  Object.freeze({
    id: "wfh",
    label: "WFH",
    short: "Runtime shortens training · you Approve",
    panelId: "manufacturing",
    pathLabel: "Clear open problems",
  }),
]);

/** @typedef {{ id: string, label: string, short: string }} SosStep */

/** @type {ReadonlyArray<SosStep>} */
export const SOS_LADDER = Object.freeze([
  Object.freeze({
    id: "parts",
    label: "Parts bank",
    short:
      "Choose the ID prefab parts first (STEP atoms for compound ASS — no structural members).",
  }),
  Object.freeze({
    id: "pattern_family",
    label: "Pattern family",
    short:
      "Map one area (hotel) or finish kind / texture (house) to max instances — Pattern maximizes Form vs Formless under dimension/tolerance uncertainty.",
  }),
  // ONM is not a sixth SOS rung (ASG counts five). It is the ②→③ interface —
  // see ONM_BRIDGE / app/docs/OPEN_NAMING_MATRIX.md.
  Object.freeze({
    id: "compound_step",
    label: "Compound STEP",
    short: "One ASS family model from the ONM; many sizes — do not flood STEP files.",
  }),
  Object.freeze({
    id: "rcd_site_instances",
    label: "RCD site instances",
    short: "Place families with consistent ceiling / wall / floor terminations.",
  }),
  Object.freeze({
    id: "production",
    label: "Production",
    short:
      "Ship three pre-engineered modalities — Form (object production · STEP), Formless (area/surface path · CAD), Fix (fittings · placement) — Design Intent via Pattern → portfolio.",
  }),
]);

/**
 * Absolute upstream face — first-session Help / primer / Chat / Next teaching.
 * Stops at pattern family. Mid/downstream (★ ONM → compound → sites → production)
 * stays in SOS_ONE_LINER / formatSosLadder for gated reference only.
 */
export const SOS_UPSTREAM_ONE_LINER =
  "RCD¹ → STEP-backed parts → pattern family — stop until the pattern is green.";

/**
 * RCD plain language — Design Intent + site conditions squeezed to produce
 * the Master Drawing register chain. Not a second product for RCD².
 */
export const RCD_SQUEEZE_ONE_LINER =
  "RCD = Design Intent + site conditions — squeezed to produce CAD → STEP → FIT (RCD² after compound STEP).";

/**
 * Commercial / time reading of the same package — not a second product,
 * not Primavera, not an inverted SOS.
 */
export const RCD_BID_PM_FACE =
  "RCD¹ = initial bid. RCD² = project-management updates. Same RCD API both ways — not two products.";

/**
 * Field UAT 2026-09-01 (a field user) — hygiene face, not a new capability.
 * Doctrine: `app/docs/FIELD_UAT_2026_09_01.md`. Thin ships: DS basis ·
 * reasoned Validate/Reject · RCD → Bid Review path. Activate Windows = OS, not Luxon.
 */
export const FIELD_UAT_KRISTINE_2026_09_01_FACE =
  "Field UAT 2026-09-01: Decision Space shows a per-item basis; Validate/Reject/Reopen ask why (audited). The basis names the source file (components.csv · BOQ · drawing) — never a silent ds-id. Existing rows join the published catalogue by BOQ id on list/get (read-time overlay). Validate/Reject prompt repeats the From: line. List names how many rows have a drawing or workbook. Workbook opens Files on the filename. Loop grounding names live RCD² when present and how many Decision Space rows have a file. RCD² terminations stay authored — RCD¹ Process + published CSV auto-apply draft when hollow (you still approve). GET empty does not wipe a draft; prefix-empty GET/apply uses mdcc; rcd1_has_rows still setRcd. GET / apply carry paramRows so the panel paints a filled RCD¹ table (parameter · value · unit · source), not counts-only or a typed form. Empty RCD² shows ONM seed, not blank C/W/F inputs. #rcd_panel docks in Understand (spine-rehosted) so it cannot cover 3D + Chat. SharePoint pulls files only — Process cues (optional GLM) scrape tables, never Graph tags. OS watermarks are not AEP AI overlap. Floating panels clear --luxon-shell-bottom-h on :root first paint; spine-chrome-h 128px (wrap, not compact 34).";

/** Full-ladder one-liner (gated / explicit "full SOS" asks — not first Next). */
export const SOS_ONE_LINER =
  "STEP-backed parts first → pattern family → ★ aggregation plan (ONM) → compound STEP → RCD site instances → production.";

/** Finish kinds ride ② + ONM — textures, not a sixth SOS rung. */
export const FINISH_KINDS_BRIDGE =
  "Finish kinds (texture) group house pattern families; hotel families group by area. Vendor image pegs attach to parts — they do not invent kinds or seed the parts bank.";

/** Locked ONM one-liner — aggregation plan is the operator job name for ★. */
export const ONM_ONE_LINER =
  "Open Naming Matrix (ONM): the aggregation plan — X (mapping classes) × Y (component tags) × cells (size/count/finish) size one compound STEP family before emit.";

/** Short face for waiting chip / Next when ② or ③ is current. */
export const ONM_AGGREGATION_FACE = "Plan aggregate family";

/** Hygiene: ONM is not SOS rung ⑥, not RCD², not the vendor catalog. */
export const ONM_BRIDGE =
  "ONM sits between pattern family and compound STEP. It is the aggregation plan (★ ②→③), not a sixth SOS rung, not RCD² (site instances), and not the vendor catalog.";

/**
 * Crystalization: pre-engineered assemblies = three DFMA modalities.
 * Form = object production (STEP). Formless = standard assemblies for an
 * area/surface that spread the path (CAD). Fix = fix-only, usually fittings.
 * Pattern maximizes Form vs Formless under dim/tolerance uncertainty.
 * FFF scope = intentional ID + MEP on current building envelopes — not structural.
 */
export const FORMED_FORMLESS_ONE_LINER =
  "Pre-engineered assemblies = three DFMA modalities. Form = object production (STEP decomposition · fewer Form files). Formless = standard assemblies for an area/surface that spread the path (CAD). Fix = fix-only assemblies, usually fittings (placement). Pattern maximizes Form vs Formless under dimension/tolerance uncertainty — Design Intent → program portfolio. Intentional ID + MEP both ride Form · Formless · Fix on the same SOS ladder (parts → pattern → ONM → compound → instances) to envelope current building shells — not structural members or PEB shells.";

/**
 * Chrome honesty: FFF = ID + MEP together on current envelopes.
 * Reused on Platform Command hub / streams / STEP deposit face.
 */
export const FFF_ID_MEP_FACE =
  "Form · Formless · Fix — intentional ID + MEP on current building envelopes · not structural / PEB shells.";

/**
 * Soft insight only (Platform Command chrome) — does not widen Interior DFMA
 * SOS to structural as a default. Most structural systems cannot be Form-
 * decomposed; only a few can.
 */
export const FFF_STRUCTURAL_FORM_INSIGHT =
  "Insight · Form-as-parts can also apply to structural works when a structure can honestly be broken into Form parts — only some systems allow that; most do not. Interior ID + MEP on envelopes remains the primary SOS path.";

/**
 * Offsite Components grammar (FFF_OFFSITE_SCOPE.md) — public door + platform chrome.
 * Does not reopen Interior DFMA SOS. Company history stays interiors.
 */
export const FFF_OFFSITE_SCOPE_ONE_LINER =
  "The platform organizes Offsite Components on Form · Formless · Fix — Structural, MEP, and ID. Foundation and civil works stay on site. Opportunity Engineering is the allied walk. Humans Approve. Company history stays interiors; this is not a structural SOS reopen, not PEB shells, not a fourth modality or sixth SOS rung.";

export const FFF_OFFSITE_SCOPE_FACE =
  "Offsite Components (OC) on Form · Formless · Fix — Structural · MEP · ID. Foundation and civil stay on site. Not a structural SOS reopen.";

/** Quiet bridge: grammar vs mint tempo. Title / secondary line on chrome. */
export const FFF_OFFSITE_SCOPE_BRIDGE =
  "Grammar on the strip; mint path stays ID + MEP until Form-honest structural rows exist. Foundation and civil never enter.";

/**
 * Project assembly masterlist — net publish-minted Form · Formless · Fix
 * (all intentional ID + MEP) on Platform Command. Read-only coverage ledger;
 * not a dump tray, not inventable rows, not a twin SoR.
 */
export const ASSEMBLY_MASTERLIST_ONE_LINER =
  "Assembly masterlist = every publish-minted Form · Formless · Fix row for this project’s intentional ID + MEP — the net result of runtime. Read-only coverage on Platform Command; empty is honest until Process mints the library / RCD².";

export const ASSEMBLY_MASTERLIST_BRIDGE =
  "Source of truth: module_library.jsonl (Form / Formless) + rcd_site_instances.csv (Fix · RCD²). OSM interfaces into the three — not listed as a fourth modality. Never invent zeroes; open STEP library / Versions / RCD when empty.";

/** Short face for Platform Command / Production Command strips (not Help walls). */
export const FORMED_FORMLESS_DASH_FACE =
  "Three modalities: Form (object production) · Formless (area/surface path) · Fix (fittings). ID + MEP on current envelopes — not structural. Fewer STEP Form files.";

/**
 * FFF as assembly grammar (higher UX language) — not a filing taxonomy.
 * Complements FORMED_FORMLESS_* without inventing a fourth modality or sixth rung.
 */
export const FFF_GRAMMAR_ONE_LINER =
  "Form · Formless · Fix is a grammar of assembly, not a filing taxonomy. Form = stable manifestation (STEP object production). Formless = possibility under uncertainty (area/surface fields, skins, frames that wrap and scatter). Fix = negotiation that locks placement (FIT · RCD²). Primitives mix and influence each other; re-score at every SOS rung — never inherit blindly. Decomposition must keep enough Intent to recompose. Native verbs: decompose · substitute · interchange · adapt · emerge. Not a fourth modality or sixth SOS rung.";

/** Short chrome face — Platform Command / streams / use-case doctrine. */
export const FFF_GRAMMAR_FACE =
  "FFF = assembly grammar: Form (stable) · Formless (possibility under uncertainty) · Fix (placement). Mix & re-score each SOS step — not three rigid boxes.";

/**
 * Seven interpretation layers mapped to Luxon nouns (one climb — not a twin stack).
 * Structural→Geometry · Boundary→Pattern · Interface→ONM/OSM · Constraint→gates ·
 * Behavior→runtime next · Semantic→Design Intent · Optimization→Platform Command.
 */
export const FFF_LUXON_LAYERS = Object.freeze([
  Object.freeze({
    id: "geometry",
    luxon: "Geometry / STEP / scene",
    role: "What physically exists",
  }),
  Object.freeze({
    id: "pattern",
    luxon: "Pattern / typical layouts",
    role: "Boundaries and clearances",
  }),
  Object.freeze({
    id: "interface",
    luxon: "ONM · terminations · OSM bind",
    role: "How neighbors connect",
  }),
  Object.freeze({
    id: "constraint",
    luxon: "Pattern green · tolerances · RCD gates",
    role: "What limits or enables composition",
  }),
  Object.freeze({
    id: "behavior",
    luxon: "Promote Formless · Suggested next",
    role: "How the arrangement adapts",
  }),
  Object.freeze({
    id: "intent",
    luxon: "Design Intent / RCD",
    role: "Why the element exists",
  }),
  Object.freeze({
    id: "command",
    luxon: "Platform Command clearance · reuse",
    role: "How the arrangement improves outcomes",
  }),
]);

/** One-line map of FFF layers → Luxon surfaces (Help / doctrine details). */
export const FFF_LUXON_LAYERS_FACE =
  "Read FFF through AEP AI: Geometry → Pattern → ONM/OSM → gates → runtime next → Design Intent → Platform Command. Same climb — not a twin stack.";

/**
 * Sealed: FFF are physical items. Files are evidence carriers only —
 * never a document taxonomy, never "Fix = PDF". Guard: paperwork must not
 * leak into summarizeFormedFormlessStreams (Fix stays fittings / RCD²).
 * No naming convention required.
 */
export const FFF_ARTEFACT_ONTOLOGY_FACE =
  "FFF = physical items: Form (object) · Formless (area/surface path) · Fix (fittings). Files are evidence only — Form evidence (.step/.ifc/3D → STEP library) · Formless evidence (CAD sections · details · standards → Pattern/ONM) · Fix evidence (approvals · BOQ · POs → RCD/Withdraw/Procurement). Never a document taxonomy; Fix fittings ≠ paperwork.";

/** Sealed traceability — physical items first; files carry evidence. */
export const FFF_ARTEFACT_TRACE_LINE =
  "Every physical FFF item is traceable: Form defines the object, Formless develops the path, Fix places the fitting. Files carry evidence — no naming convention required; deposit context and publish minting carry project / bid / version.";

/**
 * Sealed: FFF file tray on Platform Command gathers evidence for physical
 * Form · Formless · Fix — not a Menu twin, not a document taxonomy.
 */
export const FFF_FILE_TRAY_FACE =
  "FFF file tray on Platform Command — evidence for physical Form · Formless · Fix items (not a document taxonomy). Same board; not a Menu twin. Empty is honest.";

/**
 * Sealed tray rules — physical WIP first; files open the panels that clear it.
 * Highlight follows top FFF WIP (Do this #1); evidence-only counts; never
 * Menu drawer; never invent rows/ratios; never "Fix = PDF".
 */
export const FFF_FILE_TRAY_BRIDGE =
  "Tray rules: highlight follows the top FFF WIP row (Do this #1) for physical Form / Formless / Fix. Counts are evidence-only from Production streams; unknown = not available, never zero. Files open the panels that clear those physical items — never a Menu drawer, never invented rows or ratios, never Fix = PDF.";

/**
 * FFF depth stages — how deep Form · Formless · Fix work is on this bid.
 * Not a sixth SOS rung, not a fourth modality, not a twin climb.
 * The three modalities stay the grammar; these stages are depth of that work.
 */
export const FFF_DEPTH_STAGES = Object.freeze([
  Object.freeze({
    id: "feed",
    n: 1,
    short: "Feed",
    label: "Feed",
    role: "Ingest, sort, and mint types into the parts bank",
  }),
  Object.freeze({
    id: "formations",
    n: 2,
    short: "Formations",
    label: "Formations",
    role: "Form · Formless · Fix take shape as physical families",
  }),
  Object.freeze({
    id: "detail",
    n: 3,
    short: "Detail",
    label: "Detail",
    role: "Engineered / as-built — operations can produce",
  }),
]);

/** Short chrome face — One Move rail / Help strip. */
export const FFF_DEPTH_STAGES_FACE =
  "FFF depths: Feed (ingest / sort / mint) · Formations (the three take shape) · Detail (engineered / as-built — operations produce). Same climb, different progressions — not a linear lock. That's the end when Detail is honest — not a sixth SOS rung.";

/**
 * Depths are lanes issues travel — not a 1→2→3 lock that constipates the board.
 * One Do this #1 still ranks the click. Never invent green.
 */
export const FFF_DEPTH_UNLOCK_FACE =
  "Feed · Formations · Detail are depths, not a linear lock. Issues progress through FFF on different paths — leftover Process does not re-lock; authored Promote can unlock Formations (pre-Detail). One Do this #1 still owns the click. We never invent green.";

/**
 * Why the unlock exists — construction constipation, dissolved by this runtime.
 * Not a fourth depth, not a twin GPS, not invented green.
 */
export const CONSTRUCTION_UNLOCK_FACE =
  "Construction is dissolving constipation. AEP AI unlocks issues through Feed · Formations · Detail on different paths so the job is not one lock-step file. Leftover Process does not re-lock; authored Promote unlocks Formations while Feed mint can continue. One Do this #1 still owns the click. We never invent green.";

/** Full seal — Help / handbook. Detail, not a verb dump. */
export const FFF_DEPTH_STAGES_ONE_LINER =
  "FFF work has three depths on the same Platform Command climb — not a twin SOS and not a fourth modality. They are not a linear lock: issues progress through Feed · Formations · Detail on different paths. Feed is ingest and Process: the runtime sorts CAD / BOQ into the parts bank (filenames stay; empty types are honest). Formations is when Form · Formless · Fix take physical shape — library mint, authored Promote / classify, Fix lane present, Pattern deciding Form vs Formless. Authored Promote identifies Formations already (pre-Detail) — Loop Monitor, not Platform Command. Detail is the engineered / as-built depth — Fix placement / readiness, ONM bind, OSM interface into the three, Withdraw Approve — so operations can fully produce and execute. When Detail is honest, that is the end of this climb (rich as-built — BOQ basis + tagged scoping + procurement; not geometry-only). Optimization (compound / reuse) is not the next lifecycle phase. Live cadence names the active depth; grey waits on upstream evidence; we never invent green.";

export const FFF_DEPTH_STAGES_BRIDGE =
  "Depths sit across Form · Formless · Fix — they do not replace the grammar or the SOS ladder. Not a linear lock: leftover Process does not re-lock Feed; authored Promote unlocks Formations (pre-Detail) — Loop Monitor, not Platform Command. One Do this #1 still owns the click. Detail engineered is the end — rich as-built, not geometry-only; not a fourth stage. Zones are depth disclosure on Platform Command, not a Menu twin or second dashboard.";

/**
 * FFF gravity — each F is an attractor whose vacuum power is its named open
 * wants (FFF_GRAVITY.md). Counts, never a percent; readings, never a
 * classifier; rides existing rails (tray · climb note · path · chat).
 */
export const FFF_GRAVITY_ONE_LINER =
  "Each F — Form (object production), Formless (area/surface path that wraps around Forms), Fix (placement fittings) — is an attractor: its vacuum power is the set of named open wants it broadcasts, counted per F with one first move each — never a percent. Evidence that satisfies a want lowers the pull; the board gets visibly lighter. Gravity is read from committed evidence only (module library, RCD², scope matrix) — it never classifies a file into an F, never adds a fourth modality or a sixth SOS rung, and never opens a new dashboard: it rides the FFF tray, the climb note, the path ahead, and chat.";

export const FFF_GRAVITY_FACE =
  "FFF gravity: every F pulls what it lacks — named wants, counted, with a first move. Fill a want, the pull drops. Readings, never approvals; counts, never a percent.";

/**
 * See-Decide — last look on the Open mint, same Decision Space ledger
 * (SEE_DECIDE.md). Seed from an unmatched pick is a write on the See door;
 * Accept stays on the list door. The mesh accommodates only the undecided.
 */
export const SEE_DECIDE_ONE_LINER =
  "See-Decide: xeokit is the last look on the Open mint, not a last gate after Decision Space. The canvas is the See door of the same DecisionEntry ledger — pick binds a live row; an unmatched pick may seed an existing kind with an exact id (never a guess, never a second Accept). The mesh accommodates only the undecided: the 3D design space is the live Decision Space targets the harness already captured. Seed captures in; Accept takes an object out. Validate stays on Decision Space. The mint remints only by re-pull → Process → Open. Camera remint stays parked.";

export const SEE_DECIDE_FACE =
  "See-Decide: xeokit is the last look, not a last gate. Pick binds the live Decision Space row. An unmatched pick can seed that same ledger. Accept stays on Decision Space. Never a second Accept, never an edit.";

export const SEE_DECIDE_MESH_FACE =
  "The mesh accommodates only the undecided — the 3D design space is what the harness already captured. Seed captures in. Accept takes it out. Never an edit.";

/** Founder grammar refinement 2026-08-27 — a reading, never a classifier. */
export const FFF_CARDINALITY_READING_FACE =
  "All three Fs contain parts. Fix is usually exactly one part — a family with more than one part is technically a Form; Form and Formless are assemblies of parts, Formless the assembly without form. The platform applies this as a READING: a one-part Form/Formless family paints fix-affine and mints a confirm-or-reclassify want. Authored dfma_modality always wins; the machine never rewrites a modality.";

/**
 * Honest Quiet / as-built — the final drawing is rich.
 * BOQ is the projection on that drawing, not the SOS root (SPINE_OF_SPINE).
 */
export const AS_BUILT_RICH_FACE =
  "As-built is the final drawing — rich, not thin. It must have a final BOQ basis and tagged scoping (scope_matrix / coverage). If there is a BOQ, there is procurement (Purchase Orders / Vendor Links). BOQ stays a projection — not the SOS root. Geometry-only is still Detail.";

/**
 * Procurement tip on the rich as-built — BOQ implies buy.
 * Not a fourth stage, not BOQ-first SOS, not invented PO counts.
 */
export const AS_BUILT_PROCUREMENT_FACE =
  "Final as-built is the procurement tip: if there is a BOQ, there is procurement. Buy against the rich drawing (final BOQ basis + tagged scoping) — Purchase Orders / Vendor Links. Not a fourth stage. Quantities do not define the production sequence.";

/**
 * As-built may begin provisional — RCD² is a PM update that thickens Fix,
 * not a gate the record owes first. Register reads committed evidence only.
 */
export const AS_BUILT_PROVISIONAL_FACE =
  "As-built may begin provisional — the register reads committed evidence already landed (approved deliverables · confirmed POs · current drawings). RCD² is not owed first; RCD² thickens Fix. Rich as-built stays the only Quiet.";

/**
 * Thicken guard — the register re-reads when committed human evidence lands.
 * Never a background writer, never auto-Approve, never Quiet on provisional.
 */
export const AS_BUILT_THICKEN_LINE =
  "Thicken = committed human evidence lands (RCD² · OSM bind · PO confirm · new revision) and the register re-reads. Never a background writer, never auto-Approve, never Quiet on a provisional register. Streams update the look; Process updates the files.";

/**
 * Maturity is measurable because as-builts are state updates — but only as
 * honest coverage facts. Rich stays the human judgment (AS_BUILT_RICH_FACE);
 * the gaps list names what that judgment still lacks.
 */
export const AS_BUILT_MATURITY_LINE =
  "As-built maturity = named coverage facts, never a percent: n of m deliverables approved · POs confirmed · drawings current, plus RCD² site rows and OSM binds as counts. The gaps list names what rich still needs (final BOQ basis · tagged scoping · procurement tip · thickeners) — the co-pilot proposes the next evidence; humans land it and the register re-reads.";

/**
 * Brand-free hand-over — branded tools are employee instruments, never
 * product dependencies. Honest edges: the runtime mints STEP + CSV +
 * envelope-DXF cut-list blanks (default STEP is the parametric envelope;
 * OCC B-rep is droplet-gated; blanks are never tool-paths). Authored
 * DWG/DXF still come from people — DWG is never minted. Schedule stays
 * sequence outputs — never a Gantt. (2026-08-24: "not a planning API"
 * retired — GET /v1/planning/fleet is a live-read join; the seal is
 * never a Gantt / calendar / write API.)
 */
export const NEUTRAL_ARTIFACT_FACE =
  "Hand-over is open files the runtime mints — STEP + CSV + envelope-DXF blanks (viewer gets IFC placeholder / GLB). Authored DWG/DXF come from people and are lifecycle-managed here. No brand seat is needed to open a deliverable. Schedule = Issue / Production Command outcomes + sequence CSVs — not a Gantt, not a planning calendar, not a write API.";

/** A3 (2026-10-21) — the issued pack's schematic draws only written, cited, validated numbers. */
export const DIMENSIONED_HANDOFF_FACE =
  "An issued scoped pack carries a schematic (SVG + DXF) drawn only from its validated rows: every number is a scheduled value with its unit and a cited cell; unread stays unread — no line, no number; labelled SCHEMATIC — NOT FOR CONSTRUCTION; frozen with the pack.";

/**
 * Decide-loop tabs express FFF depth stages — not a twin SOS, not a fourth depth.
 * Bring in = Feed · Understand = Formations · Issue = Detail (the end).
 * Decide is the human gate. Help is the map. Yellow What's next is the GPS.
 */
export const STAGING_AREAS_FACE =
  "Stage tabs = Feed · Formations · Detail (OE staged directions). Bring in = Feed. Understand = Formations. Issue = Detail (the end). Decide is the human gate — not a fourth depth. Help is the map. Yellow What's next is the GPS.";
/* Colour cadence (same hues as the tabs): STAGING_COLOR_FACE in spine_stage_colors.js */

/** Full seal — Help / handbook / Chat. */
export const STAGING_AREAS_ONE_LINER =
  "The four decide-loop tabs steer the bid by expressing the sealed FFF depths (Feed · Formations · Detail) — OE's staged directions to FIT — not a twin SOS and not a fourth modality. Bring in is Feed: Upload → Process → Open (filenames stay; leftover Process after Open does not re-lock). Understand is Formations: STEP types or authored Promote → Pattern / Loop Monitor (Form · Formless · Fix take shape); canvas preview is not types; Docs/BOQ support, they are not the climb; Promote does not open Platform Command. Decide is Accept / Reject / Defer after types exist — a human gate, not a depth and not Approve. Issue · Platform Command is Detail: FFF WIP, ONM bind, Outputs (look) vs Withdraw (release); when Detail is honest, that is the rich as-built → procurement lanes — that is the end. Help & AI explains the tabs; first-run is a sibling tour. Stage tabs are a guide — not a lock. Issues progress through FFF on different paths. Yellow What's next is the only GPS. SOS rungs are not these four digits. CPC leftover is not a stage.";

export const STAGING_AREAS_BRIDGE =
  "Do not invent a fourth depth for Decide or Help. Do not teach the four tabs as a second SOS. ONM bind is Detail (Issue) even when the ONM panel sits under Understand in Menu. One Do this #1 still owns the click. Leftover Process after Open does not re-lock Feed.";

/**
 * Stage colour / tab gears the question *category* while doing cadence.
 * Not a script, not a question bank, not a second GPS.
 */
export const STAGING_QUESTION_FACE =
  "Stages gear the question category while doing cadence — not a second GPS. Feed = ingest. Formations = shape. Decide = gate. Detail = clearance. Help = which stage. Yellow What's next still owns the click.";

export const STAGING_QUESTION_BRIDGE =
  "Wrong-category questions waste the beat: SKU / Approve at Feed, mint types at Decide, Outputs-as-Withdraw at Detail. Pocket six questions stay hygiene (when muddy). Stage ask is cadence. Do not invent a question bank or a sixth SOS rung.";

/**
 * Arrivals tray — one intake with per-file destination proposals; public
 * files quarantine. Files are evidence, never a document taxonomy.
 */
export const ARRIVALS_TRAY_FACE =
  "Every arriving file carries a PROPOSED storage lane (the five sealed _uploads families) the operator can override per file — propose, sweep, Accept; never a folder taxonomy, never a rename. Public submissions land in quarantine: an MDCC operator Accepts or dismisses, and Accept moves a file to the accepted tray — it never enters a bid by itself.";

export const ARRIVALS_TRAY_BRIDGE =
  "Do not turn storage lanes into a document taxonomy (FFF artefacts stay evidence). Chat cannot ingest. The gateway direct transfer is an optimization, never a wall — any failure falls back to the browser pull. Quarantine decisions are audited; silence is not consent and nothing public goes live silently.";

/**
 * Visible climb — the co-pilot's path is a painted itinerary, not a black box.
 * The ranked plan already exists; painting it is honesty, not a new engine.
 */
export const VISIBLE_CLIMB_FACE =
  "The co-pilot's path is painted, not secret: PATH AHEAD shows the next planned steps (title · depth · which gate they hit) so humans can react and correct as it climbs. It is a map, advisory, and repaints on every evidence re-read — never a promise. Yellow What's next keeps the click; gates stay human.";

export const VISIBLE_CLIMB_BRIDGE =
  "Do not merge the two brains (Chat looks; yellow drives). Do not invent future autonomous-loop tools the engine has not ranked. Do not turn the itinerary into a cadence dashboard or a second GPS. A human diverging from the map is a counted friction signal (aggregate), never a scolding.";

/**
 * Resolution-seeking climb — same three stages, not a twin object.
 * OpenClaw re-reads evidence; the Ask is deterministic from Do this #1.
 * Approve stays human and thin: last stamp when Detail is quiet.
 */
export const RESOLUTION_LANE_FACE =
  "Resolution lanes = Feed · Formations · Detail. Do this #1 carries one Ask. Approve is the last human stamp when Detail is quiet — not a fourth lane and not a dump of the climb.";

export const RESOLUTION_LANE_ONE_LINER =
  "The runtime flags the next unresolved face among Feed · Formations · Detail (issues unlock on different paths) and asks the thinnest question that clears it. Feed asks ingest / mint. Formations asks shape (Pattern / classify / Fix lane). Detail asks clearance (placement / bind / OSM). One Do this #1 still ranks the click — not a linear lock that waits for every Feed item. Approve stays human and thin: it appears as Do this #1 only after those lanes are quiet — silence is not consent, we never invent green. Not a question bank, not a sixth SOS rung, not a twin climb. Yellow What's next still owns the click. OpenClaw re-reads evidence; the Ask is deterministic from the Shared problem board.";

export const RESOLUTION_LANE_BRIDGE =
  "Do not invent a Resolution dashboard or a fourth depth. How: remains the pathway. Ask: is the seeking question for the same Do this #1. Later-stage Approve rows wait — they do not jump the queue.";

/**
 * Uplifted orientation — the commit arc, sealed: one climb, one GPS,
 * leftover names do not steal the path. Chrome stays dense; faces agree.
 */
export const ORIENTATION_UPLIFT_FACE =
  "Uplifted orientation: one climb, one GPS. Tabs = Feed · Formations · Detail (ingest / shape / gate / clearance). Yellow What's next owns the click. Leftover names do not steal the path. First-run is a sibling tour.";

export const ORIENTATION_UPLIFT_BRIDGE =
  "Chrome stays dense — tabs · Menu · strip · dock · Help must agree, not multiply amber. Tip Slip quiets maps when GPS already points. Leftover CPC / leftover Process / leftover Governance are not the climb. Do not invent a second GPS, a fourth depth, or a sixth SOS rung.";

/** Optimization face — inherent DFMA compression (min M_t / reuse when published). */
export const FORMED_FORMLESS_OPT_FACE =
  "Optimization: fewer STEP Form files (compound families) · reuse I_s/M_t when published — never invent a ratio.";

/**
 * Honesty face — geometry/heuristic labels are fallback until authored modality
 * (Promote Formless / library approve) lands. Not Pattern optimization.
 */
export const FORMED_FORMLESS_HEURISTIC_FACE =
  "Modality labels: authored (Promote / library) wins; else geometry heuristic — not a Pattern optimization decision.";

/**
 * Climb honesty — ops often want a name→FFF dictionary (wall panel / ceiling /
 * column). Human names help labels; they do not invent modality. Real climb =
 * Process mint → authored (Promote Formless / library) → else geometry; Fix via
 * RCD². Complements FFF_ARTEFACT_TRACE_LINE (no naming convention required).
 */
export const FFF_NAME_VS_MODALITY_FACE =
  "Intentional part names (wall panel, ceiling system, column) help humans — they do not invent Form · Formless · Fix. No name→FFF dictionary. Process mints rows; authored modality (Promote Formless / library) wins; else geometry heuristic; Fix via RCD².";

/**
 * Final Clarity — Opportunity Engineering is the employee-handbook spine.
 * Not a fourth FFF depth, not SOS ⑥, not a renamed Platform Command.
 */
export const FINAL_CLARITY_NAME = "Final Clarity";

export const FINAL_CLARITY_FACE =
  "Final Clarity — OE is the handbook spine: allied Detail to FIT.";

/**
 * OE chrome — short. Full seal is OPPORTUNITY_ENGINEERING_ONE_LINER.
 */
export const OPPORTUNITY_ENGINEERING_FACE =
  "OE = allied framework: Detail in staged directions to FIT. Form = offsite · Formless = boundaries · Fix = placement. RCD (code · scope · intent) constrains — trade walls don't.";

/**
 * Chat OE Co-Pilot is the allied voice on the whole kernel map —
 * not a hop after Detail, not a slice of FFF only.
 */
export const OE_COPILOT_ALL_FACE =
  "OE Co-Pilot helps on all of the kernel — RCD¹ bid / RCD² PM updates, Feed · Formations · Detail (depths, not a linear lock), rich as-built → procurement lanes. Look vs drive. Not a slice after Detail.";

/**
 * OE seal — Help / handbook. Opportunity = optimize across FFF for offsite.
 */
export const OPPORTUNITY_ENGINEERING_ONE_LINER =
  "Opportunity Engineering is the allied-engineering framework and employee-handbook spine (Final Clarity). It develops Detail in multiple staged directions (Feed → Formations → Detail) until FIT of Form · Formless · Fix. The opportunity is optimization across FFF by what can be produced offsite: Form = offsite production · Formless = conforms to boundaries · Fix = placement only. OE abstracts component behavior of all parts — Structural / ID / MEP demarcation is not the split; building code, scope, and intent (RCD) are the constraints. RCD keeps ingesting (agile submission). DFMA is the discipline. R-PEOP is the UX runtime powered by OpenClaw (OpenClaw is the gateway — R-PEOP is not OpenClaw). RDFMAOT is a noun. PBDB is commercial. CPC is retired as a taught stage. PPA is not the climb — planner API at most. Platform Command watches — not renamed.";

/** CPC leftover surface — not an OE stage. */
export const CPC_RETIRED_FACE =
  "CPC is retired as a taught stage — it was stream extraction, not prototype of Form. Clear FFF WIP on Platform Command. Leftover sprint API is not the climb.";

/** Loop Monitor / ribbon phase strip — leftover labels, not the climb. */
export const LOOP_PHASE_LEFTOVER_FACE =
  "CPC and PPA on this strip are leftover loop labels — not the climb. Clear FFF WIP on Platform Command.";

/**
 * Sealed noun: Platform Command (Issue → Manufacturing · SOS ⑤) IS the Shared problem board
 * = problem-solving dashboard = command centre. Everything points down here.
 * That board triggers CPU compute today. CER GPU is a separately deployed,
 * commercially activated optimization path; it is not auto-unlocked by UI.
 */
export const PLATFORM_COMMAND_ONE_LINER =
  "Everything points down to Platform Command — the Shared problem board = problem-solving dashboard = command centre (mission-oriented outcome board). That board triggers CPU compute today (Suggested next, publish scoring, pathways). CER GPU optimization is separate and only available when ops deploys and commercially activates that sidecar; the portal does not auto-unlock it. Runtime clears open problems (blockers, waits, Form · Formless · Fix). Not agent scorecards. Approve stays in-panel.";

/** Short chrome face (panel head / hub). */
export const PLATFORM_COMMAND_DASH_FACE =
  "Command centre — FFF WIP face. All work points here. Form · Formless · Fix inchoateness is the real climb; layers clear it. CPU today; GPU speeds when paid. Not agent scorecards.";

/**
 * FFF WIP cadence — primary face of Platform Command (upgrade, not a sixth rung).
 * Real climb = inchoateness of Form · Formless · Fix; Loop/ONM/RCD/Data clear it.
 */
export const PLATFORM_COMMAND_FFF_WIP_FACE =
  "Real climb = FFF WIP on Platform Command: Form · Formless · Fix inchoateness (unclassified · Fix absent/unready · OSM unbound). Loop / ONM / RCD / Data clear that WIP — they are not a twin climb. When Detail is engineered (rich as-built), operations produce — that is the end. Optimization (fewer Form files / reuse) is not the next lifecycle phase.";

/**
 * Sealed FFF WIP CTA labels — one cadence on every climb exit (chat, coach,
 * notifications, ⌘K, next-steps, layer panels). Quiet streams may fall back
 * to plain Open Platform Command; the WIP wording itself must not drift.
 */
export const FFF_WIP_DO_THIS_LABEL = "Do this: Clear FFF WIP on Platform Command →";
export const FFF_WIP_CONTINUE_LABEL =
  "Continue climb — Clear FFF WIP on Platform Command →";
export const FFF_WIP_OPEN_LABEL = "Clear FFF WIP on Platform Command →";

/** How the board relates to CPU / GPU — same clearance surface, not a twin dashboard. */
export const PLATFORM_COMMAND_COMPUTE_BRIDGE =
  "Intent · scope · schedule · assemblies · parts deposit · gaps all clear on the problem-solving dashboard. CPU runs the deterministic loop with no GPU required. GPU (advance-funded) speeds the same clearance surface — not a second dashboard, not inventable meters.";

/** Sealed (EVENT_FACTORY.md F4): factory rules start machine work only; off until an admin turns one on. */
export const EVENT_FACTORY_RULES_FACE =
  "A rule moves machine work to people, never past them: no rule may approve, issue, buy, return or spend. Each rule is off until an admin turns it on for this project.";

/**
 * Sealed: Live while Platform Command is open — OpenClaw re-reads evidence;
 * clearing physical FFF WIP is the cadence; never inventable live meters.
 */
export const PLATFORM_COMMAND_LIVE_CADENCE_FACE =
  "Live while open — OpenClaw re-reads evidence (~12s). Clearing FFF WIP is the real climb across Feed · Formations · Detail; quiet means Detail engineered (rich as-built) — operations can produce.";

/**
 * Strategy C — persistent dock glance into Platform Command.
 * Always-on strip above the decision strip; opens the same manufacturing
 * panel. Not a Menu twin, not a sixth SOS rung, not a second dashboard.
 * Spine Suggested next keeps the amber primary.
 */
export const PLATFORM_COMMAND_DOCK_FACE =
  "Persistent dock into Platform Command — glance + open the same command centre. Not a Menu twin, not a sixth SOS rung, not a second dashboard. Suggested next stays on spine chrome.";

/**
 * After the Shared problem board names Do this #1, spine GPS must use that
 * same climb focus — never bounce the operator back to Platform Command.
 */
export const PLATFORM_COMMAND_CLIMB_GPS_FACE =
  "Spine Suggested next = Shared problem board Do this #1 (same climb focus). Dock stays glance into the command centre — not a second GPS.";

/** Operator GPS — one yellow What's next. Map surfaces stay quiet. */
export const WHATS_NEXT_FACE =
  "Yellow What's next is the only GPS — click it. Day-one strip, dock, and waiting chip are the map, not a second tip.";

/**
 * Runtime GPS — planner + publish-tail advisor never land leftover Governance.
 * openGovernance stays Menu / founder sign-off only.
 */
export const RUNTIME_GPS_FACE =
  "Runtime GPS: yellow What's next never opens leftover Governance. Reuse → STEP library. Authored Promote → Loop Monitor (Formations, pre-Detail). Pending STEP / mystery gates / fab audit → Platform Command. Procurement → Vendor Links. Leftover EA stays on Menu.";

export const RUNTIME_GPS_BRIDGE =
  "Viewer planner and publish-tail advisor stay twins. openGovernance is leftover founder sign-off — not the day-to-day Next CTA. Menu still reaches leftover EA. Authored Promote identifies Formations — Loop Monitor, not Platform Command. Canvas preview cannot skip Feed. Do not invent a second GPS, a sixth SOS rung, or route clearance back to EA.";

/**
 * Orchestration face (not a sixth SOS rung): after Process, the board shows
 * Running · Waiting · Ready for Approve. Human Approve flips Release Gate Go.
 * Never silent / auto Go. Navigate opens Withdraw; Approve stays in-panel.
 */
export const READY_FOR_APPROVE_ONE_LINER =
  "Orchestration face: Upload & Process run compute; Platform Command shows Running · Waiting · Ready for Approve when an openable snapshot exists and human clearance is still owed (deliverables or gate not Go). You Approve in Withdraw — silence ≠ consent; never auto-flip Release Gate to Go.";

/** Short chrome face (hub / Suggested next / board row). */
export const READY_FOR_APPROVE_FACE =
  "Ready for Approve — you still Approve (never silent Go)";

/** Hygiene — navigate-class only; Approve stays human (RUNTIME_AUTONOMY). */
export const READY_FOR_APPROVE_BRIDGE =
  "Ready for Approve is navigate to Withdraw / Platform Command — never auto-click Approve, Pattern green, or Release Gate Go. Same sealed autonomy: steer the surface; humans confirm gates.";

/** Hygiene: none of the three is a skip-Pattern lane or a sixth rung. */
export const FORMED_FORMLESS_BRIDGE =
  "Design Intent (RCD) is the baseline. Pre-engineered assemblies ship as three DFMA modalities — Form, Formless, Fix — not three products. Pattern decides Form vs Formless to improve certainty of dimensions and tolerances: Form = object production (STEP atoms → ONM → compound ASS; optimize fewer Form files); Formless = standard assemblies that apply to an area/surface and spread the construction path (CAD) while uncertainty remains; Fix = fix-only assemblies, usually fittings (FIT · RCD² placement). Same SOS ladder for intentional ID + MEP fit-out on current building envelopes; structural members stay outside Interior DFMA SOS. None skips Pattern green; Fix never greenwashes blank RCD² rows.";

/**
 * OSM — Owner Supplied Material. Not a fourth modality.
 * Customer/owner buys the item; Luxon interfaces it into Form · Formless · Fix.
 * Commercial lens: sourcing_class=osm (see COMMERCIAL_SUBMISSION_SPEC).
 */
export const OSM_ONE_LINER =
  "OSM = Owner Supplied Material — the customer buys the item; we interface it properly into Form · Formless · Fix assemblies. Not a fourth modality.";

export const OSM_BRIDGE =
  "OSM is simple: owner/customer-furnished items that still must sit correctly in the pre-engineered assembly set (Form · Formless · Fix). Commercial sourcing class osm — priced for install/handling or excluded from contractor supply. Not a sixth SOS rung, not a fourth DFMA modality, not the vendor catalog.";

/**
 * Upstream-only ladder for first teaching (RCD¹ + ① + ②). No ★ / ③–⑤.
 * @returns {string}
 */
export function formatSosUpstreamLadder() {
  return (
    "RCD¹ — project baseline (tabular + snapshots) before inventing families.\n" +
    `1. ${SOS_LADDER[0].label} — ${SOS_LADDER[0].short}\n` +
    `2. ${SOS_LADDER[1].label} — ${SOS_LADDER[1].short}\n` +
    "Stop here until pattern family is green. FFF gravity pulls what each F lacks. ONM stays silent unless a family is owed."
  );
}

/**
 * @returns {string} Full numbered ladder (ONM between ② and ③) — gated reference.
 */
export function formatSosLadder() {
  const lines = [];
  SOS_LADDER.forEach((s, i) => {
    lines.push(`${i + 1}. ${s.label} — ${s.short}`);
    if (s.id === "pattern_family") {
      lines.push(`   ★ Aggregation plan / ONM (②→③) — ${ONM_ONE_LINER}`);
      lines.push(`   · Form · Formless · Fix — ${FORMED_FORMLESS_ONE_LINER}`);
    }
  });
  return lines.join("\n");
}

/**
 * True when SOS ① parts and ② pattern_family are both pass (not na/warn/fail).
 * Used to unlock ONM / compound / production as primary Next.
 * @param {{ rungs?: Record<string, {status?: string, value?: string}> }|null|undefined} sosLadder
 * @returns {boolean}
 */
export function isSosPatternGreen(sosLadder) {
  const rungs = sosLadder && typeof sosLadder === "object" ? sosLadder.rungs : null;
  if (!rungs || typeof rungs !== "object") return false;
  const parts = rungs.parts;
  const pattern = rungs.pattern_family;
  const ok = (row) => {
    if (!row || typeof row !== "object") return false;
    const st = String(row.status || "").trim().toLowerCase();
    const val = String(row.value || "").trim().toLowerCase();
    return st === "pass" && val !== "na";
  };
  return ok(parts) && ok(pattern);
}

/**
 * Pure: parse SOS ASG signal from transformer_readiness rows.
 * @param {Array<{gate?: string, metric?: string, value?: string, status?: string, notes?: string}>|null|undefined} rows
 * @returns {{
 *   status: string,
 *   rungsPass: number|null,
 *   rungsTotal: number|null,
 *   passCountLabel: string,
 *   notes: string,
 *   onmBridge: {value: string, notes: string}|null,
 *   finishKinds: {value: string, kinds: string[], notes: string}|null,
 *   rungs: Record<string, {status: string, value: string, notes: string}>,
 * }}
 */
export function extractSosFromReadinessRows(rows) {
  const out = {
    status: "unknown",
    rungsPass: null,
    rungsTotal: null,
    passCountLabel: "—",
    notes: "",
    onmBridge: null,
    finishKinds: null,
    rungs: /** @type {Record<string, {status: string, value: string, notes: string}>} */ ({}),
  };
  if (!Array.isArray(rows)) return out;
  const rungMetrics = {
    sos_parts_status: "parts",
    sos_pattern_family_status: "pattern_family",
    sos_compound_step_status: "compound_step",
    sos_rcd_site_instances_status: "rcd_site_instances",
    sos_production_status: "production",
  };
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    if (String(r.gate || "").trim() !== "sos") continue;
    const metric = String(r.metric || "").trim();
    const status = String(r.status || "").trim().toLowerCase() || "unknown";
    const value = String(r.value || "").trim();
    const notes = String(r.notes || "").trim();
    if (metric === "sos_ladder_status") {
      out.status = status === "pass" && value === "na" ? "na" : status || value || "unknown";
      out.notes = notes;
    } else if (metric === "sos_rungs_pass_count") {
      out.passCountLabel = value || "—";
      const m = /^(\d+)\s*\/\s*(\d+)$/.exec(value);
      if (m) {
        out.rungsPass = Number(m[1]);
        out.rungsTotal = Number(m[2]);
      }
    } else if (metric === "sos_onm_bridge") {
      out.onmBridge = { value: value || "named", notes };
    } else if (metric === "sos_finish_kinds") {
      const kinds =
        value && value !== "named"
          ? value.split("|").map((k) => k.trim()).filter(Boolean)
          : [];
      out.finishKinds = { value: value || "named", kinds, notes };
    } else if (rungMetrics[metric]) {
      out.rungs[rungMetrics[metric]] = { status, value, notes };
    }
  }
  return out;
}
