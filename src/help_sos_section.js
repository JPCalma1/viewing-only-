/**
 * Help panel SOS section — decide-loop digits ≠ SOS rungs.
 * Upstream-first: one-liner + Versions / Loop Monitor / RCD / Chat pathways.
 * Full ladder + ONM bridge folded under "Full ladder (after pattern green)".
 */

import {
  SOS_LADDER,
  SOS_UPSTREAM_ONE_LINER,
  RCD_SQUEEZE_ONE_LINER,
  RCD_BID_PM_FACE,
  AS_BUILT_RICH_FACE,
  ONM_BRIDGE,
  FORMED_FORMLESS_ONE_LINER,
  FFF_GRAMMAR_FACE,
  FFF_LUXON_LAYERS_FACE,
  FFF_OFFSITE_SCOPE_FACE,
  FFF_OFFSITE_SCOPE_BRIDGE,
  FFF_DEPTH_STAGES_FACE,
  FFF_DEPTH_UNLOCK_FACE,
  CONSTRUCTION_UNLOCK_FACE,
  FINAL_CLARITY_FACE,
  OPPORTUNITY_ENGINEERING_FACE,
  OE_COPILOT_ALL_FACE,
  STAGING_AREAS_FACE,
  STAGING_QUESTION_FACE,
  ORIENTATION_UPLIFT_FACE,
  RUNTIME_GPS_FACE,
  CPC_RETIRED_FACE,
} from "./sos_doctrine.js";
import { STAGING_COLOR_FACE } from "./spine_stage_colors.js";
import { formatSosMenuMap } from "./sos_menu_map.js";
import { appendStageAreasHelp } from "./spine_stage_areas.js";
import { pathwayButton } from "./pathway_button.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import { appendFffArtefactOntology } from "./fff_artefact_ontology.js";
import { appendOrgClimbTalk } from "./org_climb_talk.js";
import { formatClimbWitnessLine, readClimbEvidence } from "./climb_evidence.js";
import { helpChatHintCoach } from "./oe_utterance_coach.js";
import { mountProjectAdminInvite } from "./project_admin_invite.js";
import { mountFieldNotesIssueFace } from "./panels/field_notes_issues_face.js";
import { bidContext } from "./state/stores.js";
import { tr } from "./i18n.js";

/** Static host markup injected into HELP_HTML. */
export const HELP_SOS_SECTION_HOST_HTML = `
  <section class="help-section help-sos" id="help-sos-section" data-help-sos="1">
    <h5></h5>
    <p class="help-rationale">
      <strong>Not the same as the four stage tabs above.</strong>
      Bring in = Feed · Understand = Formations · Decide = gate · Issue = Detail is a guide, not a lock.
      Authored Promote names Formations (Loop Monitor, not Platform Command).
      SOS is the Interior DFMA mint ladder (ID + MEP on envelopes) inside that loop (parts before mapping) — not a claim the platform is interiors-only. OC grammar is Structural · MEP · ID on FFF; foundation and civil stay on site.
    </p>
  </section>
`;

/**
 * Fill #help-sos-section with upstream pathways + folded full ladder / Menu map.
 * @param {HTMLElement|null|undefined} panelEl
 * @param {{ document?: Document }} [opts]
 * @returns {() => void}
 */
export function mountHelpSosSection(panelEl, opts = {}) {
  const doc = opts.document || panelEl?.ownerDocument || document;
  const host = panelEl?.querySelector?.("#help-sos-section");
  if (!host) return () => {};

  for (const node of [...host.querySelectorAll("[data-sos-dyn]")]) {
    node.remove();
  }

  const heading = host.querySelector("h5");
  if (heading) {
    heading.textContent = tr("Arrive — this screen is the mint-order reading, not a bid");
  }

  const next = doc.createElement("button");
  next.type = "button";
  next.dataset.sosDyn = "1";
  next.dataset.role = "help-sos-next";
  next.textContent = tr("Next — open the mint-order reading");
  const sosResult = doc.createElement("p");
  sosResult.dataset.sosDyn = "1";
  sosResult.dataset.role = "help-sos-q4";
  sosResult.textContent = tr("You are being sent to the mint-order reading.");
  next.addEventListener("click", () => {
    const panel = host.closest("#help_panel") || host;
    for (const n of panel.querySelectorAll("[data-luxon-highlight]")) {
      n.removeAttribute("data-luxon-highlight");
    }
    next.setAttribute("data-luxon-highlight", "1");
    sosResult.hidden = false;
    sosResult.textContent = tr("You are being sent to the mint-order reading.");
  });
  if (heading) {
    heading.insertAdjacentElement("afterend", sosResult);
    heading.insertAdjacentElement("afterend", next);
  } else {
    host.append(next, sosResult);
  }

  const one = doc.createElement("p");
  one.dataset.sosDyn = "1";
  one.textContent = tr(SOS_UPSTREAM_ONE_LINER);
  host.appendChild(one);

  const rcdSqueeze = doc.createElement("p");
  rcdSqueeze.dataset.sosDyn = "1";
  rcdSqueeze.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:4px 0 0";
  rcdSqueeze.textContent = tr(RCD_SQUEEZE_ONE_LINER);
  host.appendChild(rcdSqueeze);

  const rcdBidPm = doc.createElement("p");
  rcdBidPm.dataset.sosDyn = "1";
  rcdBidPm.dataset.rcdBidPm = "1";
  rcdBidPm.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:4px 0 0";
  rcdBidPm.textContent = tr(RCD_BID_PM_FACE);
  host.appendChild(rcdBidPm);

  const streams = doc.createElement("p");
  streams.dataset.sosDyn = "1";
  streams.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:4px 0 0";
  streams.textContent = tr(FORMED_FORMLESS_ONE_LINER);
  host.appendChild(streams);

  const grammar = doc.createElement("p");
  grammar.dataset.sosDyn = "1";
  grammar.dataset.fffGrammar = "1";
  grammar.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#e8eef8;margin:4px 0 0;font-weight:600";
  grammar.textContent = tr(FFF_GRAMMAR_FACE);
  grammar.title = tr(FFF_LUXON_LAYERS_FACE);
  host.appendChild(grammar);

  const oc = doc.createElement("p");
  oc.dataset.sosDyn = "1";
  oc.dataset.fffOffsiteScope = "1";
  oc.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#e8eef8;margin:4px 0 0;font-weight:600";
  oc.textContent = tr(FFF_OFFSITE_SCOPE_FACE);
  oc.title = tr(FFF_OFFSITE_SCOPE_BRIDGE);
  host.appendChild(oc);

  const oe = doc.createElement("p");
  oe.dataset.sosDyn = "1";
  oe.dataset.fffOe = "1";
  oe.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#e8eef8;margin:4px 0 0;font-weight:600";
  oe.textContent = tr(OPPORTUNITY_ENGINEERING_FACE);
  oe.title = tr(FINAL_CLARITY_FACE);
  host.appendChild(oe);

  const oeAll = doc.createElement("p");
  oeAll.dataset.sosDyn = "1";
  oeAll.dataset.oeCopilotAll = "1";
  oeAll.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:4px 0 0";
  oeAll.textContent = tr(OE_COPILOT_ALL_FACE);
  host.appendChild(oeAll);

  const depth = doc.createElement("p");
  depth.dataset.sosDyn = "1";
  depth.dataset.fffDepthStages = "1";
  depth.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#e8eef8;margin:4px 0 0;font-weight:600";
  depth.textContent = tr(FFF_DEPTH_STAGES_FACE);
  host.appendChild(depth);

  const unlock = doc.createElement("p");
  unlock.dataset.sosDyn = "1";
  unlock.dataset.fffDepthUnlock = "1";
  unlock.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:4px 0 0";
  unlock.textContent = tr(FFF_DEPTH_UNLOCK_FACE);
  host.appendChild(unlock);

  const construction = doc.createElement("p");
  construction.dataset.sosDyn = "1";
  construction.dataset.constructionUnlock = "1";
  construction.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:4px 0 0";
  construction.textContent = tr(CONSTRUCTION_UNLOCK_FACE);
  host.appendChild(construction);

  const orgTalk = doc.createElement("details");
  orgTalk.dataset.sosDyn = "1";
  orgTalk.dataset.orgClimbTalk = "1";
  orgTalk.style.cssText = "margin:8px 0 0;font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da";
  const orgSum = doc.createElement("summary");
  orgSum.style.cssText = "cursor:pointer;color:#9ecbff;font-weight:600";
  orgSum.textContent = tr("How we talk — verbs · nouns");
  orgTalk.appendChild(orgSum);
  appendOrgClimbTalk(orgTalk, { document: doc, tr });
  host.appendChild(orgTalk);

  // Milestone 3 witness — one muted line, never amber (Tip Slip), never invented.
  const witness = doc.createElement("p");
  witness.dataset.sosDyn = "1";
  witness.dataset.climbWitness = "1";
  witness.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin:4px 0 0";
  try {
    witness.textContent = tr(
      formatClimbWitnessLine(readClimbEvidence(bidContext.get?.() || null)),
    );
  } catch {
    witness.textContent = tr("Not checked yet");
  }
  host.appendChild(witness);
  const railJoin = doc.getElementById("luxon-tuesday-rail-catch-join");
  if (railJoin) {
    const j = railJoin.cloneNode(true);
    j.id = "luxon-help-catch-join";
    host.appendChild(j);
  }

  const asBuilt = doc.createElement("p");
  asBuilt.dataset.sosDyn = "1";
  asBuilt.dataset.asBuiltRich = "1";
  asBuilt.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:4px 0 0";
  asBuilt.textContent = tr(AS_BUILT_RICH_FACE);
  host.appendChild(asBuilt);

  const staging = doc.createElement("p");
  staging.dataset.sosDyn = "1";
  staging.dataset.stagingAreasFace = "1";
  staging.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#e8eef8;margin:4px 0 0;font-weight:600";
  staging.textContent = tr(STAGING_AREAS_FACE);
  staging.title = tr(STAGING_COLOR_FACE);
  host.appendChild(staging);

  const color = doc.createElement("p");
  color.dataset.sosDyn = "1";
  color.dataset.stagingColorFace = "1";
  color.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin:2px 0 0";
  color.textContent = tr(STAGING_COLOR_FACE);
  host.appendChild(color);

  const ask = doc.createElement("p");
  ask.dataset.sosDyn = "1";
  ask.dataset.stagingQuestionFace = "1";
  ask.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin:2px 0 0";
  ask.textContent = tr(STAGING_QUESTION_FACE);
  host.appendChild(ask);

  const orient = doc.createElement("p");
  orient.dataset.sosDyn = "1";
  orient.dataset.orientationUplift = "1";
  orient.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin:2px 0 0";
  orient.textContent = tr(ORIENTATION_UPLIFT_FACE);
  host.appendChild(orient);

  const gps = doc.createElement("p");
  gps.dataset.sosDyn = "1";
  gps.dataset.runtimeGps = "1";
  gps.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin:2px 0 0";
  gps.textContent = tr(RUNTIME_GPS_FACE);
  host.appendChild(gps);

  const cpc = doc.createElement("p");
  cpc.dataset.sosDyn = "1";
  cpc.dataset.cpcRetired = "1";
  cpc.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin:2px 0 0";
  cpc.textContent = tr(CPC_RETIRED_FACE);
  host.appendChild(cpc);

  const layers = doc.createElement("p");
  layers.dataset.sosDyn = "1";
  layers.dataset.fffLuxonLayers = "1";
  layers.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin:2px 0 0";
  layers.textContent = tr(FFF_LUXON_LAYERS_FACE);
  host.appendChild(layers);

  // File language across FFF — folded so Help doesn't grow another wall.
  const ontology = doc.createElement("details");
  ontology.dataset.sosDyn = "1";
  ontology.dataset.fffArtefactOntologyDetails = "1";
  ontology.style.cssText = "margin:4px 0 0;font-size:var(--lux-fs-xs, 0.8rem);color:#a8b0ba";
  const ontologySummary = doc.createElement("summary");
  ontologySummary.style.cssText = "cursor:pointer;color:#9ecbff";
  ontologySummary.textContent = tr("Physical FFF items — evidence files");
  ontology.appendChild(ontologySummary);
  appendFffArtefactOntology(ontology, { document: doc, tr });
  host.appendChild(ontology);

  const actions = doc.createElement("div");
  actions.dataset.sosDyn = "1";
  actions.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin:8px 0";
  for (const panelId of ["versions", "loop_monitor", "rcd", "chat"]) {
    actions.appendChild(
      pathwayButton(doThisPathwayLabel(panelId), { id: panelId }, { document: doc }),
    );
  }
  host.appendChild(actions);

  appendStageAreasHelp(host, { document: doc, tr });

  const full = doc.createElement("details");
  full.dataset.sosDyn = "1";
  full.dataset.helpSosFullLadder = "1";
  full.style.cssText = "margin:4px 0 8px;font-size:var(--lux-fs-xs, 0.8rem);color:#b9c1cc";
  const fullSummary = doc.createElement("summary");
  fullSummary.style.cssText = "cursor:pointer;color:#9ecbff";
  fullSummary.textContent = tr("Full ladder (after pattern green)");
  full.appendChild(fullSummary);

  const ol = doc.createElement("ol");
  ol.dataset.helpSosLadder = "1";
  ol.style.cssText = "margin:6px 0 8px;padding-left:1.2em;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.45;color:#b9c1cc";
  SOS_LADDER.forEach((step) => {
    const li = doc.createElement("li");
    li.textContent = `${step.label} — ${step.short}`;
    ol.appendChild(li);
    if (step.id === "pattern_family") {
      const onm = doc.createElement("li");
      onm.style.listStyle = "none";
      onm.style.marginLeft = "-0.2em";
      onm.style.color = "#9ecbff";
      onm.textContent = `★ Aggregation plan / ONM (②→③) — ${tr("not a scored rung")}. ${ONM_BRIDGE}`;
      ol.appendChild(onm);
      const ff = doc.createElement("li");
      ff.style.listStyle = "none";
      ff.style.marginLeft = "-0.2em";
      ff.style.color = "#b9c1cc";
      ff.textContent = `· ${tr("Form · Formless · Fix")} — ${tr(FORMED_FORMLESS_ONE_LINER)}`;
      ol.appendChild(ff);
    }
  });
  full.appendChild(ol);
  host.appendChild(full);

  const details = doc.createElement("details");
  details.dataset.sosDyn = "1";
  details.dataset.helpSosMap = "1";
  details.style.cssText = "margin:4px 0 8px;font-size:var(--lux-fs-xs, 0.8rem);color:#b9c1cc";
  const summary = doc.createElement("summary");
  summary.style.cssText = "cursor:pointer;color:#9ecbff";
  summary.textContent = tr("Menu map (decide loop × SOS)");
  details.appendChild(summary);

  const map = doc.createElement("pre");
  map.style.cssText =
    "margin:0 0 8px;padding:8px;white-space:pre-wrap;font:10px/1.4 ui-monospace,monospace;background:rgba(0,0,0,0.25);border-radius:6px;color:#b9c1cc";
  map.textContent = tr(formatSosMenuMap());
  details.appendChild(map);
  host.appendChild(details);

  const chatHint = doc.createElement("p");
  chatHint.dataset.sosDyn = "1";
  chatHint.className = "help-rationale";
  chatHint.style.marginTop = "8px";
  chatHint.textContent = tr(helpChatHintCoach());
  host.appendChild(chatHint);

  mountProjectAdminInvite(host, { document: doc });
  let faceCancelled = false;
  mountFieldNotesIssueFace(host, { document: doc, cancelled: () => faceCancelled });
  _glossSosPaint(host);

  return () => {
    faceCancelled = true;
    for (const node of [...host.querySelectorAll("[data-sos-dyn]")]) {
      node.remove();
    }
  };
}

/** Help paint only — FACE constants stay. House nouns sit in ( ) after a plain meaning. */
function _glossSosPaint(host) {
  const pairs = [
    ["RCD¹", "design intent (RCD)"],
    ["RCD1", "design intent (RCD)"],
    ["RCD", "design intent (RCD)"],
    ["Formless", "surface path (Formless)"],
    ["Process", "turn into rows (Process)"],
    ["Feed", "bring in (Feed)"],
    ["FFF", "depths (FFF)"],
    ["SOS", "mint order (SOS)"],
    ["ONM", "naming (ONM)"],
    ["OE", "opportunity (OE)"],
    ["DFMA", "mint (DFMA)"],
    ["Leftover", "Old names (leftover)"],
    ["leftover", "old names (leftover)"],
  ];
  const walk = host.ownerDocument.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const n of nodes) {
    let s = n.nodeValue;
    if (!s || !/[A-Za-z]/.test(s)) continue;
    for (const [a, b] of pairs) {
      const flags = a === "SOS" || a === "leftover" ? "gi" : "g";
      const re = a.startsWith("RCD") && a.length > 3 ? null : new RegExp(`\\b${a}\\b`, flags);
      let out = "";
      let i = 0;
      while (i < s.length) {
        if (s[i] === "(") {
          const j = s.indexOf(")", i);
          if (j < 0) {
            out += s.slice(i);
            break;
          }
          out += s.slice(i, j + 1);
          i = j + 1;
          continue;
        }
        let k = s.indexOf("(", i);
        if (k < 0) k = s.length;
        let c = s.slice(i, k);
        c = re ? c.replace(re, b) : c.split(a).join(b);
        out += c;
        i = k;
      }
      s = out;
    }
    n.nodeValue = s;
  }
}
