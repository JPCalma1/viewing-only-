/**
 * Organization climb talk — how we speak the live climb.
 *
 * Verbs and nouns, not a glossary. Milestone: OE dissolves constipation.
 * Outputs: Land · Hold · See · Recover — not a backup dashboard.
 * Not a twin GPS, not a fourth depth, not another board.
 * Help mounts this; Chat answers the same faces.
 * Employee book: ORGANIZATION_MANUAL.md — How we talk.
 */

import {
  FFF_GRAVITY_FACE,
  FFF_OFFSITE_SCOPE_FACE,
  SEE_DECIDE_FACE,
  SEE_DECIDE_MESH_FACE,
} from "./sos_doctrine.js";
import { ORG_MANUAL_HANDY_FACE } from "./org_manual_handy.js";
import { SHAREPOINT_TALK_ASKS } from "./sharepoint_operator_face.js";
import {
  ORG_FABRICATOR_MODEL_FACE,
  ORG_VENDOR_PARTICIPATION_FACE,
  STAKEHOLDER_CIRCUIT_ASKS,
  formatStakeholderCircuit,
} from "./stakeholder_circuit_face.js";
import { BID_PASSPORT_ASKS, BID_PASSPORT_FACE } from "./bid_passport.js";
import { PLACES_ASKS } from "./runtime_state_face.js";

export { ORG_FABRICATOR_MODEL_FACE, ORG_VENDOR_PARTICIPATION_FACE, BID_PASSPORT_FACE };

/** Same seal as sos_doctrine — How we talk, not a twin sentence. */
export const ORG_FFF_GRAVITY_FACE = FFF_GRAVITY_FACE;

/** Same seal as sos_doctrine — OC grammar, not a handbook pocket rewrite. */
export const ORG_OFFSITE_SCOPE_FACE = FFF_OFFSITE_SCOPE_FACE;

/** Compression — say the three words. No second category name. */
export const ORG_TABS_FACE =
  "Tabs are Feed · Formations · Detail. Gravity pulls what's missing. Yellow owns the click.";

/** 3D front door — See evidence, not a board and not types. */
export const ORG_XEOKIT_SEE_FACE =
  "xeokit is the 3D front door — See the open snapshot, not a board and not types. OpenClaw is the gateway. A model on the canvas is evidence, not a types bank. Opened — no 3D after Open is Re-Process, not Open again.";

/** Canvas as harness eye — steer + same proposal; Accept stays on Decision Space. */
export const ORG_XEOKIT_HARNESS_FACE =
  "xeokit is a harness eye. The GLM steers the camera on exact-match objects — same opt-in as the panels. It shows the same Decision Space proposal — interpreter · rationale · confidence. Accept stays on Decision Space. Never a second gate, never an edit, never a guessed object.";

/** The three wins on the canvas — xeokit is not a fourth win. */
export const ORG_XEOKIT_WINS_FACE =
  "xeokit is not a fourth win. It is the See door the three already share. The harness names the live set — the mesh shows only those undecided objects. The GLM steers the camera (exact match) and shows the same proposal — never authors a pick, never directs geometry. The human looks, picks, and may seed; Accept stays on Decision Space. Look / Drive still = harness + GLM. Approve still = human.";

/** General flow — SharePoint in/out; RCD¹ · RCD² · vendors · parts drive the mint. */
export const ORG_TRANSFORMER_FACE =
  "The platform is a file transformer on RCD¹ · RCD² · vendors · parts. SharePoint is both doors — pull in, Return out. Agile is re-pull → Process → Open, never a silent walker. Generation mints STEP · CSV · envelope-DXF · GLB/XKT. Authored DWG/DXF stay people's work. Spaces stays SoR. Not a CAD suite.";

/** Three scopes — vendor connect is the only cross-project file door. */
export const ORG_SHAREPOINT_SCOPES_FACE =
  "SharePoint is both doors — pull in, Return out. Three scopes: project · vendor · reuse. Project files stay in that project's folder. A vendor shared across projects connects their own SharePoint — never platform-sorted. Reuse is a reading (part_type · precedent), never a file copy. Spaces stays SoR.";

/** Participant folder convention — their library, not a Luxon tree. */
export const ORG_SHAREPOINT_GUIDE_FACE =
  "SharePoint for participants: one library per project with Feed · RCD · Return. Pull from Feed and RCD. Approved outputs Return to Return. A vendor's Catalog · Brochures live on the vendor's own SharePoint — never a folder inside the project. Not a SharePoint dashboard. Not a silent sync.";

/** Project network — Graph membership of that library, not a Luxon roster. */
export const ORG_SHAREPOINT_NETWORK_FACE =
  "The project network is SharePoint membership. Design offices and fabricators alike — each taps their SharePoint model. They collaborate by tapping the same project library. AEP AI does not invent a second roster. Spaces stays SoR.";

/** Folder labels — the reference that demarcates projects on the two-way plane. */
export const ORG_SHAREPOINT_DEMARCATION_FACE =
  "Folder labels are the platform's main reference. One library per project — Feed · RCD · Return. That is how multiple projects stay demarcated — not an AEP AI dump, not a second roster. Pull from Feed and RCD. Agile pull is the picker delta when new files come in, then re-pull → Process → Open — never a silent walker. Approved packs Return to Return — receive from the platform. Spaces stays SoR. Not a SharePoint dashboard.";

/** Circuit hygiene — SharePoint is membership + folders + doors, never the backend. */
export const ORG_SHAREPOINT_CIRCUIT_FACE =
  "SharePoint is the circuit — membership, folder labels, and both doors. Spaces stays SoR. AEP AI is the file transformer, not SharePoint-as-backend and not a project-DB tenancy. Sharing or forking the library is SharePoint's; AEP AI does not mint a twin project record. Graph pulls files only — no cell tags, no silent walker. Gateway roles still gate writes. Folder labels Feed · RCD · Return demarcate projects. Not a SharePoint dashboard.";

/** Join hygiene — they choose a library they can already open; they do not find each other here. */
export const ORG_SHAREPOINT_JOIN_FACE =
  "Teams do not find each other in AEP AI. Each person opens their own SharePoint and chooses the project library they can already open — Bind that library to this bid. They meet because they are members of that same library. Same-tenant staff: ACL + Bind. Another org: MDCC invites once — Entra + ACL + SharePoint members. Not a people directory. Not a self-serve finder. Spaces stays SoR.";

/** Last look on the mint — same Decision Space ledger (SEE_DECIDE.md). */
export const ORG_SEE_DECIDE_FACE = SEE_DECIDE_FACE;

/** Undecided mesh — 3D design space = harness capture. */
export const ORG_SEE_DECIDE_MESH_FACE = SEE_DECIDE_MESH_FACE;

export const ORG_THREE_WINS_FACE =
  "Three wins, one loop. The harness names one next. The GLM works that rail. The human watches and Approves. Gravity makes the board lighter when evidence lands. Not a new dashboard.";

/** Seat vs rail — the two places the loop already uses. Not extra wins. */
export const ORG_THREE_WINS_SEAT_FACE =
  "Platform Command is the seat — watch. Loop Monitor is the Pattern rail — work. Yellow names which one. Not two loops. Not a new dashboard.";

/** Org-manual success — three wins grown large; two boards piped. */
export const ORG_THREE_WINS_SUCCESS_FACE =
  "Three wins, two boards, one success. Grow the three wins as large as they go. Platform Command and Loop Monitor stay complete and piped, not constipated. Not a third board. Not a new dashboard.";

export const ORG_CLIMB_TALK_FACE =
  "What changed is not a new dashboard. OE can dissolve constipation because the problem is now defined the way construction actually works: issues unlock through Feed · Formations · Detail on different paths. The job is not one lock-step file. Authored Promote can open Formations while Feed mint continues. One yellow Do this #1 still names the click.";

export const ORG_CLIMB_TALK_WHY =
  "That is why nobody gets lost, and why the co-pilot is better equipped. Chat looks; yellow drives; Help is the map. The same hop is on the board, Loop Monitor, Decide coaching, and the day-one strip. The co-pilot is not guessing a sixth path. It is steering the live climb.";

export const ORG_CLIMB_TALK_IDLE =
  "Alive and idling is the right feel. The runtime is watching — OpenClaw re-reads, cadence names the depth, Quiet holds when That's the end. It does not invent green. You still Approve.";

export const ORG_CLIMB_TALK_LOOP =
  "Closed-loop milestone: founder promise in, Platform Command solving, OE helping on all of it, humans gating. Next work enlarges that same oil — not a twin GPS, not a fourth depth, not another board.";

export const ORG_OUTPUT_HOLD_FACE =
  "Outputs Land on DigitalOcean Spaces under the bid prefix — _outputs · Output Drawer · manifests · deliverables. Postgres is retrieval, not FFF SoR. Hold is published evidence retained; staging and ZIP bundles expire; old versions keep a year if versioning and lifecycle are live. See is RBAC plus short-lived signed URLs; Withdraw is the fab release. Recover is in-bucket versioning plus an operator playbook — Spaces has no native cross-region copy. Do not invent a backup dashboard.";

export const ORG_CLIMB_VERBS = Object.freeze([
  Object.freeze({
    id: "look",
    verb: "Look",
    does: "Chat can read this bid's status. It won't take actions for you.",
  }),
  Object.freeze({
    id: "drive",
    verb: "Drive",
    does: "Yellow What's next / Do this #1 owns the click.",
  }),
  Object.freeze({
    id: "unlock",
    verb: "Unlock",
    does: "Issues move through Feed · Formations · Detail on different paths.",
  }),
  Object.freeze({
    id: "mint",
    verb: "Mint",
    does: "Feed keeps making types. Mint can continue after Promote.",
  }),
  Object.freeze({
    id: "promote",
    verb: "Promote",
    does: "Authored Formless kits open Formations (Loop Monitor) — not Platform Command.",
  }),
  Object.freeze({
    id: "hop",
    verb: "Hop",
    does: "The same next click lands on the board, Loop Monitor, Decide, and the day-one strip.",
  }),
  Object.freeze({
    id: "idle",
    verb: "Idle",
    does: "Runtime watches. Quiet holds when That's the end. No invented green.",
  }),
  Object.freeze({
    id: "approve",
    verb: "Approve",
    does: "Humans gate. Silence is not consent.",
  }),
]);

export const ORG_CLIMB_NOUNS = Object.freeze([
  Object.freeze({
    id: "harness",
    noun: "Harness",
    is: "Names one next. SOS is order. Gravity is pull. Tabs are Feed · Formations · Detail. OE is the walk. ONM silent unless a family is owed. On xeokit: names the live set.",
  }),
  Object.freeze({
    id: "glm",
    noun: "GLM",
    is: "Climbs between clicks. Readings and proposals only. On xeokit: steers and shows the same proposal — never authors a pick, never directs geometry.",
  }),
  Object.freeze({
    id: "human",
    noun: "Human",
    is: "Watches on Platform Command. Aids at gates. Approves. On xeokit: looks, picks, may seed. Accept stays on Decision Space.",
  }),
  Object.freeze({
    id: "platform_command",
    noun: "Platform Command",
    is: "Human seat. FFF WIP. One Do this #1. Watch here.",
  }),
  Object.freeze({
    id: "loop_monitor",
    noun: "Loop Monitor",
    is: "Formations workbench. Make Pattern green. Not a second command centre.",
  }),
  Object.freeze({
    id: "success",
    noun: "Success",
    is: "Three wins grown large. Two boards complete and piped. Not a third board.",
  }),
  Object.freeze({
    id: "constipation",
    noun: "Constipation",
    is: "The one lock-step file — wait-for-all-Feed before anything else can move. Dissolved.",
  }),
  Object.freeze({
    id: "feed",
    noun: "Feed",
    is: "Ingest / sort / mint types. Leftover Process does not re-lock.",
  }),
  Object.freeze({
    id: "formations",
    noun: "Formations",
    is: "Form · Formless · Fix taking shape. Now = Pattern. Promote can open this.",
  }),
  Object.freeze({
    id: "fff_gravity",
    noun: "FFF gravity",
    is: "Every F pulls what it lacks. Named wants, counted, first move. The three tray cards are the bays. Not a fourth F, not a stage per F.",
  }),
  Object.freeze({
    id: "tabs",
    noun: "Tabs",
    is: "Feed · Formations · Detail. Decide is Approve, not a fourth. Not depths, stages, lanes, or zones.",
  }),
  Object.freeze({
    id: "xeokit",
    noun: "xeokit",
    is: "See door the three wins share — not a fourth win. Harness names the live set. GLM steers and shows the same proposal. Human looks, picks, may seed. Accept stays on Decision Space.",
  }),
  Object.freeze({
    id: "sharepoint_scopes",
    noun: "SharePoint scopes",
    is: "Project · vendor · reuse. Vendor connect is the only cross-project file door.",
  }),
  Object.freeze({
    id: "project_network",
    noun: "Project network",
    is: "SharePoint membership of that project's library. Design office and fabricator are two models on the same tap. Not an AEP AI roster.",
  }),
  Object.freeze({
    id: "folder_labels",
    noun: "Folder labels",
    is: "Feed · RCD · Return on one library per project. That is the reference that demarcates projects. Pull in, agile re-pull, Return out.",
  }),
  Object.freeze({
    id: "sharepoint_circuit",
    noun: "SharePoint circuit",
    is: "Membership + folder labels + both doors. Spaces stays SoR. Not SharePoint-as-backend.",
  }),
  Object.freeze({
    id: "sharepoint_join",
    noun: "SharePoint join",
    is: "Choose a library you can already open. Bind it to this bid. Meet on membership. Not a people directory.",
  }),
  Object.freeze({
    id: "detail",
    noun: "Detail",
    is: "Engineered / as-built. That's the end when honest. Platform Command when this is the root.",
  }),
  Object.freeze({
    id: "do_this",
    noun: "Do this #1",
    is: "The one named click. Yellow owns it.",
  }),
  Object.freeze({
    id: "hop",
    noun: "Hop",
    is: "The same next move everywhere — not a sixth path.",
  }),
  Object.freeze({
    id: "map",
    noun: "Map",
    is: "Help. Chat looks; yellow drives.",
  }),
  Object.freeze({
    id: "oil",
    noun: "Oil",
    is: "The live climb we enlarge next — not a twin GPS, not a fourth depth, not another board.",
  }),
]);

export const ORG_OUTPUT_HOLD_VERBS = Object.freeze([
  Object.freeze({
    id: "land",
    verb: "Land",
    does: "Bytes go to Spaces under luxon/mdcc/<bid>/. Not Git.",
  }),
  Object.freeze({
    id: "hold",
    verb: "Hold",
    does: "Published evidence stays. Staging and ZIP bundles expire. Old versions keep a year if lifecycle is live.",
  }),
  Object.freeze({
    id: "see",
    verb: "See",
    does: "RBAC plus signed URLs. Looking is Outputs. Release is Withdraw. Return can copy approved files back to the tenant SharePoint — Spaces stays SoR.",
  }),
  Object.freeze({
    id: "recover",
    verb: "Recover",
    does: "In-bucket versioning plus an operator playbook. Not a live DR dashboard.",
  }),
]);

export const ORG_OUTPUT_HOLD_NOUNS = Object.freeze([
  Object.freeze({
    id: "spaces",
    noun: "Spaces",
    is: "Runtime SoR. Where outputs Land.",
  }),
  Object.freeze({
    id: "signed_url",
    noun: "Signed URL",
    is: "Short-lived download. Withdraw is fab.",
  }),
  Object.freeze({
    id: "playbook",
    noun: "Playbook",
    is: "Retention and DR steps. Not a witnessed nyc3 job.",
  }),
]);

export const ORG_CLIMB_DONT = Object.freeze([
  "Don't invent a new dashboard to celebrate this.",
  "Don't merge Chat GPS and yellow GPS.",
  "Don't teach SOS digits as Feed.",
  "Don't invent green.",
  "Don't unmute Quiet for a PO.",
  "Don't invent a backup dashboard.",
  "Don't teach a live DR job as witnessed.",
  "Don't teach ONM as a daily hop.",
  "Don't teach Platform Command and Loop Monitor as two loops.",
  "Don't invent a third board.",
  "Don't teach FFF gravity as a fourth F.",
  "Don't invent a stage per F.",
  "Don't score gravity as a percent.",
  "Don't invent a gravity dashboard.",
  "Don't invent a stage per F.",
  "Don't call Feed · Formations · Detail depths, stages, lanes, or zones.",
  "Don't treat xeokit as a fourth win.",
  "Don't treat the xeokit canvas as types.",
  "Don't Open again when the snapshot is already Open and the canvas is empty.",
  "Don't Accept on the xeokit canvas.",
  "Don't treat xeokit as a second Decision Space.",
  "Don't dress a scene pick as GLM-authored.",
  "Don't let GLM direct geometry.",
  "Don't drive the mesh from the canvas.",
  "Don't treat decided geometry as a design space.",
  "Don't treat SharePoint as SoR.",
  "Don't call SharePoint the backend.",
  "Don't invent a people directory.",
  "Don't make AEP AI find teammates.",
  "Don't treat Bind as a roster.",
  "Don't treat Live board as a people directory.",
  "Don't invent a project-DB tenancy.",
  "Don't mint a twin project record when SharePoint shares.",
  "Don't silent-sync SharePoint — agile is re-pull.",
  "Don't platform-sort vendors across projects.",
  "Don't harvest a vendor catalog from a project folder.",
  "Don't treat reuse as a file copy.",
  "Don't invent a project-network roster.",
  "Don't treat Entra roles as SharePoint membership.",
  "Don't mix projects in one SharePoint library.",
  "Don't treat Feed · RCD · Return as optional decoration.",
  "Don't sell a Graph webhook as agile pull.",
  "Don't treat the platform as a CAD suite.",
]);

/**
 * Plain-text face for Chat / docs lock.
 * @returns {string}
 */
export function formatOrgClimbTalk() {
  const verbs = ORG_CLIMB_VERBS.map((row) => `${row.verb} — ${row.does}`).join("\n");
  const nouns = ORG_CLIMB_NOUNS.map((row) => `${row.noun} — ${row.is}`).join("\n");
  const holdVerbs = ORG_OUTPUT_HOLD_VERBS.map((row) => `${row.verb} — ${row.does}`).join("\n");
  const holdNouns = ORG_OUTPUT_HOLD_NOUNS.map((row) => `${row.noun} — ${row.is}`).join("\n");
  const dont = ORG_CLIMB_DONT.join("\n");
  return [
    ORG_THREE_WINS_SUCCESS_FACE,
    "",
    ORG_THREE_WINS_FACE,
    "",
    "Look / Drive = harness + GLM. Approve = human.",
    "",
    ORG_THREE_WINS_SEAT_FACE,
    "",
    ORG_FFF_GRAVITY_FACE,
    "",
    ORG_OFFSITE_SCOPE_FACE,
    "",
    ORG_TABS_FACE,
    "",
    ORG_XEOKIT_WINS_FACE,
    "",
    ORG_XEOKIT_SEE_FACE,
    "",
    ORG_XEOKIT_HARNESS_FACE,
    "",
    ORG_TRANSFORMER_FACE,
    "",
    ORG_SHAREPOINT_SCOPES_FACE,
    "",
    ORG_SHAREPOINT_GUIDE_FACE,
    "",
    ORG_SHAREPOINT_NETWORK_FACE,
    "",
    ORG_SHAREPOINT_DEMARCATION_FACE,
    "",
    ORG_SHAREPOINT_CIRCUIT_FACE,
    "",
    ORG_SHAREPOINT_JOIN_FACE,
    "",
    formatStakeholderCircuit(),
    "",
    BID_PASSPORT_FACE,
    "",
    ORG_SEE_DECIDE_FACE,
    "",
    ORG_SEE_DECIDE_MESH_FACE,
    "",
    ORG_CLIMB_TALK_FACE,
    "",
    ORG_CLIMB_TALK_WHY,
    "",
    ORG_CLIMB_TALK_IDLE,
    "",
    ORG_CLIMB_TALK_LOOP,
    "",
    "Verbs — do:",
    verbs,
    "",
    "Nouns — name:",
    nouns,
    "",
    "Do not:",
    dont,
    "",
    "Where outputs go:",
    ORG_OUTPUT_HOLD_FACE,
    "",
    "Hold verbs — do:",
    holdVerbs,
    "",
    "Hold nouns — name:",
    holdNouns,
    "",
    ORG_MANUAL_HANDY_FACE,
  ].join("\n");
}

export const ORG_CLIMB_TALK_HELP = Object.freeze({
  id: "org_climb_talk",
  title: "How we talk — verbs · nouns",
  keywords: Object.freeze([
    "how we talk",
    "the one book",
    "one book",
    "organization manual",
    "org manual",
    "manual",
    "handbook",
    "where is the manual",
    "employee manual",
    "employee book",
    "three wins",
    "one loop",
    "3 wins",
    "two boards",
    "one success",
    "3 wins 2 boards",
    "fff gravity",
    "fff gravity face",
    "gravity dashboard",
    "fff depths",
    "depths",
    "stages",
    "stage tabs",
    "resolution lanes",
    "tabs",
    "feed formations",
    "feed formations detail",
    "seat and rail",
    "pattern rail",
    "two loops",
    "org talk",
    "climb verbs",
    "climb nouns",
    "common terms",
    "constipation",
    "lock-step",
    "lock step",
    "alive and idling",
    "dissolve constipation",
    "what is going on",
    "whats going on",
    "what's going on",
    "backup",
    "backups",
    "where outputs go",
    "where do outputs go",
    "where do outputs land",
    "output hold",
    "spaces backup",
    "output security",
    "spaces security",
    "recover outputs",
    "disaster recovery",
    "do we have backup",
    "xeokit",
    "canvas",
    "3d front door",
    "opened no 3d",
    "opened — no 3d",
    "harness eye",
    "xeokit harness",
    "fourth win",
    "not a fourth win",
    "three wins on the canvas",
    "see-decide",
    "see decide",
    "last look",
    "seed this object",
    "undecided mesh",
    "design space",
    "undecided",
    "file transformer",
    "transformer",
    "bid transformer",
    "agile updates",
    ...SHAREPOINT_TALK_ASKS,
    ...STAKEHOLDER_CIRCUIT_ASKS,
    ...BID_PASSPORT_ASKS,
    ...PLACES_ASKS,
    "agile pull",
    "two way sharepoint",
    "two-way sharepoint",
    "receive from the platform",
  ]),
  answer: formatOrgClimbTalk(),
});

/**
 * Append org talk into an existing Help host (typically a <details>).
 * @param {HTMLElement} host
 * @param {{ document?: Document, tr?: (s: string) => string }} [opts]
 */
export function appendOrgClimbTalk(host, opts = {}) {
  if (!host) return;
  const doc = opts.document || host.ownerDocument || document;
  const t = typeof opts.tr === "function" ? opts.tr : (s) => s;

  const success = doc.createElement("p");
  success.dataset.orgThreeWinsSuccess = "1";
  success.textContent = t(ORG_THREE_WINS_SUCCESS_FACE);
  host.appendChild(success);

  const wins = doc.createElement("p");
  wins.dataset.orgThreeWins = "1";
  wins.textContent = t(ORG_THREE_WINS_FACE);
  host.appendChild(wins);

  const mapLine = doc.createElement("p");
  mapLine.dataset.orgThreeWinsMap = "1";
  mapLine.textContent = t("Look / Drive = harness + GLM. Approve = human.");
  host.appendChild(mapLine);

  const seat = doc.createElement("p");
  seat.dataset.orgThreeWinsSeat = "1";
  seat.textContent = t(ORG_THREE_WINS_SEAT_FACE);
  host.appendChild(seat);

  const gravity = doc.createElement("p");
  gravity.dataset.orgFffGravity = "1";
  gravity.textContent = t(ORG_FFF_GRAVITY_FACE);
  host.appendChild(gravity);

  const oc = doc.createElement("p");
  oc.dataset.orgOffsiteScope = "1";
  oc.textContent = t(ORG_OFFSITE_SCOPE_FACE);
  host.appendChild(oc);

  const tabs = doc.createElement("p");
  tabs.dataset.orgTabs = "1";
  tabs.textContent = t(ORG_TABS_FACE);
  host.appendChild(tabs);

  const xeokitWins = doc.createElement("p");
  xeokitWins.dataset.orgXeokitWins = "1";
  xeokitWins.textContent = t(ORG_XEOKIT_WINS_FACE);
  host.appendChild(xeokitWins);

  const xeokit = doc.createElement("p");
  xeokit.dataset.orgXeokitSee = "1";
  xeokit.textContent = t(ORG_XEOKIT_SEE_FACE);
  host.appendChild(xeokit);

  const xeokitHarness = doc.createElement("p");
  xeokitHarness.dataset.orgXeokitHarness = "1";
  xeokitHarness.textContent = t(ORG_XEOKIT_HARNESS_FACE);
  host.appendChild(xeokitHarness);

  const transformer = doc.createElement("p");
  transformer.dataset.orgTransformer = "1";
  transformer.textContent = t(ORG_TRANSFORMER_FACE);
  host.appendChild(transformer);

  const sharepointScopes = doc.createElement("p");
  sharepointScopes.dataset.orgSharepointScopes = "1";
  sharepointScopes.textContent = t(ORG_SHAREPOINT_SCOPES_FACE);
  host.appendChild(sharepointScopes);

  const sharepointGuide = doc.createElement("p");
  sharepointGuide.dataset.orgSharepointGuide = "1";
  sharepointGuide.textContent = t(ORG_SHAREPOINT_GUIDE_FACE);
  host.appendChild(sharepointGuide);

  const sharepointNetwork = doc.createElement("p");
  sharepointNetwork.dataset.orgSharepointNetwork = "1";
  sharepointNetwork.textContent = t(ORG_SHAREPOINT_NETWORK_FACE);
  host.appendChild(sharepointNetwork);

  const sharepointDemarcation = doc.createElement("p");
  sharepointDemarcation.dataset.orgSharepointDemarcation = "1";
  sharepointDemarcation.textContent = t(ORG_SHAREPOINT_DEMARCATION_FACE);
  host.appendChild(sharepointDemarcation);

  const sharepointCircuit = doc.createElement("p");
  sharepointCircuit.dataset.orgSharepointCircuit = "1";
  sharepointCircuit.textContent = t(ORG_SHAREPOINT_CIRCUIT_FACE);
  host.appendChild(sharepointCircuit);

  const sharepointJoin = doc.createElement("p");
  sharepointJoin.dataset.orgSharepointJoin = "1";
  sharepointJoin.textContent = t(ORG_SHAREPOINT_JOIN_FACE);
  host.appendChild(sharepointJoin);

  const vendorParticipation = doc.createElement("p");
  vendorParticipation.dataset.orgVendorParticipation = "1";
  vendorParticipation.textContent = t(ORG_VENDOR_PARTICIPATION_FACE);
  host.appendChild(vendorParticipation);

  const fabricatorModel = doc.createElement("p");
  fabricatorModel.dataset.orgFabricatorModel = "1";
  fabricatorModel.textContent = t(ORG_FABRICATOR_MODEL_FACE);
  host.appendChild(fabricatorModel);

  const bidPassport = doc.createElement("p");
  bidPassport.dataset.orgBidPassport = "1";
  bidPassport.textContent = t(BID_PASSPORT_FACE);
  host.appendChild(bidPassport);

  const seeDecide = doc.createElement("p");
  seeDecide.dataset.orgSeeDecide = "1";
  seeDecide.textContent = t(ORG_SEE_DECIDE_FACE);
  host.appendChild(seeDecide);

  const seeDecideMesh = doc.createElement("p");
  seeDecideMesh.dataset.orgSeeDecideMesh = "1";
  seeDecideMesh.textContent = t(ORG_SEE_DECIDE_MESH_FACE);
  host.appendChild(seeDecideMesh);

  const face = doc.createElement("p");
  face.dataset.orgClimbFace = "1";
  face.textContent = t(ORG_CLIMB_TALK_FACE);
  host.appendChild(face);

  const why = doc.createElement("p");
  why.dataset.orgClimbWhy = "1";
  why.textContent = t(ORG_CLIMB_TALK_WHY);
  host.appendChild(why);

  const idle = doc.createElement("p");
  idle.dataset.orgClimbIdle = "1";
  idle.textContent = t(ORG_CLIMB_TALK_IDLE);
  host.appendChild(idle);

  const loop = doc.createElement("p");
  loop.dataset.orgClimbLoop = "1";
  loop.textContent = t(ORG_CLIMB_TALK_LOOP);
  host.appendChild(loop);

  const verbHead = doc.createElement("p");
  verbHead.style.cssText = "margin:8px 0 2px;font-weight:600;color:#e8eef8";
  verbHead.textContent = t("Verbs — do");
  host.appendChild(verbHead);

  const verbList = doc.createElement("ul");
  verbList.dataset.orgClimbVerbs = "1";
  verbList.style.cssText = "margin:0 0 6px;padding-left:16px";
  for (const row of ORG_CLIMB_VERBS) {
    const li = doc.createElement("li");
    li.dataset.orgClimbVerb = row.id;
    li.textContent = `${t(row.verb)} — ${t(row.does)}`;
    verbList.appendChild(li);
  }
  host.appendChild(verbList);

  const nounHead = doc.createElement("p");
  nounHead.style.cssText = "margin:8px 0 2px;font-weight:600;color:#e8eef8";
  nounHead.textContent = t("Nouns — name");
  host.appendChild(nounHead);

  const nounList = doc.createElement("ul");
  nounList.dataset.orgClimbNouns = "1";
  nounList.style.cssText = "margin:0 0 6px;padding-left:16px";
  for (const row of ORG_CLIMB_NOUNS) {
    const li = doc.createElement("li");
    li.dataset.orgClimbNoun = row.id;
    li.textContent = `${t(row.noun)} — ${t(row.is)}`;
    nounList.appendChild(li);
  }
  host.appendChild(nounList);

  const dontHead = doc.createElement("p");
  dontHead.style.cssText = "margin:8px 0 2px;font-weight:600;color:#e8eef8";
  dontHead.textContent = t("Do not");
  host.appendChild(dontHead);

  const dontList = doc.createElement("ul");
  dontList.dataset.orgClimbDont = "1";
  dontList.style.cssText = "margin:0 0 6px;padding-left:16px";
  for (const line of ORG_CLIMB_DONT) {
    const li = doc.createElement("li");
    li.textContent = t(line);
    dontList.appendChild(li);
  }
  host.appendChild(dontList);

  const holdHead = doc.createElement("p");
  holdHead.style.cssText = "margin:8px 0 2px;font-weight:600;color:#e8eef8";
  holdHead.textContent = t("Where outputs go");
  host.appendChild(holdHead);

  const hold = doc.createElement("p");
  hold.dataset.orgOutputHold = "1";
  hold.textContent = t(ORG_OUTPUT_HOLD_FACE);
  host.appendChild(hold);

  const holdVerbHead = doc.createElement("p");
  holdVerbHead.style.cssText = "margin:8px 0 2px;font-weight:600;color:#e8eef8";
  holdVerbHead.textContent = t("Hold verbs — do");
  host.appendChild(holdVerbHead);

  const holdVerbList = doc.createElement("ul");
  holdVerbList.dataset.orgOutputHoldVerbs = "1";
  holdVerbList.style.cssText = "margin:0 0 6px;padding-left:16px";
  for (const row of ORG_OUTPUT_HOLD_VERBS) {
    const li = doc.createElement("li");
    li.dataset.orgOutputHoldVerb = row.id;
    li.textContent = `${t(row.verb)} — ${t(row.does)}`;
    holdVerbList.appendChild(li);
  }
  host.appendChild(holdVerbList);

  const holdNounHead = doc.createElement("p");
  holdNounHead.style.cssText = "margin:8px 0 2px;font-weight:600;color:#e8eef8";
  holdNounHead.textContent = t("Hold nouns — name");
  host.appendChild(holdNounHead);

  const holdNounList = doc.createElement("ul");
  holdNounList.dataset.orgOutputHoldNouns = "1";
  holdNounList.style.cssText = "margin:0 0 6px;padding-left:16px";
  for (const row of ORG_OUTPUT_HOLD_NOUNS) {
    const li = doc.createElement("li");
    li.dataset.orgOutputHoldNoun = row.id;
    li.textContent = `${t(row.noun)} — ${t(row.is)}`;
    holdNounList.appendChild(li);
  }
  host.appendChild(holdNounList);

  const handy = doc.createElement("p");
  handy.dataset.orgManualHandyFace = "1";
  handy.textContent = t(ORG_MANUAL_HANDY_FACE);
  host.appendChild(handy);
}
