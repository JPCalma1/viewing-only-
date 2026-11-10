/**
 * Offline product guide. Same question, same answer. No DOM and no fetch.
 * @typedef {object} ProductHelpHit
 * @property {boolean} matched
 * @property {string} [id]
 * @property {string} [title]
 * @property {string} [answer]
 */

import { tr, trHtml } from "./i18n.js";
import { DOCTOR_TOPICS } from "./product_help_doctors.js";
import {
  degradedKbTip as buildDegradedKbTip,
  degradedReply as buildDegradedReply,
  disconnectedGuidance,
  greetingReply,
  isGreeting as matchesGreeting,
  offlineReply as buildOfflineReply,
} from "./product_help_offline.js";
import { DECIDE_HELP_KEYWORDS, DECIDE_HELP_ANSWER } from "./decision_explain.js";
import {
  SOS_UPSTREAM_ONE_LINER,
  ONM_BRIDGE,
  FINISH_KINDS_BRIDGE,
  FORMED_FORMLESS_ONE_LINER,
  FORMED_FORMLESS_BRIDGE,
  FFF_GRAMMAR_ONE_LINER,
  FFF_LUXON_LAYERS_FACE,
  FFF_DEPTH_STAGES_ONE_LINER,
  FFF_DEPTH_STAGES_FACE,
  CONSTRUCTION_UNLOCK_FACE,
  RCD_BID_PM_FACE,
  AS_BUILT_RICH_FACE,
  FFF_NAME_VS_MODALITY_FACE,
  CPC_RETIRED_FACE,
  FOUNDER_NORTH_STAR,
  FOUNDER_COMMAND_CLOSED_LOOP,
  FOUNDER_USE_CASE_FACE,
  FOUNDER_CATEGORY_DISRUPTION,
  FOUNDER_CATEGORY_DISRUPTION_FACE,
  CONTINUOUS_RUNTIME_ASPIRATION_ONE_LINER,
  GPU_OPTIMIZATION_ADVANCE_ONE_LINER,
  GPU_OPTIMIZATION_ADVANCE_BRIDGE,
  PREMIUM_LLM_POWER_ONE_LINER,
  PREMIUM_LLM_POWER_BRIDGE,
  PARTS_BANK_DEPOSIT_ONE_LINER,
  PARTS_BANK_DEPOSIT_BRIDGE,
  INGEST_CONTRACT_ONE_LINER,
  INGEST_CONTRACT_ONE_LINER_DWG_LIVE,
  INGEST_DEFECT_VS_GATE_FACE,
  INGEST_DEFECT_VS_GATE_FACE_DWG_LIVE,
  ODOO_OUTSIDE_ONE_LINER,
  OUTPUT_DRAWER_WIRED_ONE_LINER,
  WFH_RUNTIME_ONE_LINER,
  OSM_ONE_LINER,
  OSM_BRIDGE,
  PLATFORM_COMMAND_ONE_LINER,
  PLATFORM_COMMAND_COMPUTE_BRIDGE,
  formatSosUpstreamLadder,
  formatSosLadder,
} from "./sos_doctrine.js";
import { formatSosMenuMap } from "./sos_menu_map.js";
import {
  FORMLESS_SPATIAL_ONE_LINER,
  FORMLESS_SPATIAL_HYGIENE,
} from "./formless_spatial_aid.js";
import {
  SHAREPOINT_HELP_TITLE,
  SHAREPOINT_HELP_KEYWORDS,
  SHAREPOINT_HELP_ANSWER,
  pickBestHelpTopic,
} from "./sharepoint_operator_face.js";
import { FFF_DEPTH_COLOR_FACE } from "./fff_depth_stages.js";
import { formatStageAreasHelp } from "./spine_stage_areas.js";
import { API_TAP_POINTS_HELP } from "./product_help_api_faces.js";
import { GENERATION_STAGING_HELP } from "./product_help_generation.js";
import { FORMATIONS_PROMOTE_HELP } from "./product_help_formations.js";
import { OE_HELP } from "./product_help_oe.js";
import { OC_HELP } from "./product_help_oc.js";
import { ORG_CLIMB_TALK_HELP } from "./org_climb_talk.js";
import { INVITE_ORG_HELP } from "./invite_other_org.js";
import { LIVE_BOARD_HELP } from "./live_board_help.js";

/**
 * Curated usage topics, highest-level first (ties on equal keyword hits resolve
 * to the earlier entry). Answers reference the actual control names so the
 * guidance is precise in both the classic toolbar and the spine command bar.
 * @type {ReadonlyArray<ProductHelpTopic>}
 */
export const PRODUCT_HELP_TOPICS = Object.freeze([
  {
    id: "use_case",
    title: "What this platform is for (use case)",
    keywords: [
      "use case",
      "what is this for",
      "what is this platform",
      // Field 2026-08-27: testers type it loose and it hit the (down) paid
      // LLM — identity must always answer locally, EN and Taglish.
      "what this platform", "what s platform", "whats platform",
      "what platform is this", "about this platform",
      "what is luxon", "what is mdcc",
      "ano ang platform", "ano itong platform", "ano ang luxon",
      "why this platform",
      "purpose",
      "founder",
      "north star",
      "client promise",
      "marketer",
      "closed loop",
      "command centre",
      "command center",
      "problem solving dashboard",
      "problem-solving dashboard",
      "intent scope schedule",
      "pre-engineered",
      "wfh back office",
      "autocad",
      "solidworks",
      "primavera",
      "powerbi",
      "power bi",
      "disrupt",
      "category disruption",
      "sos dfma llm",
      "platform command",
      "issue manufacturing",
      "manufacturing panel",
    ],
    answer:
      FOUNDER_USE_CASE_FACE +
      "\n\n" +
      FOUNDER_NORTH_STAR +
      "\n\n" +
      FOUNDER_COMMAND_CLOSED_LOOP +
      "\n\n" +
      WFH_RUNTIME_ONE_LINER +
      "\n\n" +
      FOUNDER_CATEGORY_DISRUPTION_FACE +
      "\n\n" +
      FOUNDER_CATEGORY_DISRUPTION +
      "\n\n" +
      "Where you click day to day: Issue · Platform Command (Menu → Platform Command · SOS ⑤).\n" +
      PLATFORM_COMMAND_ONE_LINER +
      "\n\n" +
      PLATFORM_COMMAND_COMPUTE_BRIDGE +
      "\n\n" +
      "Map: Intent → Design Intent / RCD · Scope → STEP library · Schedule → Issue outcomes on the board · " +
      "Assemblies → Offsite Components on Form · Formless · Fix (Structural · MEP · ID; foundation/civil on site) · " +
      "OSM (owner-bought items) interfaces into those three · WFH (runtime-powered) → clear open problems; you Approve.\n\n" +
      CONTINUOUS_RUNTIME_ASPIRATION_ONE_LINER +
      "\n\n" +
      GPU_OPTIMIZATION_ADVANCE_ONE_LINER +
      "\n\n" +
      PREMIUM_LLM_POWER_ONE_LINER +
      "\n\n" +
      PARTS_BANK_DEPOSIT_ONE_LINER +
      "\n\n" +
      ODOO_OUTSIDE_ONE_LINER +
      "\n\n" +
      OUTPUT_DRAWER_WIRED_ONE_LINER,
  },
  {
    id: "parts_bank_deposit",
    title: "How to deposit the parts bank",
    keywords: [
      "deposit parts",
      "deposit parts bank",
      "how to deposit",
      "parts bank",
      "fill parts bank",
      "fill step library",
      "dump parts",
      "add parts to bank",
      "how do parts get in",
      "seed parts bank",
      "intentional kit",
      "can't process mep",
      "cannot process mep",
      "need step library",
      "step library first",
      "mep only",
      "process mep",
      "bring in mep",
    ],
    answer:
      "You do not need a STEP library file before Process. " +
      "Pack intentional ID + MEP together, then Request reprocess → Approve → Open — parts mint after that.\n\n" +
      PARTS_BANK_DEPOSIT_ONE_LINER +
      "\n\n" +
      PARTS_BANK_DEPOSIT_BRIDGE +
      "\n\n" +
      "Where you click: Understand → STEP library (see the deposit how-to on the panel). " +
      "SOS ① only greens when part_index rows carry STEP paths. Platform grammar = Offsite Components on Form · Formless · Fix — Structural · MEP · ID; foundation/civil out. Mint today: intentional ID + MEP; structural dump stays outside Interior DFMA SOS.",
  },
  {
    id: "fff_name_vs_modality",
    title: "Part names vs Form · Formless · Fix",
    keywords: [
      "name parts correctly",
      "name wall panel",
      "wall panel form",
      "ceiling system formless",
      "teach fff",
      "teach form formless",
      "name to fff",
      "name → fff",
      "naming convention form",
      "naming convention formless",
      "part names modality",
      "stp naming",
      "step naming fff",
      "identify as form",
      "identify as formless",
      "identify as fix",
    ],
    answer:
      FFF_NAME_VS_MODALITY_FACE +
      "\n\n" +
      "Climb: Bring in intentional ID + MEP kit → Request reprocess → Approve on Platform Command → Open → Pattern green → " +
      "Promote Formless (that already identifies Formations — Loop Monitor, not Platform Command) → " +
      "ONM → RCD² Fix. Platform Command is Detail. Do not invent a name dictionary.",
  },
  FORMATIONS_PROMOTE_HELP,
  {
    id: "ingest_contract",
    title: "Ingest contract (not Platform Zero)",
    keywords: [
      "platform zero",
      "ingest contract",
      "as received",
      "zero manual",
      "dwg",
      "dwg convert",
      "auto convert dwg",
      "revit",
      "sketchup",
      "rvt",
      "skp",
      "export first",
      "native ingest",
      "filenames stay",
      "preprocess",
    ],
    answer:
      INGEST_CONTRACT_ONE_LINER +
      "\n\n" +
      INGEST_CONTRACT_ONE_LINER_DWG_LIVE +
      "\n\n" +
      INGEST_DEFECT_VS_GATE_FACE +
      " " +
      INGEST_DEFECT_VS_GATE_FACE_DWG_LIVE +
      "\n\n" +
      "Where you click: Bring in → Live Bid Package (ingest honesty strip) → Request reprocess → Approve → Open. " +
      "Probe: GET /v1/ingest/capabilities (dwg_convert.live).",
  },
  API_TAP_POINTS_HELP,
  GENERATION_STAGING_HELP,
  {
    id: "continuous_runtime",
    title: "Continuous GPU / LLM director (aspiration)",
    keywords: [
      "continuous runtime",
      "gpu sidecar",
      "gpu co-eval",
      "workflow director",
      "llm as workflow director",
      "continuous gpu",
      "compute upgrade",
      "advance fee",
      "customer advance",
      "gpu optimization",
      "optimize project",
      "speed up gaps",
      "paid gpu",
      "cpu compute",
      "gpu compute",
      "compute trigger",
      "dashboard triggers",
    ],
    answer:
      PLATFORM_COMMAND_ONE_LINER +
      "\n\n" +
      PLATFORM_COMMAND_COMPUTE_BRIDGE +
      "\n\n" +
      CONTINUOUS_RUNTIME_ASPIRATION_ONE_LINER +
      "\n\n" +
      GPU_OPTIMIZATION_ADVANCE_ONE_LINER +
      "\n\n" +
      GPU_OPTIMIZATION_ADVANCE_BRIDGE +
      "\n\n" +
      PREMIUM_LLM_POWER_ONE_LINER +
      "\n\n" +
      "Depth: CONTINUOUS_RUNTIME_NORTH_STAR.md (maturity P for GPU + continuous director). " +
      "Live today: Suggested next + navigate auto-steer (RUNTIME_AUTONOMY.md) — no GPU required. " +
      "Click: Issue · Platform Command (Menu → Platform Command · SOS ⑤).",
  },
  {
    id: "premium_llm",
    title: "Premium OpenClaw / Opus power lane",
    keywords: [
      "premium llm",
      "premium client",
      "opus 5",
      "opus-5",
      "claude opus",
      "power lane",
      "orch model power",
      "openclaw opus",
      "upgrade openclaw",
      "stronger model",
    ],
    answer:
      PREMIUM_LLM_POWER_ONE_LINER +
      "\n\n" +
      PREMIUM_LLM_POWER_BRIDGE +
      "\n\n" +
      "Pairs with advance → GPU: paid compute + stronger power-lane model when commercially engaged. " +
      "Env: OPENCLAW_ORCH_MODEL_POWER (see openclaw.env.example).",
  },
  {
    id: "odoo_outside",
    title: "Odoo stays outside (ERP pack)",
    keywords: [
      "odoo",
      "odoo outside",
      "erp pack",
      "download erp",
      "external odoo",
      "live odoo",
      "push to odoo",
    ],
    answer:
      ODOO_OUTSIDE_ONE_LINER +
      "\n\n" +
      "Where you click: Purchase Orders → expand a confirmed order → Download ERP pack. " +
      "Live Push appears only when ops configured ODOO_* on the gateway.",
  },
  {
    id: "outputs_drawer",
    title: "Outputs drawer — what dual-writes today",
    keywords: [
      "outputs drawer",
      "dual write",
      "dual-write",
      "what dual-writes",
      "output drawer producers",
      "empty outputs",
    ],
    answer:
      OUTPUT_DRAWER_WIRED_ONE_LINER +
      "\n\n" +
      "Where you click: Issue → Outputs (inspect). Fab release = Deliverables → Withdraw. " +
      "See OUTPUT_DRAWER.md for producer table.",
  },
  {
    id: "pascal",
    title: "Pascal — Formless spatial sketch",
    keywords: [
      "pascal",
      "pascal editor",
      "pascalorg",
      "formless spatial",
      "sketch formless",
      "sketch formless paths",
      "formless paths in pascal",
    ],
    answer:
      FORMLESS_SPATIAL_ONE_LINER +
      "\n\n" +
      FORMLESS_SPATIAL_HYGIENE +
      "\n\n" +
      "Where you click: Loop Monitor or Platform Command → Sketch Formless paths in Pascal → (opens editor.pascal.app). " +
      "Promote Formless kits still happen in AEP AI and identify Formations (Loop Monitor, not Platform Command). Pattern green gates the CTA.",
  },
  {
    id: "workspace",
    title: SHAREPOINT_HELP_TITLE,
    keywords: SHAREPOINT_HELP_KEYWORDS,
    answer: SHAREPOINT_HELP_ANSWER,
  },
  {
    id: "osm",
    title: "OSM — Owner Supplied Material",
    keywords: [
      "osm",
      "owner supplied",
      "owner-supplied",
      "owner supplied material",
      "customer buys",
      "customer buying",
      "client supplied",
      "free issue",
      "free-issue",
      "sourcing class osm",
    ],
    answer:
      OSM_ONE_LINER +
      "\n\n" +
      OSM_BRIDGE +
      "\n\n" +
      "Where it sits: Platform Command shows OSM lines from scope_matrix (`sourcing_class=osm`); " +
      "open Data / Scope to interface them. Engineering still climbs Form · Formless · Fix under Pattern — " +
      "OSM is how that bought item plugs in (not a fourth modality).",
  },
  {
    id: "get_started",
    title: "Run the platform (Feed · Formations · Detail)",
    keywords: [
      "get started",
      "getting started",
      "how do i start",
      "how to start",
      "run the platform",
      "how does it work",
      "how do i use",
      "how to use",
      "what do i do",
      "where do i begin",
      "overview",
      "workflow",
      "decide loop",
      "uplifted orientation",
    ],
    answer:
      FOUNDER_USE_CASE_FACE +
      " Open Issue · Platform Command (Menu → Platform Command · SOS ⑤) for the command centre.\n\n" +
      "AEP AI runs one climb as Feed · Formations · Detail — issues unlock on different paths, not one lock-step file:\n" +
      "Bring in = Feed (ingest) — Pull → Request reprocess → Approve → Open. Ask: in? dry running? Approve? Open?\n" +
      "Understand = Formations (shape) — STEP types or authored Promote → Pattern / Loop Monitor. Canvas preview is not types. Docs are not the climb. Promote does not open Platform Command.\n" +
      "Decide = human gate — Accept / Reject / Defer after types. Not Approve.\n" +
      "Issue = Detail (clearance) — Platform Command FFF WIP → Withdraw. Outputs = look.\n" +
      "Underneath that climb is the Spine of Spine (SOS): " +
      SOS_UPSTREAM_ONE_LINER +
      " Ask Help about 'spine of spine' for mid/downstream after the pattern is green. Ask Chat 'offsite components' or 'what is oc' for platform OC grammar vs Interior DFMA mint.\n" +
      "Not sure what's next? Yellow What's next owns the click — type what's next or sos for the live walk.\n\n" +
      CONSTRUCTION_UNLOCK_FACE +
      "\n\n" +
      formatStageAreasHelp(),
  },
  {
    id: "stage_areas",
    title: "Tabs = Feed · Formations · Detail",
    keywords: [
      "staging area",
      "staging areas",
      "stage tabs",
      "four stage",
      "four stages",
      "what is bring in",
      "what is understand",
      "what is decide stage",
      "issue stage",
      "wrong click",
      "prevents error",
      "feed formations",
      "staged directions",
      "what should i ask",
      "question category",
      "right questions",
      "ask at feed",
      "uplifted orientation",
      "resolution lane",
      "resolution lanes",
      "what should i resolve",
      "flag resolution",
      "thinner approve",
    ],
    answer: formatStageAreasHelp(),
  },
  OE_HELP,
  OC_HELP,
  ORG_CLIMB_TALK_HELP,
  INVITE_ORG_HELP,
  LIVE_BOARD_HELP,
  {
    id: "cpc_retired",
    title: "CPC — retired as a taught stage",
    keywords: [
      "cpc",
      "cpc dashboard",
      "controlled prototyping",
      "control prototyping",
      "what is ppa",
      "production aggregation",
    ],
    answer:
      CPC_RETIRED_FACE +
      " PPA is not the climb — planner API at most. Opportunity Engineering is the handbook spine.",
  },
  {
    id: "sos",
    title: "Spine of Spine (SOS) — Interior DFMA",
    keywords: [
      "spine of spine",
      "sos",
      "compound step",
      "compounded step",
      "pattern family",
      "family of mapping",
      "parts first",
      "site instances",
      "rcd2",
      "rcd 2",
      "terminations",
      "interior dfma",
      "bathroom pod",
      "ass file",
      "ass2",
      "open naming matrix",
      "onm",
      "naming matrix",
      "aggregation plan",
      "aggregate family",
      "aggregation planning",
      "all systems go",
      "asg",
      "pilot all go",
      "sos ladder",
      "formless",
      "formed",
      "formless kits",
      "gaps of forms",
      "assembly grammar",
      "fff grammar",
      "luxon layers",
      "fff stages",
      "fff depth",
      "feed formations",
      "stage 1 feed",
      "fff formations",
      "fff detail",
    ],
    answer:
      "Platform grammar: Offsite Components on Form · Formless · Fix — Structural · MEP · ID; foundation and civil stay on site. SOS is the Interior DFMA mint ladder (ID + MEP on envelopes) — not a claim the platform is interiors-only." +
      "\nUntil pattern family is green, stay upstream:\n" +
      SOS_UPSTREAM_ONE_LINER +
      "\n\n" +
      formatSosUpstreamLadder() +
      "\n\n" +
      "After pattern is green:\n" +
      formatSosLadder() +
      "\n\n" +
      FORMED_FORMLESS_ONE_LINER +
      " " +
      FORMED_FORMLESS_BRIDGE +
      "\n\n" +
      FFF_GRAMMAR_ONE_LINER +
      " " +
      FFF_LUXON_LAYERS_FACE +
      "\n\n" +
      FFF_DEPTH_STAGES_FACE +
      " " +
      FFF_DEPTH_STAGES_ONE_LINER +
      " " +
      FFF_DEPTH_COLOR_FACE +
      "\n\n" +
      OSM_ONE_LINER +
      " " +
      OSM_BRIDGE +
      "\n\n" +
      ONM_BRIDGE +
      " " +
      FINISH_KINDS_BRIDGE +
      " " +
      "Parts are STEP atoms: SOS ① passes only when part_index rows carry a STEP path — " +
      "compound ASS packages those part STEPs; vendors never seed the parts bank. " +
      "Compound STEP = one ASS family model with multiple sizes from the ONM — " +
      "so a 147-room hotel does not flood you with hundreds of near-duplicate STEP files. " +
      "Intentional ID + MEP both use the same ladder: parts → pattern → ONM → compound → site instances " +
      "(ONM only if a family is owed). In this build: STEP library + Vendors (parts), Understand → Loop Monitor / RCD (families), " +
      "then FFF gravity (Form · Formless · Fix). ONM stays silent unless a family is owed. STEP Decisions + Platform Command when a compound or production sequence is actually owed.\n\n" +
      formatSosMenuMap() +
      "\n\n" +
      RCD_BID_PM_FACE +
      "\n\n" +
      AS_BUILT_RICH_FACE +
      "\n\n" +
      "Seed ONM axes with empty cells — do not invent filled sizes. " +
      "Site instances / terminations are the hard gate before final production — " +
      "read them via RCD typical layouts today; do not invent fake instance tables.\n\n" +
      "ASG: SOS is a machine All-Systems-Go signal. Publish readiness emits sos_ladder_status; " +
      "the release gate rolls it in; the Gate badge shows “Go · SOS n/m”. Leftover Governance → Metrics " +
      "can show SOS ladder + finish-kind rows — Chat-only, not the climb. PILOT_ALL_GO for Interior DFMA needs SOS green (or honest na).",
  },
  {
    id: "connect",
    title: "Connect / sign in",
    keywords: [
      "connect",
      "sign in",
      "signin",
      "log in",
      "login",
      "service url",
      "gateway",
      "settings",
      "offline",
      "disconnected",
      "sso",
      "mdcc",
    ],
    answer:
      "Connect for Chat and the live panels:\n" +
      "1. Sign in with Microsoft (MDCC team).\n" +
      "2. Open or upload a bid.\n" +
      "IT only: Chat → Settings → Advanced (access key override when Microsoft sign-in is unavailable).\n" +
      "You can keep asking how to use the platform while offline.",
  },
  {
    id: "access_token",
    title: "Access keys — IT override only",
    keywords: [
      "access token",
      "token",
      "what is a token",
      "where do i get a token",
      "api key",
      "token expired",
      "expired token",
      "invalid token",
      "unauthorized",
      "401",
      "credentials",
      "paste token",
      "access key",
    ],
    answer:
      "Day to day: Sign in with Microsoft — no access key needed.\n" +
      "An access key is an IT override when Microsoft sign-in is unavailable (Chat → Settings → Advanced).\n" +
      "Operators should not paste keys. If sign-in fails, ask your MDCC admin — do not invent a key.",
  },
  {
    id: "ingest",
    title: "Add drawings & BOQ (ingest)",
    keywords: [
      "add files",
      "add data",
      "upload",
      "ingest",
      "import",
      "drawings",
      "boq",
      "bring in",
      "load a bid",
      "new bid",
    ],
    answer:
      "Bring in = Feed (ingest). Employee files: Add Files → From SharePoint (sign in with Microsoft) — Chat cannot ingest. Or Live Bid Package from your computer. Request reprocess starts a dry; Approve writes live; Versions → Open. Ask: in? dry? Approve? Open? Honest empty?",
  },
  {
    id: "versions",
    title: "Open a published bid",
    keywords: [
      "snapshot",
      "versions",
      "open a bid",
      "open snapshot",
      "published",
      "no snapshot",
      "load model",
      "open model",
    ],
    answer:
      "Open loads the bid. Click Versions, pick the project and bid, then Open the newest snapshot — header Snapshot: {runId}. Feed mint can continue. Authored Promote can unlock Formations (Loop Monitor) while types are still empty. 'No snapshot open' means nothing is loaded yet — not broken.",
  },
  {
    id: "multi_project",
    title: "Working across projects and bids (team rhythm)",
    keywords: [
      "multi project",
      "multiple projects",
      "many bids",
      "switch project",
      "switch bid",
      "team",
      "colleague",
      "another bid",
      "naming",
      "prefix",
      "who owns",
      "portfolio",
    ],
    answer:
      "Every bid has its own address under luxon/mdcc/<bid> (e.g. type pilot-1). Type it the same way every time; the address IS the bid. Team rhythm: one person owns a bid's uploads at a time (agree who first); everyone else can open and review it in Versions. Publishes queue one-at-a-time per bid — if a colleague's is still running, yours is refused with 'publish in flight'; your files are saved, just publish again when theirs finishes. Decisions appear live for colleagues on the same bid. To switch bids, open Versions and pick another — panels follow automatically.",
  },
  {
    id: "rcd",
    title: "Reference Condition Data (RCD)",
    keywords: [
      "rcd",
      "reference condition",
      "baseline",
      "reference model",
      "datums",
      "clearances",
      "initial bid",
      "project-management",
      "pm updates",
    ],
    answer:
      "RCD is Design Intent + site conditions in one package — squeezed to produce CAD references → STEP → production fittings (FIT). Understand → RCD shows the baseline (datums, clearances, limits) and RCD² site instances after compound STEP. Not a second product; not Governance approve-to-create. Open RCD, then Request reprocess / Open → parts → pattern before ONM. " +
      RCD_BID_PM_FACE,
  },
  {
    id: "decide",
    title: "Decide — Vendor Links · Decision Space · loop gates",
    // Field UAT: Validate/Reject criteria + preview-only loop Accept were
    // opaque — one shared voice lives in decision_explain.js.
    keywords: [...DECIDE_HELP_KEYWORDS],
    answer: DECIDE_HELP_ANSWER,
  },
  {
    id: "deliverables",
    title: "Issue results back to the workspace",
    keywords: [
      "deliverable",
      "deliverables",
      "issue",
      "release",
      "withdraw",
      "send back", "return to sharepoint",
      "export",
      "hand off",
      "handoff",
      "get step",
      "download step",
      "step file",
      "signed url",
      "fabrication package",
    ],
    answer:
      "STEP hand-off: STEP library (design) → Outputs Download (inspect) → Deliverables Approve → Withdraw (fab signed URLs). " +
      "Open Deliverables, create a fabrication pack draft, Approve, then Withdraw. Grey Return after Approve is the next click — the note names ENABLED · SITE_IDS · credentials; it never auto-fires. " +
      "For a board or owner: create an evidence_pack instead — approvals, chained ledgers, verify receipt, and the as-built register, every file sha256-pinned. " +
      "Use Outputs Download to inspect a produced STEP/PDF — that is not the fab release. Spaces stays SoR.",
  },
  {
    id: "next_action",
    title: "What should I do next?",
    keywords: [
      "what next",
      "next step",
      "next best",
      "what should i do",
      "next action",
      "recommend",
      "guidance",
    ],
    answer:
      "Yellow What's next on the spine is the GPS — one click, one panel. Type what's next or sos in Chat for the same live walk plus a button. After authored Promote, that panel is Loop Monitor (Formations, pre-Detail) — not Platform Command. Do not invent a second path. Snapshot trivia chips are not the climb.",
  },
  {
    id: "reuse",
    title: "Reuse ratio is a reading",
    keywords: [
      "reuse",
      "reuse ratio",
      "consolidation",
      "consolidate",
      "kit of parts",
      "standardize",
      "standardise",
    ],
    answer:
      "Reuse ratio (I_s / M_t) lives on STEP library / reuse galaxy once types exist — not a universal KPI and not meaningful before that evidence. " +
      "Raise it by compressing types first, then Vendor Links. Leftover Governance is Chat-only — not the home for this number.",
  },
  {
    id: "manual",
    title: "Organization Manual (the one book)",
    keywords: [
      "manual",
      "operations manual",
      "handbook",
      "documentation",
      "docs",
      "employee guide", "journey book", "gitbook",
    ],
    answer:
      "The Organization Manual (the one book) is how MDCC works this portal — your first week in plain words, the five moves, who does what, how to get unstuck. Open Help — it is the first thing there: Download the Organization Manual (PDF) or read it in the browser. Ask Chat: manual.",
  },
  ...DOCTOR_TOPICS,
]);

function normalize(question) {
  return String(question == null ? "" : question)
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True when the text reads as a how-to / usage / help request (even if no
 * specific topic keyword is present), e.g. "help", "how do I…", "what can you
 * do". Used to return the menu rather than a dead end.
 * @param {string} question
 * @returns {boolean}
 */
export function isProductHelpRequest(question) {
  const q = normalize(question);
  if (!q) return false;
  if (/\b(help|guide|teach me|tutorial)\b/.test(q)) return true;
  if (/\bhow (do|to|can|would)\b/.test(q)) return true;
  if (/\bwhat can you do\b/.test(q)) return true;
  if (/\bwhere (is|are|do|can)\b/.test(q)) return true;
  return PRODUCT_HELP_TOPICS.some((t) => t.keywords.some((k) => q.includes(k)));
}

/** Best topic for a question. A generic help request returns the menu. */
export function answerProductQuestion(question) {
  const q = normalize(question);
  if (!q) return { matched: false };

  const hits = [];
  for (const topic of PRODUCT_HELP_TOPICS) {
    let score = 0;
    for (const k of topic.keywords) if (q.includes(k)) score += 1;
    if (score > 0) hits.push({ topic, score });
  }
  const best = pickBestHelpTopic(hits, q);
  if (best) {
    return {
      matched: true,
      id: best.id,
      title: tr(best.title),
      answer: trHtml(best.answer),
    };
  }
  if (isProductHelpRequest(q)) {
    return {
      matched: true,
      id: "menu",
      title: tr("How to use AEP AI"),
      answer: productHelpMenu(),
    };
  }
  return { matched: false };
}

/**
 * The "here's what you can ask" overview — every topic title, plus examples.
 * @returns {string}
 */
export function productHelpMenu() {
  // Each part is translated once on its own — running trHtml over the joined
  // string would re-match short keys inside the already-translated titles.
  const lines = PRODUCT_HELP_TOPICS.map((t) => `• ${tr(t.title)}`).join("\n");
  return (
    tr("I can explain the platform and SharePoint (your Microsoft files), even while offline. Ask me about:") +
    "\n" +
    lines +
    "\n\n" +
    tr('For example: "how do I use SharePoint?", "how do I open a snapshot?", or "what should I do next?".')
  );
}

export function isGreeting(question) {
  return matchesGreeting(question, normalize);
}

export function offlineReply(args) {
  return buildOfflineReply(args, { answerProductQuestion, normalize });
}

export function degradedReply(args) {
  return buildDegradedReply(args, { answerProductQuestion, normalize });
}

export function degradedKbTip(args) {
  return buildDegradedKbTip(args, { answerProductQuestion, normalize });
}

export { disconnectedGuidance, greetingReply };
