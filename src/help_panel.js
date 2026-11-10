/**
 * Help / About panel.
 *
 * Purpose: give a non-developer (estimator, project manager, document
 * controller) a 30-second answer to "what is this thing and how do I
 * use it?". Every other panel in the app is task-focused; this one is
 * orientation-focused.
 *
 * Design constraints (read before editing copy):
 *   1. Plain construction English. Avoid "manifest", "presigned POST",
 *      "OpenClaw", "DuckDB", "Parquet", "gateway". Use "package",
 *      "upload", "the AI helper", "history database", "spreadsheet
 *      data", "the service".
 *   2. Active voice. "Click Bids to upload your drawings", not
 *      "Drawings can be uploaded via the Bids button".
 *   3. No marketing tone. The audience is people who will use this on
 *      a real bid this week.
 *   4. Three sections only: WHAT THIS IS, HOW TO USE IT, WHAT EACH
 *      BUTTON DOES. How we talk (verbs · nouns) lives in Help SOS.
 *      "When you need a word" at the bottom is lookup only.
 *   5. No links to external docs.
 *
 * XSS-safe: static literal HTML only, so the existing CSP stays clean.
 *
 * The "How to use it" section is upgraded from a static list into an
 * interactive first-run checklist (see ``first_run_guide.js``) that
 * remembers which steps the operator has done. The static list stays in
 * the markup as a no-JS fallback; the guide replaces it on mount. This
 * is a content/behaviour swap of an existing KEEP surface — no new
 * drawer panel or shell region, so the §8 density budget is unchanged.
 */

import {
  loadDoneIds,
  renderFirstRunGuide,
  saveDoneIds,
  toggleDoneId,
} from "./first_run_guide.js";
import * as eventBus from "./event_bus.js";
import { tr, sweepDom } from "./i18n.js";
import { axoCadenceHelpHtml } from "./coach/axonometric_cadence_guidance.js";
import {
  HELP_SOS_SECTION_HOST_HTML,
  mountHelpSosSection,
} from "./help_sos_section.js";
import { makeButton } from "./ui/buttons.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { appendOrgManualHandy } from "./org_manual_handy.js";
import { HELP_CHAT_ROW } from "./oe_utterance_coach.js";

// Passive checklist auto-tick: when the operator actually does a step (even
// outside a coached run), mark it done from the same bus the signals probe
// consumes — the checklist ticks itself as the work really happens. MUST mirror
// STEP_ADVANCE_TOPICS in coach/first_run_journey.js (a unit test guards the two
// against drift); kept inline so the lazy journey module stays out of the entry
// chunk this panel lives in.
export const HELP_AUTO_TICK_TOPICS = [
  ["ingest:row_added", "upload"],
  ["bid:context_changed", "open"],
  ["decision:row_added", "decide"],
  ["dfma:coordination_state_updated", "gates"],
];

const HELP_HTML = `
  <div class="help-header-row">
    <h4>Arrive — this screen is Help, not a bid</h4>
  </div>
  <p data-role="help-q4" hidden></p>

  <section class="help-section">
    <h5>How to use it (typical workflow)</h5>
    <div id="help-first-run-guide" class="help-first-run-guide">
    <ol class="help-steps">
      <li>
        <strong>Sign in with Microsoft.</strong> That connects you for the session.
        (IT only: <em>Chat</em> → <em>Settings</em> → <em>Advanced</em>.)
      </li>
      <li>
        <strong>Upload a new bid.</strong> Click <em>Menu</em> then
        <em>Bid Upload (Live)</em>, give
        the bid a short name like
        <code>pilot-1</code>, drop the folder of drawings,
        specs, IFC, and BOQ Excel onto the drop zone. Click <em>Upload</em>.
        The runtime starts a dry (or click <em>Request reprocess</em> in Versions if it did not).
        <strong>Approve is your click</strong> — Review / Approve the ticket on
        <em>Platform Command</em>. A dry does not write a live Open row.
      </li>
      <li>
        <strong>Open the latest snapshot.</strong> After Approve writes live, click
        <em>Versions</em>. Pick the project and bid. Click <em>Open</em> next to the newest snapshot (Open appears only when ready).
        The 3D model loads and the cost table appears.
      </li>
      <li>
        <strong>Check that the drawings used are the current ones.</strong>
        Click <em>Docs</em>. Anything marked <em>Replaced</em> means a
        newer revision of that drawing exists. The system warns you
        here so a stale drawing never quietly gets used.
      </li>
      <li>
        <strong>Ask the AI helper questions.</strong> Click
        <em>Chat</em>. Pick one of the suggested questions above the
        text box, or type your own. Answers cite the exact drawing,
        BOQ line, or historical project they came from — if there's
        no citation, treat the answer as a guess and double-check it.
      </li>
      <li>
        <strong>Add historical pricing as you find it.</strong> Click
        <em>Menu</em> then <em>Archive</em>. Drop old Excel commercial files onto it.
        These never trigger a publish; they only feed the
        "what did we charge last time?" history that backs up the
        suggested rate column in the cost table.
      </li>
    </ol>
    </div>
  </section>

  <section class="help-section help-premise">
    <h5>Disclaimer — operating premise</h5>
    <p>
      The premise of the orchestration system is that structural and
      concrete works must always remain ready to receive succeeding
      finish and interior scopes without delay. The transition gap
      between concrete completion and interior object installation
      should be minimised through continuous coordination, ensuring
      that downstream trades, finishes, fixtures, and modular
      components can immediately proceed once structural readiness is
      achieved.
    </p>
    <p class="help-rationale">
      Why this matters here: recommendations from the AI helper, the
      orchestrator, and the STEP library view lean toward keeping that
      transition gap as short as possible — humans gate every decision.
      If you see a recommendation that would idle structural readiness, flag it —
      that is the rule this tool is here to defend. The same statement
      is shown as a banner at the top of every view and on the
      ground-rule strip at the bottom of the viewport.
    </p>
    <p class="help-rationale">
      Platform grammar is Offsite Components (OC) on object · surface path · fittings (Form · Formless · Fix) —
      Structural · MEP · ID. Foundation and civil stay on site. The Interior
      mint order (DFMA SOS) below is the mint ladder, not the whole platform scope.
    </p>
  </section>

  <section class="help-section">
    <h5>What this is</h5>
    <p>
      A single place to organise everything for a construction bid:
      the drawings, the specs, the cost spreadsheets, the 3D model,
      and the history of past projects. You upload your project files
      here, the system turns them into one coordinated package, and
      then you can review it as a 3D model with a cost table on the
      side and an AI helper that answers questions about the
      package — citing the exact drawing or line it used.
    </p>
    <p class="help-rationale">
      Why a tool at all: a typical bid has 200+ drawings across five
      revisions, an Excel BOQ that doesn't agree with the latest
      drawing set, and a PDF specification that supersedes both. The
      cost of getting that mismatch wrong is real. This tool stamps
      one version of "what's current" at the moment you publish, and
      keeps every previous version on record so you can see what
      changed.
    </p>
  </section>

  <section class="help-section help-how-it-works" id="luxon-how-it-works">
    <h5>How MDCC Ops works (Feed · Formations · Detail)</h5>
    <p>
      MDCC Ops climbs Bring in (Feed) · Formations · Detail — depths, not a lock.
      Tabs gear ingest / shape / gate / clearance. Yellow What's next owns the click.
      Issues unlock on different paths:
    </p>
    <div role="list" aria-label="The MDCC Ops loop" style="display:flex;flex-wrap:wrap;align-items:stretch;gap:6px;margin:8px 0 4px">
      <span role="listitem" style="flex:1 1 120px;padding:7px 9px;border-radius:6px;background:var(--lux-stage-feed-tint,rgba(63,182,182,0.14));color:var(--lux-stage-feed,#3fb6b6);border:1px solid var(--lux-stage-feed,#3fb6b6)">
        <strong style="display:block;font-size:var(--lux-fs-xs, 0.8rem)">Bring in</strong>
        <span style="font-size:var(--lux-fs-xs, 0.8rem);opacity:0.92">Bring in (Feed) · ingest — Pull → Request reprocess → Approve → Open.</span>
      </span>
      <span aria-hidden="true" style="align-self:center;color:var(--lux-text-muted,#9aa0a6)">·</span>
      <span role="listitem" style="flex:1 1 120px;padding:7px 9px;border-radius:6px;background:var(--lux-stage-formations-tint,rgba(74,144,226,0.14));color:var(--lux-stage-formations,#4a90e2);border:1px solid var(--lux-stage-formations,#4a90e2)">
        <strong style="display:block;font-size:var(--lux-fs-xs, 0.8rem)">Understand</strong>
        <span style="font-size:var(--lux-fs-xs, 0.8rem);opacity:0.92">Formations · shape — STEP types or Promote → Loop Monitor.</span>
      </span>
      <span aria-hidden="true" style="align-self:center;color:var(--lux-text-muted,#9aa0a6)">·</span>
      <span role="listitem" style="flex:1 1 120px;padding:7px 9px;border-radius:6px;background:var(--lux-stage-decide-tint,rgba(160,108,213,0.16));color:var(--lux-stage-decide,#a06cd5);border:1px solid var(--lux-stage-decide,#a06cd5)">
        <strong style="display:block;font-size:var(--lux-fs-xs, 0.8rem)">Decide</strong>
        <span style="font-size:var(--lux-fs-xs, 0.8rem);opacity:0.92">Human gate — Accept / Reject / Defer after types.</span>
      </span>
      <span aria-hidden="true" style="align-self:center;color:var(--lux-text-muted,#9aa0a6)">·</span>
      <span role="listitem" style="flex:1 1 120px;padding:7px 9px;border-radius:6px;background:var(--lux-stage-detail-tint,rgba(224,136,58,0.14));color:var(--lux-stage-detail,#e0883a);border:1px solid var(--lux-stage-detail,#e0883a)">
        <strong style="display:block;font-size:var(--lux-fs-xs, 0.8rem)">Issue</strong>
        <span style="font-size:var(--lux-fs-xs, 0.8rem);opacity:0.92">Detail · clearance — Platform Command → Withdraw.</span>
      </span>
    </div>
    <p class="help-rationale" style="margin-top:8px">
        <strong style="color:var(--lux-text,#e8eaed)">Those tabs are Bring in (Feed) · Formations · Detail</strong>
      — a guide, not a lock, and not Interior mint rungs (DFMA SOS). Mint ①–⑤ + ★ naming (ONM) is the
      next section. Old names (leftover) do not steal the path.
    </p>
    <p class="help-rationale" style="margin-top:8px">
      <strong style="color:var(--lux-text,#e8eaed)">Nothing changes without you.</strong>
      The AI reads your files and drafts changes, but it can never write to your
      package on its own. It <em>proposes</em>; you <em>decide</em>; only an
      approved decision is applied — and your original STEP / IFC files are
      never silently edited. That deterministic backbone is what lets the shell
      feel live without ever putting fabrication output at risk.
    </p>
    <figure class="help-engine-flow" aria-label="How the engine works, top to bottom" style="margin:10px 0;padding:0">
      <div style="display:flex;flex-direction:column;gap:3px;font-size:var(--lux-fs-xs, 0.8rem)">
        <span style="padding:5px 9px;border-radius:6px;background:var(--lux-idle-bg,#1f232a);color:var(--lux-idle-fg,#c5c8cc);border:1px solid var(--lux-idle-border,#3a3f48)"><strong>Your files</strong> — drawings, BOQ, IFC come in</span>
        <span aria-hidden="true" style="color:var(--lux-text-muted,#9aa0a6);padding-left:11px">↓</span>
        <span style="padding:5px 9px;border-radius:6px;background:var(--lux-move-bg,#2a3544);color:var(--lux-move-fg,#9bd3ff);border:1px solid var(--lux-move-border,#3d5a78)"><strong>AI lanes</strong> — read · extract · check · <em>propose</em> (your move)</span>
        <span aria-hidden="true" style="color:var(--lux-text-muted,#9aa0a6);padding-left:11px">↓ <span style="font-size:var(--lux-fs-xs, 0.8rem)">drafts only — never applied on their own</span></span>
        <span style="padding:5px 9px;border-radius:6px;background:var(--lux-check-bg,#3a3520);color:var(--lux-check-fg,#ffe08a);border:1px solid var(--lux-check-border,#7a6520)"><strong>You decide &amp; steer</strong> — accept / reject, and aim the loop (below)</span>
        <span aria-hidden="true" style="color:var(--lux-text-muted,#9aa0a6);padding-left:11px">↓ <span style="font-size:var(--lux-fs-xs, 0.8rem)">approved decisions only</span></span>
        <span style="padding:5px 9px;border-radius:6px;background:var(--lux-go-bg,#1f4f3a);color:var(--lux-go-fg,#b7f0d2);border:1px solid var(--lux-go-border,#2f7a5a)"><strong>One source of truth</strong> — drives every timeline, badge &amp; colour → gates → <em>Issue</em></span>
      </div>
      <figcaption style="font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa0a6);margin-top:5px">
        §5.1 gate colours (not tab hues): grey = nothing yet · blue = your move · amber = check it · green = good to go. Your STEP / IFC files are never silently edited.
      </figcaption>
    </figure>
    <p class="help-rationale">
      <strong style="color:var(--lux-text,#e8eaed)">How you steer the AI (your runtime controls).</strong>
      A fleet of AI lanes does the reading and drafting; you keep every decision
      and aim the loop at <em>your</em> problem — live, without code or redeploy:
    </p>
    <table class="help-buttons">
      <tbody>
        <tr><td><strong>Co-pilot (AE loop)</strong></td><td>Free-form direction and questions, scoped to a project or scene; it reads your run context (readiness, proposals, the part you clicked). <em>Aims the fleet at your problem, not a generic one.</em></td></tr>
        <tr><td><strong>Parameters</strong></td><td>Attach your saved STEP parameters (versioned, detachable) to a submission so proposals build to your spec. <em>Output matches your standard.</em></td></tr>
        <tr><td><strong>Decision Space (Decide home)</strong></td><td>Accept / Reject what holds this bid, with one reason. The OE Co-Pilot card and drive HUD also say <strong>Decide · N prepared</strong> with per-row Accept (leave = defer). Vendor Links (Menu) pairs parts with products after types exist. Old Governance (leftover) → Proposals is Chat-only. <em>Only changes you trust become real.</em></td></tr>
        <tr><td><strong>Cost meter</strong></td><td>Live spend as the lanes run. <em>Stay inside budget.</em></td></tr>
        <tr><td><strong>Release gates</strong></td><td>Hold anything risky until a person signs off. <em>Nothing unsafe ships.</em></td></tr>
      </tbody>
    </table>
    <p class="help-rationale">
      <strong style="color:var(--lux-text,#e8eaed)">What this bid generated — ask Chat file transformer.</strong>
      Outputs names CSV · STEP · envelope-DXF as of the live snapshot. Authored DWG/DXF
      stay people's work. Not a reuse-ratio dashboard. Never invent FIT zeroes.
      Three monitors: Pattern (Loop Monitor state) · Problem (Platform Command)
      · Xeokit (As of now).
    </p>
  </section>
${HELP_SOS_SECTION_HOST_HTML}
${axoCadenceHelpHtml()}

  <section class="help-section help-role">
    <h5>Who this is for (your role)</h5>
    <p>
      This tool is built around one role: the person who owns the
      <strong>DFMA digital construction workflow</strong> — taking a design
      and turning it into manufacturable, fabrication-ready, orderable
      building parts, then keeping design, the shop, and site all working
      off the same coordinated package. Estimators, document controllers,
      and reviewers use a subset of the same screens. If the DFMA workflow
      is your job, here is how the day-to-day work maps onto the panels:
    </p>
    <table class="help-buttons">
      <tbody>
        <tr><td><strong>Develop the DFMA workflow</strong></td><td>Make parts simpler and cheaper to fabricate and assemble. <em>Reuse galaxy</em> and the <em>STEP library</em> show where the same part repeats, so you can standardise it and cut fabrication complexity.</td></tr>
        <tr><td><strong>Manage dimensions (DIM)</strong></td><td>Hold accuracy, tolerance, and version consistency across parts. <em>Docs</em> flags any drawing marked <em>Replaced</em>, and <em>Publish</em> freezes one agreed version so nobody builds off a stale dimension.</td></tr>
        <tr><td><strong>Translate design intent into parts</strong></td><td>Go from drawings to parametric component definitions and manufacturing-ready geometry. <em>STEP library</em> shows every layer of each part — BOQ line, 3D entity, fab file, history rate.</td></tr>
        <tr><td><strong>Generate STEP / fabrication outputs</strong></td><td>Produce and release the STEP files a shop or CNC machine builds from. <em>STEP Decisions</em> is the approval queue that hands that geometry to the shop.</td></tr>
        <tr><td><strong>Develop the BOM &amp; order data</strong></td><td>Structure the bill of materials and procurement data for ordering and supply. <em>STEP library</em> and <em>Data</em> carry the quantities, item codes, and rates the supply chain needs.</td></tr>
        <tr><td><strong>Support assembly sequencing</strong></td><td>Plan modular construction and the order parts go together — biased, per the rule above, toward keeping structure ready for finishes without delay.</td></tr>
        <tr><td><strong>Coordinate the teams</strong></td><td>Keep design, manufacturing, and site on one structured package. <em>Withdraw / Deliverables</em> issues and pulls back what you hand out; the <em>AI helper</em> answers with citations so everyone trusts the same source.</td></tr>
      </tbody>
    </table>
  </section>

  <section class="help-section help-colour-key">
    <h5>How the colours work (the same in every view)</h5>
    <p>
      Colour always means the same thing here — on the gates at the top,
      the badges in the cost table, and the pills along the bottom strip.
      Learn it once and you can read any screen at a glance:
    </p>
    <ul style="list-style:none;padding:0;margin:6px 0 0;display:grid;gap:6px">
      <li>
        <span style="display:inline-block;min-width:58px;text-align:center;padding:1px 7px;border-radius:999px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;background:var(--lux-go-bg,#1f4f3a);color:var(--lux-go-fg,#b7f0d2);border:1px solid var(--lux-go-border,#2f7a5a)">GREEN</span>
        Good to go — ready, the current drawing, an exact history-rate
        match, a <em>Go</em> gate, a <em>Fab-ready</em> row.
      </li>
      <li>
        <span style="display:inline-block;min-width:58px;text-align:center;padding:1px 7px;border-radius:999px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;background:var(--lux-check-bg,#3a3520);color:var(--lux-check-fg,#ffe08a);border:1px solid var(--lux-check-border,#7a6520)">AMBER</span>
        Check it — on hold or watch, a drawing/spec that needs review, a
        material-level (approximate) rate, a <em>Hold</em> gate.
      </li>
      <li>
        <span style="display:inline-block;min-width:58px;text-align:center;padding:1px 7px;border-radius:999px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;background:var(--lux-act-bg,#5c2323);color:var(--lux-act-fg,#ffb4b4);border:1px solid var(--lux-act-border,#cc5555)">RED</span>
        Act now — a failed check, a <em>Replaced</em> (stale) drawing, an
        error, a <em>No-go</em> gate.
      </li>
      <li>
        <span style="display:inline-block;min-width:58px;text-align:center;padding:1px 7px;border-radius:999px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;background:var(--lux-move-bg,#2a3544);color:var(--lux-move-fg,#9bd3ff);border:1px solid var(--lux-move-border,#3d5a78)">BLUE</span>
        Your move — the main button to press (<em>Upload</em>, <em>Ask</em>,
        <em>Open</em>, <em>Save &amp; connect</em>) and the panel you have open.
      </li>
      <li>
        <span style="display:inline-block;min-width:58px;text-align:center;padding:1px 7px;border-radius:999px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;background:var(--lux-idle-bg,#1f232a);color:var(--lux-idle-fg,#c5c8cc);border:1px solid var(--lux-idle-border,#3a3f48)">GREY</span>
        Nothing yet — no history on file, a control switched off, an
        unknown status.
      </li>
      <li>
        <span style="display:inline-block;min-width:58px;text-align:center;padding:1px 7px;border-radius:999px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;background:var(--lux-human-bg,#3a2a4a);color:var(--lux-human-fg,#d6c1ff);border:1px solid var(--lux-human-border,#8a6acb)">PURPLE</span>
        A person decided — a human override set by hand, not by the system.
      </li>
    </ul>
  </section>

  <section class="help-section">
    <h5>Where everything lives: the Menu</h5>
    <p>
      Most tools live behind the <em>Menu</em> button (the <em>≡ Menu</em>
      control on the top bar). Click it to open the drawer, then pick a
      panel: <em>Versions</em> to open a published bid, <em>Bid
      Upload</em> to add a live package, <em>Archive</em> to add historical
      pricing files, <em>STEP library</em> to browse the bill of materials,
      <em>Reuse galaxy</em> to see how often each part repeats, <em>EA</em>
      for run governance, and <em>About</em> for this page. Always-visible
      boxes around the 3D view cover parameters, ingest, and the AI helper.
    </p>
    <table class="help-buttons">
      <tbody>
        <tr>
          <td><strong>Bid Upload (Live)</strong></td>
          <td>Use this for live project files (drawings, IFC, BOQ, specs). It creates a coordinated package and can trigger publish processing.</td>
        </tr>
        <tr>
          <td><strong>Archive (Historical Pricing)</strong></td>
          <td>Use this for old commercial files and historical pricing references. It feeds suggested rates only and never starts a publish.</td>
        </tr>
      </tbody>
    </table>
  </section>

  <section class="help-section">
    <h5>What each button does</h5>
    <p class="help-rationale">
      Buttons are grouped by the tab they live on. Tab hues mark the climb
      (<span style="color:var(--lux-stage-feed,#3fb6b6)">teal Feed</span> ·
      <span style="color:var(--lux-stage-formations,#4a90e2)">blue Formations</span> ·
      <span style="color:var(--lux-stage-decide,#a06cd5)">purple Decide</span> ·
      <span style="color:var(--lux-stage-detail,#e0883a)">orange Detail</span>).
      Green / amber / red stay §5.1 gates — not a second stage map.
    </p>
    <table class="help-buttons">
      <tbody>
        <tr><td colspan="2" style="padding:7px 8px;font-weight:700;font-size:var(--lux-fs-xs, 0.8rem);background:var(--lux-stage-feed-tint,rgba(63,182,182,0.14));color:var(--lux-stage-feed,#3fb6b6);border-radius:3px">Bring in · Feed</td></tr>
        <tr><td><strong>Chat → Settings</strong></td><td>Sign in with Microsoft to connect. Advanced settings are for IT only.</td></tr>
        <tr><td><strong>Bid Upload (Live)</strong></td><td>Upload a new bid — drop drawings, specs, IFC, and BOQ Excel together. Produces one coordinated package and can trigger publish processing.</td></tr>
        <tr><td><strong>Archive (Historical Pricing)</strong></td><td>Drop old commercial Excel files here. Feeds the <em>suggested rate</em> history only — it <strong>never</strong> starts a publish.</td></tr>
        <tr><td><strong>Files</strong></td><td>Upload log for a project/bid — what arrived, when, and its processing status.</td></tr>
        <tr><td><strong>Publish</strong> (Ingest)</td><td>Request reprocess starts a dry. Approve on Platform Command writes the live package. Open appears after that — not when the dry finishes.</td></tr>

        <tr><td colspan="2" style="padding:7px 8px;font-weight:700;font-size:var(--lux-fs-xs, 0.8rem);background:var(--lux-stage-formations-tint,rgba(74,144,226,0.14));color:var(--lux-stage-formations,#4a90e2);border-radius:3px">Understand · Formations</td></tr>
        <tr><td><strong>Versions</strong></td><td>Browse every project and its published bids. Click <em>Open</em> on the newest one — the 3D model loads with the cost table beside it.</td></tr>
        <tr><td><strong>Docs</strong></td><td>Document Control: which drawings and specs are <span style="color:var(--lux-go-fg, #8fd9a6)">current</span> and which are <span style="color:var(--lux-act-fg, #ff9a9a)">Replaced</span> by a newer revision — so a stale drawing never gets used quietly.</td></tr>
        <tr><td><strong>STEP library</strong></td><td><strong>This bid</strong> shows one row per thing with every layer beside it; <strong>Library growth</strong> shows recurring geometry across published bids. A .stp preview is not types. After authored Promote, GPS is Loop Monitor, not Platform Command. Publish compresses types first; Vendor Links attach products and prices afterward.</td></tr>
        <tr><td><strong>Loop Monitor</strong></td><td>Formations — Pattern and Promote Formless kits. After Promote, stay here (pre-Detail). Platform Command is Issue · Detail.</td></tr>
        <tr><td><strong>Data</strong></td><td>Side panel with download links, the BOQ, and scope tables for the open snapshot.</td></tr>
        <tr><td><strong>Reuse galaxy</strong></td><td>A map of every manufacturable type, sized by how often it's used and coloured by reuse class, with merge suggestions and a vendor/assembly rollup.</td></tr>
        <tr><td><strong>Chat</strong></td><td>${HELP_CHAT_ROW}</td></tr>

        <tr><td colspan="2" style="padding:7px 8px;font-weight:700;font-size:var(--lux-fs-xs, 0.8rem);background:var(--lux-stage-decide-tint,rgba(160,108,213,0.16));color:var(--lux-stage-decide,#a06cd5);border-radius:3px">Decide · gate</td></tr>
        <tr><td><strong>Decision Space</strong></td><td>The Decide home — what holds this bid. Accept / Reject with one reason. The OE card and drive HUD also say <strong>Decide · N prepared</strong> with per-row Accept (leave = defer). Approve is Withdraw (Detail).</td></tr>
        <tr><td><strong>Vendor Links</strong></td><td>Menu panel — Accept / Reject / Defer vendor links after types exist. Not the Decide home.</td></tr>
        <tr><td><strong>Governance → Proposals</strong></td><td>Leftover panel — same Accept / Reject / Defer. Not the Decide home.</td></tr>
        <tr><td><strong>Governance → Metrics (gates)</strong></td><td>Leftover §5.1 gates: green healthy, amber watch, red act. Soft gates warn. Not tab hues.</td></tr>

        <tr><td colspan="2" style="padding:7px 8px;font-weight:700;font-size:var(--lux-fs-xs, 0.8rem);background:var(--lux-stage-detail-tint,rgba(224,136,58,0.14));color:var(--lux-stage-detail,#e0883a);border-radius:3px">Issue · Detail</td></tr>
        <tr><td><strong>Platform Command</strong></td><td>Clear FFF WIP. Yellow owns the click. Approve stays in Withdraw.</td></tr>
        <tr><td><strong>STEP Decisions</strong></td><td>Fab handoff after types. Confirm to release or Waive. "Not enabled on this site" = flag off, not an empty queue.</td></tr>
        <tr><td><strong>Outputs</strong></td><td>Look only. An empty folder names its reason: never processed · minted nothing · role-hidden · phase-empty.</td></tr>
        <tr><td><strong>Deliverables</strong></td><td>Withdraw = release. Outputs = look. You still click Approve.</td></tr>

        <tr><td colspan="2" style="padding:7px 8px;font-weight:700;font-size:var(--lux-fs-xs, 0.8rem);background:var(--lux-idle-bg,#1f232a);color:var(--lux-idle-fg,#c5c8cc);border-radius:3px">Move around</td></tr>
        <tr><td><strong>≡ Menu</strong></td><td>Opens the drawer that holds every panel above.</td></tr>
        <tr><td><strong>Many bids, one team</strong></td><td>Every bid lives under <em>luxon/mdcc/&lt;bid&gt;</em> (e.g. <em>pilot-1</em>). One person owns a bid's uploads at a time; publishes queue one-at-a-time per bid (a second publish waits its turn — your files are safe). Decisions show up live for colleagues on the same bid.</td></tr>
        <tr><td><strong>About / Help</strong></td><td>This page.</td></tr>
        <tr><td><strong>View + camera (top bar)</strong></td><td>Switch view mode (Architecture / Structure / Manufacturing / Installation) and snap the camera (Top / Iso / Front / Right / Fit).</td></tr>
      </tbody>
    </table>
  </section>

  <section class="help-section">
    <h5>When you need a word</h5>
    <p class="help-rationale">How we talk is verbs and nouns — Chat looks, yellow drives. This list is lookup only.</p>
    <dl class="help-glossary">
      <dt>Look</dt>
      <dd>Chat reads the live climb. It does not click for you.</dd>
      <dt>Drive</dt>
      <dd>Yellow What's next names Do this #1. That is the click.</dd>
      <dt>Unlock</dt>
      <dd>Issues move through Feed · Formations · Detail on different paths.</dd>
      <dt>Mint</dt>
      <dd>Feed keeps making types. Mint can continue after Promote.</dd>
      <dt>Promote</dt>
      <dd>Opens Formations (Loop Monitor) while Feed mint continues.</dd>
      <dt>Approve</dt>
      <dd>You still click. Silence is not consent.</dd>
      <dt>Constipation</dt>
      <dd>The one lock-step file. Dissolved: not wait-for-all-Feed.</dd>

      <dt>OC / Offsite Components</dt>
      <dd>Platform grammar: Structural · MEP · ID on Form · Formless · Fix.
        Foundation and civil stay on site. Chat: <em>what is oc</em> /
        <em>offsite components</em>. SOS mint stays Interior DFMA.</dd>

      <dt>BOQ</dt>
      <dd>Bill of Quantities. The line-by-line cost table for a bid.
        Each line says <em>what</em>, <em>how much</em>, and
        <em>at what rate</em>.</dd>

      <dt>IFC</dt>
      <dd>A standard 3D model file that carries building meaning
        (this is a wall, this is a beam) on top of geometry. It is
        what the 3D viewer here shows.</dd>

      <dt>Supersede</dt>
      <dd>A drawing or spec is <em>superseded</em> when a newer
        revision of the same drawing exists. Old one stays on record;
        the new one is what the bid should be using.</dd>

      <dt>Publish</dt>
      <dd>The moment the system freezes one version of "what's
        current" for a bid — every drawing revision, every BOQ line,
        every spec. After publishing you can keep editing, but the
        published bid doesn't change. That's the version your
        team and your client should both be reading.</dd>

      <dt>Suggested rate (history)</dt>
      <dd>The rate column shown in the cost table that pulls from old
        projects you've fed into Historical Pricing Only. A
        <span style="color:var(--lux-go-fg, #8fd9a6)">green</span> badge means an exact
        match on item code; an <span style="color:var(--lux-check-fg, #f6c177)">amber</span>
        badge means a material-level average;
        <span style="color:var(--lux-text-muted, #9aa0a6)">grey</span> means no history. Always
        advisory — it never overwrites your priced BOQ.</dd>

      <dt>Citation tokens like <code>[doc:...]</code> or <code>[mat:...]</code></dt>
      <dd>When the AI helper answers, it tags the source it used —
        a specific drawing, BOQ line, or material in the history
        database. If an answer has no citation tokens, treat it as
        the helper guessing and double-check it yourself.</dd>

      <dt>Reuse galaxy</dt>
      <dd>A picture of your manufacturing vocabulary. Each bubble is a
        manufacturable type; bigger means it is used more, and the colour
        says whether it repeats across the building (<em>catalogue</em>),
        within one area (<em>reusable</em>), or is a one-off
        (<em>bespoke</em>). Fewer distinct types is cheaper to build.</dd>

      <dt>Part type / part-file library</dt>
      <dd>A stable identity for "the same part" that survives across bids,
        derived from its shape. It lets the system reuse a known part —
        and its fabrication file — instead of redrawing it. Each part type
        points at the STEP file you can hand a fabricator.</dd>

      <dt>Vendor options</dt>
      <dd>For each part type, the shops that <em>can</em> build it — ranked
        by whether they have built it before and their on-time record.</dd>

      <dt>Assembly</dt>
      <dd>A group of parts that recur together as one unit (a truss, a
        framed panel, a module). The system spots these automatically so
        repeated assemblies can be standardised.</dd>

      <dt>STEP / Fab-ready</dt>
      <dd>STEP is the fabrication-geometry file a shop machines from. A row
        is <em>Fab-ready</em> when its STEP file is linked. The IFC model
        stays the coordination view; STEP is the shop hand-off.</dd>

      <dt>DFMA</dt>
      <dd>Design for Manufacturing and Assembly — shaping the design so parts
        are simple to fabricate and quick to put together: fewer distinct
        parts, more repeats, fewer operations on site.</dd>

      <dt>BOM</dt>
      <dd>Bill of Materials. The structured list of every part and quantity
        needed to build and order. The BOQ is the priced <em>cost</em> view;
        the BOM is the buildable/orderable <em>parts</em> view drawn from the
        same data.</dd>

      <dt>DIM (dimensional information)</dt>
      <dd>The measured sizes, tolerances, and revisions of each part. Keeping
        DIM consistent means the dimension on the drawing, the 3D model, and
        the fab file all agree — which is exactly what <em>Publish</em> and
        <em>Docs</em> protect.</dd>
    </dl>
  </section>
`;

/**
 * Mount the Help panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl  - container element (styled in index.html)
 * @param {HTMLButtonElement} opts.toggleBtn  - toolbar button that opens/closes it
 * @param {boolean} [opts.openByDefault=false]  - if true, panel is visible on
 *   first paint (used for the first-ever visit so users land on the explainer
 *   instead of an empty viewport)
 * @param {Storage} [opts.storage]  - storage for first-run progress; defaults
 *   to window.localStorage. Injectable for tests.
 * @param {() => boolean} [opts.isSignedIn]  - unused; kept so callers do not
 *   break. The one book is always visible (findability).
 * @param {string} [opts.manualHref]  - PDF override for tests.
 */
export function mountHelpPanel({
  panelEl,
  toggleBtn,
  openByDefault = false,
  storage,
  isSignedIn: _isSignedIn,
  manualHref,
} = {}) {
  if (!panelEl || !toggleBtn) return { dispose: () => {} };

  // One static literal block. No interpolation, no user input touches
  // this string, so it's safe to assign via innerHTML. Translation happens
  // per text node (sweepDom) rather than by phrase-splicing the HTML string,
  // so a paragraph either translates whole or stays clean English — never a
  // mangled mix of the two.
  panelEl.innerHTML = HELP_HTML;
  sweepDom(panelEl);
  const disposeSos = mountHelpSosSection(panelEl);

  // The Organization Manual door comes FIRST — before the operating premise. Field
  // 2026-09-08: a person could not find the manual because it sat under the disclaimer
  // under a house-noun label.
  const handyHost = document.createElement("div");
  handyHost.id = "help-org-manual";
  const premise = panelEl.querySelector(".help-premise");
  if (premise) {
    premise.insertAdjacentElement("beforebegin", handyHost);
  } else {
    panelEl.prepend(handyHost);
  }
  appendOrgManualHandy(handyHost, { tr, pdfHref: manualHref });
  const handyFace = handyHost.querySelector("[data-org-manual-handy-face]");
  if (handyFace) {
    handyFace.textContent = String(handyFace.textContent || "").replace(
      "· Process ·",
      "· turn into rows (Process) ·",
    );
  }
  if (!handyHost.querySelector("[data-role='org-manual-arrive']")) {
    const arrive = document.createElement("p");
    arrive.dataset.role = "org-manual-arrive";
    arrive.textContent = tr("Arrive — this screen is the one book, not a bid");
    handyHost.prepend(arrive);
  }
  if (!handyHost.querySelector("[data-role='org-manual-next']")) {
    const next = document.createElement("button");
    next.type = "button";
    next.dataset.role = "org-manual-next";
    next.textContent = tr("Next");
    const result = document.createElement("p");
    result.dataset.role = "org-manual-q4";
    result.textContent = tr("You are being sent to the one book.");
    next.addEventListener("click", () => {
      for (const n of handyHost.querySelectorAll("[data-luxon-highlight]")) {
        n.removeAttribute("data-luxon-highlight");
      }
      next.setAttribute("data-luxon-highlight", "1");
      result.hidden = false;
      result.textContent = tr("You are being sent to the one book.");
    });
    const arrive = handyHost.querySelector("[data-role='org-manual-arrive']");
    if (arrive) {
      arrive.insertAdjacentElement("afterend", result);
      arrive.insertAdjacentElement("afterend", next);
    } else {
      handyHost.prepend(next, result);
    }
  }

  // Upgrade the static workflow list into the interactive first-run guide.
  // Progress persists across sessions so a returning operator sees where
  // they left off. The static <ol> stays as the no-JS fallback until this
  // runs and replaces the host's contents.
  const store =
    storage || (typeof window !== "undefined" ? window.localStorage : null);
  const guideHost = panelEl.querySelector("#help-first-run-guide");
  const unsubscribers = [];
  if (guideHost) {
    const jump = makeButton({
      label: tr("Next — open the first-run checklist"),
      variant: "primary",
      className: "help-jump-checklist",
      onClick: () => {
        const result = panelEl.querySelector("[data-role='help-q4']");
        if (result) {
          result.hidden = false;
          result.textContent = tr("You are being sent to the checklist.");
        }
        jump.removeAttribute("data-luxon-highlight");
        const nextOpen = guideHost.querySelector(".first-run-guide-next-open");
        if (nextOpen) nextOpen.setAttribute("data-luxon-highlight", "1");
        try {
          scrollIntoViewRespectingMotion(guideHost, { block: "start" });
        } catch {
          /* jsdom / reduced motion */
        }
      },
    });
    const firstRunQ4 = document.createElement("p");
    firstRunQ4.dataset.role = "first-run-q4";
    firstRunQ4.textContent = tr("You are being sent to the checklist.");
    const placeFirstRunLiteracy = () => {
      const header = guideHost.querySelector(".first-run-guide-header");
      if (firstRunQ4.parentNode !== guideHost) {
        if (header) header.insertAdjacentElement("afterend", firstRunQ4);
        else guideHost.insertBefore(firstRunQ4, guideHost.firstChild);
      }
      if (jump && jump.parentNode !== guideHost) {
        if (header) header.insertAdjacentElement("afterend", jump);
        else guideHost.insertBefore(jump, guideHost.firstChild);
      }
    };
    if (jump) {
      jump.setAttribute("data-luxon-highlight", "1");
      jump.style.margin = "0 0 10px";
    }
    const helpQ4 = panelEl.querySelector("[data-role='help-q4']");
    if (helpQ4) {
      helpQ4.hidden = false;
      helpQ4.textContent = tr("You are being sent to the checklist.");
    }
    let doneIds = loadDoneIds(store);
    const rerender = () => {
      renderFirstRunGuide(guideHost, {
        doneIds,
        onToggle: (id, on) => {
          doneIds = saveDoneIds(store, toggleDoneId(doneIds, id, on));
          rerender();
        },
      });
      placeFirstRunLiteracy();
    };
    rerender();

    // One orientation door (design pass): both tours are the same coach at
    // two lengths — say so, so they stop reading as competing guides.
    const tourCaption = document.createElement("div");
    tourCaption.className = "help-orientation-caption";
    tourCaption.textContent = tr(
      "Orientation — one tour, two lengths: Guided run spotlights the controls; Workspace tour walks the engine end-to-end. Both are maps — yellow What's next stays the GPS.",
    );
    tourCaption.setAttribute(
      "style",
      "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad);margin-bottom:6px;line-height:1.4",
    );
    guideHost.parentElement?.insertBefore(tourCaption, guideHost);

    // "Start guided run" — kick off the interactive coach. main.js owns the
    // overlay; we just ask over the bus so this panel stays decoupled. The
    // button sits OUTSIDE the guide host (which renderFirstRunGuide rewrites).
    const startBtn = makeButton({
      label: tr("Start guided run"),
      variant: "ghost",
      className: "help-start-guided-run",
      onClick: () => {
        try {
          eventBus.publish("coach:start", { source: "help" });
        } catch {
          /* bus must never break the panel */
        }
      },
    });
    if (startBtn) {
      startBtn.style.marginBottom = "8px";
      guideHost.parentElement?.insertBefore(startBtn, guideHost);
    }

    // "Workspace tour" — the deepened sign-in -> connect SharePoint -> pull ->
    // run the loop -> send back walkthrough, ending in a functionality-eval
    // scorecard. Same decoupled bus hand-off; main.js owns the overlays.
    const tourBtn = makeButton({
      label: tr("Workspace tour"),
      variant: "ghost",
      className: "help-start-workspace-tour",
      title:
        "Walk the whole engine against your SharePoint workspace, then see the functionality evaluation.",
      onClick: () => {
        try {
          eventBus.publish("coach:start", {
            source: "help",
            journey: "integration",
          });
        } catch {
          /* bus must never break the panel */
        }
      },
    });
    if (tourBtn) {
      tourBtn.style.margin = "0 0 8px 8px";
      guideHost.parentElement?.insertBefore(tourBtn, guideHost);
    }

    // Auto-tick: mark a step done the moment its real signal fires (or a coach
    // step completes). Writes the SAME doneIds store, so coach + manual ticks +
    // real work are one source of truth, and the checklist re-renders live.
    const markDone = (stepId) => {
      if (!stepId) return;
      const next = saveDoneIds(store, toggleDoneId(doneIds, stepId, true));
      if (next.length === doneIds.length) return; // unknown id or already done
      doneIds = next;
      rerender();
    };
    for (const [topic, stepId] of HELP_AUTO_TICK_TOPICS) {
      unsubscribers.push(eventBus.subscribe(topic, () => markDone(stepId)));
    }
    unsubscribers.push(
      eventBus.subscribe("coach:step_completed", (p) => markDone(p && p.stepId)),
    );
  }

  toggleBtn.addEventListener("click", () => {
    panelEl.classList.toggle("visible");
  });

  // Auto-dismiss when the user clicks any other toolbar button is
  // handled centrally by installToolbarTabBehavior() in main.js, which
  // closes every non-clicked panel on capture. We don't duplicate that
  // logic here -- doing so would race with the central handler.

  if (openByDefault) {
    panelEl.classList.add("visible");
  }

  return {
    dispose: () => {
      try {
        disposeSos();
      } catch {
        /* already gone */
      }
      for (const u of unsubscribers) {
        try {
          u();
        } catch {
          /* already gone */
        }
      }
      unsubscribers.length = 0;
      panelEl.innerHTML = "";
    },
  };
}
