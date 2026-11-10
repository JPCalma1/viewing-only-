/**
 * FFF file tray — inside Platform Command (not a Menu twin).
 *
 * Evidence gather for physical Form · Formless · Fix items next to the
 * Shared problem board. Evidence-only; empty is honest. Never a document
 * taxonomy; Fix = fittings, not PDFs.
 */

import { tr } from "./i18n.js";
import { doorHasWork, EMPTY_CONTENT_HONEST } from "./door_has_work.js";
import { pathwayButton } from "./pathway_button.js";
import { summarizeFormedFormlessStreams } from "./formed_formless.js";
import {
  FFF_ARTEFACT_ONTOLOGY_FACE,
  FFF_ARTEFACT_TRACE_LINE,
  FFF_FILE_TRAY_FACE,
  FFF_FILE_TRAY_BRIDGE,
  FFF_WIP_OPEN_LABEL,
} from "./sos_doctrine.js";
import { fffWipBoardProblems, hasFffWipOwed } from "./platform_fff_wip.js";
import { fffDepthStageColor } from "./fff_depth_stages.js";
import { pullReadings, pullLineForF } from "./fff_gravity.js";
import { getFffLensSpec, setActiveFffLens } from "./fff_isolation_lens.js";

const STYLE_ID = "luxon-fff-file-tray-styles";

export { FFF_FILE_TRAY_FACE };

/** No prefix — name the three bays. Counts wait for Open. Never invent a pull. */
export const FFF_FILE_TRAY_NO_OPEN =
  "These three cards are the bays — Form · Formless · Fix. Counts land after you Open a bid. Empty until then is honest.";
export const FFF_FILE_TRAY_NO_OPEN_SUMMARY = "FFF file tray — three bays (Form · Formless · Fix)";
export const FFF_FILE_TRAY_NO_OPEN_PATHWAY = "Open a bid — Versions →";

/**
 * Map top FFF WIP id → tray stage to highlight (Do this relationship).
 * @param {string|null|undefined} wipId
 * @returns {"form"|"formless"|"fix"|null}
 */
/**
 * Depth stage owns highlight: Feed has no Form/Formless/Fix "do this".
 * @param {string|null|undefined} depthActive
 * @param {string|null|undefined} wipId
 */
export function fffFileTrayHighlightForDepth(depthActive, wipId) {
  const depth = String(depthActive || "").trim();
  if (depth === "feed" || depth === "quiet") return null;
  const fromWip = fffFileTrayHighlightForWip(wipId);
  if (depth === "detail") return fromWip || "fix";
  return fromWip;
}

export function fffFileTrayHighlightForWip(wipId) {
  const id = String(wipId || "");
  if (!id.startsWith("fff:")) return null;
  if (id.includes("fix")) return "fix";
  if (
    id.includes("formless") ||
    id.includes("pattern") ||
    id.includes("osm")
  ) {
    return "formless";
  }
  if (id.includes("library") || id.includes("unclassified")) return "form";
  return "form";
}

/**
 * Pure tray model from streams + optional WIP rows.
 * @param {{
 *   streams?: object|null,
 *   patternGreen?: boolean,
 *   wipProblems?: Array<{ id?: string, wip?: boolean, title?: string }>,
 *   depthActive?: string,
 *   depthCaption?: string,
 * }} [input]
 */
export function buildFffFileTrayModel(input = {}) {
  const streams = input.streams;
  const patternGreen = Boolean(input.patternGreen);
  const s = summarizeFormedFormlessStreams(streams);
  const wipRows = Array.isArray(input.wipProblems)
    ? input.wipProblems
    : fffWipBoardProblems({ streams, patternGreen });
  const top = wipRows.find((r) => r.wip) || wipRows[0] || null;
  const highlight = fffFileTrayHighlightForDepth(input.depthActive, top?.id);
  const owed = hasFffWipOwed(streams, { patternGreen });

  const formCount = s.formedFamilies;
  const formlessCount = s.formlessKits;
  const fixReady = s.fixingOnlyReady;
  const fixPresent = s.fixingOnlyPresent;
  // FFF gravity (FFF_GRAVITY.md): each card speaks its pull — named wants,
  // counted, one first move. Quiet F says nothing (a satisfied attractor).
  const gravity = streams == null ? null : pullReadings(streams, { patternGreen });
  const actorLine = (k) => {
    const l = getFffLensSpec(k);
    return `${l.actor} · ${l.role}`;
  };

  return {
    face: FFF_FILE_TRAY_FACE,
    ontologyFace: FFF_ARTEFACT_ONTOLOGY_FACE,
    traceLine: FFF_ARTEFACT_TRACE_LINE,
    owed,
    highlight,
    depthActive: String(input.depthActive || "").trim(),
    depthCaption: String(input.depthCaption || "").trim(),
    topWipTitle: top?.title || "",
    stages: [
      {
        id: "form",
        question: "Form",
        actor: actorLine("form"),
        title: "Form — physical objects",
        evidence:
          streams == null
            ? "not available — Request reprocess / Open so Form evidence mints"
            : s.libraryPresent
              ? `${formCount} Form famil${formCount === 1 ? "y" : "ies"} · ${s.unclassified} unclassified · evidence in STEP library`
              : "No Form library yet — Request reprocess / Open so physical STEP objects land",
        countLabel:
          streams == null ? "—" : s.libraryPresent ? String(formCount) : "0",
        pullLine: gravity ? pullLineForF("form", gravity) : "",
        primary: { id: "components", label: "Open STEP library →" },
        secondary: [{ id: "versions", label: "Open Versions →" }],
      },
      {
        id: "formless",
        question: "Formless",
        actor: actorLine("formless"),
        title: "Formless — physical path",
        evidence:
          streams == null
            ? "not available — CAD evidence clears via Loop / Docs"
            : `${formlessCount} Formless kit${formlessCount === 1 ? "" : "s"} · Pattern ${patternGreen ? "green" : "not green"} · area/surface path`,
        countLabel: streams == null ? "—" : String(formlessCount),
        pullLine: gravity ? pullLineForF("formless", gravity) : "",
        primary: {
          id: "loop_monitor",
          label: patternGreen
            ? "Open Loop Monitor →"
            : "Do this: Finish Pattern in Loop Monitor →",
        },
        secondary: [
          { id: "docs", label: "Open Document Control →" },
          { id: "onm", label: "Open ONM →" },
        ],
      },
      {
        id: "fix",
        question: "Fix",
        actor: actorLine("fix"),
        title: "Fix — physical fittings",
        evidence:
          streams == null
            ? "not available — fittings clear in RCD; paperwork is evidence only"
            : fixPresent
              ? `Fix ready ${fixReady == null ? "—" : fixReady} · physical fittings (RCD²); Outputs / POs are evidence`
              : "Fix not present — RCD² fittings (physical); paperwork is not the Fix",
        countLabel:
          streams == null
            ? "—"
            : fixPresent
              ? String(fixReady == null ? 0 : fixReady)
              : "0",
        pullLine: gravity ? pullLineForF("fix", gravity) : "",
        primary: {
          id: "rcd",
          label: "Do this: Open RCD →",
        },
        secondary: [
          { id: "outputs", label: "Open Outputs →" },
          { id: "withdraw", label: "Open Withdraw →" },
          { id: "procurement", label: "Open Purchase Orders →" },
        ],
      },
    ],
  };
}

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `.fff-file-tray{margin:8px 0 10px;border:1px solid #3a4250;border-radius:8px;background:#1b1e25;overflow:hidden}.fff-file-tray__summary{cursor:pointer;list-style:none;padding:8px 10px;font-weight:700;font-size:var(--lux-fs-xs,0.8rem);color:#e8eaed;user-select:none}.fff-file-tray__summary::-webkit-details-marker{display:none}.fff-file-tray__summary::before{content:"▸ ";color:#7a8aa0}.fff-file-tray[open]>.fff-file-tray__summary::before{content:"▾ "}.fff-file-tray__body{padding:0 10px 10px}.fff-file-tray__face,.fff-file-tray__wip,.fff-file-tray__ev{font-size:var(--lux-fs-xs,0.8rem);line-height:1.35;margin:0 0 8px}.fff-file-tray__face{color:#a8b0ba}.fff-file-tray__wip{color:#f0d78c}.fff-file-tray__ev{color:#9aa1ad;margin:0 0 6px}.fff-file-tray__grid,.fff-file-tray__paths{display:flex;flex-wrap:wrap;gap:8px}.fff-file-tray__paths{gap:4px}.fff-file-tray__stage{flex:1;min-width:160px;padding:8px;border:1px solid #30343c;border-radius:7px;background:#16181d}.fff-file-tray__stage[data-highlight="1"]{border-color:#c9a227;background:#3d2e14}.fff-file-tray__q{font-size:var(--lux-fs-xs,0.8rem);text-transform:uppercase;color:#9aa1ad;letter-spacing:.04em}.fff-file-tray__title{font-size:var(--lux-fs-xs,0.8rem);font-weight:700;color:#e8eaed;margin:2px 0 4px}.fff-file-tray__count{font-size:var(--lux-fs-lg,1.125rem);font-weight:700;color:#e5e7eb;margin:0 0 4px}`;
  doc.head.appendChild(style);
}

/**
 * Render FFF file tray into Platform Command.
 * @param {HTMLElement} host
 * @param {{
 *   streams?: object|null,
 *   patternGreen?: boolean,
 *   wipProblems?: object[],
 *   document?: Document,
 * }} [opts]
 */
export function renderPlatformFffFileTray(host, opts = {}) {
  if (!host) return;
  const doc = opts.document || host.ownerDocument || document;
  ensureStyles(doc);
  if (opts.noOpen) {
    host.replaceChildren();
    const details = doc.createElement("details");
    details.className = "fff-file-tray";
    details.dataset.fffFileTray = "1";
    details.dataset.fffFileTrayNoOpen = "1";
    details.open = true;
    const summary = doc.createElement("summary");
    summary.className = "fff-file-tray__summary";
    summary.textContent = tr(FFF_FILE_TRAY_NO_OPEN_SUMMARY);
    details.appendChild(summary);
    const body = doc.createElement("div");
    body.className = "fff-file-tray__body";
    const face = doc.createElement("p");
    face.className = "fff-file-tray__face";
    face.dataset.role = "fff-file-tray-no-open";
    face.textContent = tr(FFF_FILE_TRAY_NO_OPEN);
    body.appendChild(face);
    const paths = doc.createElement("div");
    paths.className = "fff-file-tray__paths";
    paths.appendChild(
      pathwayButton(tr(FFF_FILE_TRAY_NO_OPEN_PATHWAY), { id: "versions" }, {
        document: doc,
        primary: true,
      }),
    );
    body.appendChild(paths);
    details.appendChild(body);
    host.appendChild(details);
    return;
  }
  const wasOpen = Boolean(host.querySelector("details.fff-file-tray")?.open);
  host.replaceChildren();

  const model = buildFffFileTrayModel({
    streams: opts.streams,
    patternGreen: opts.patternGreen,
    wipProblems: opts.wipProblems,
    depthActive: opts.depthActive,
    depthCaption: opts.depthCaption,
  });

  const details = doc.createElement("details");
  details.className = "fff-file-tray";
  details.dataset.fffFileTray = "1";
  // Open when WIP still owes so the tray supports Do this #1.
  details.open = wasOpen || model.owed;
  const summary = doc.createElement("summary");
  summary.className = "fff-file-tray__summary";
  summary.textContent = tr("FFF file tray — physical Form · Formless · Fix");
  summary.title = tr(FFF_FILE_TRAY_BRIDGE);
  details.appendChild(summary);

  const body = doc.createElement("div");
  body.className = "fff-file-tray__body";

  const face = doc.createElement("p");
  face.className = "fff-file-tray__face";
  face.textContent = tr(model.face);
  body.appendChild(face);

  if (model.depthCaption) {
    const depth = doc.createElement("p");
    depth.className = "fff-file-tray__wip";
    depth.dataset.fffFileTrayDepth = "1";
    depth.dataset.depthStage = model.depthActive || "";
    const hue = fffDepthStageColor(model.depthActive);
    if (hue) {
      depth.dataset.depthHue = hue.hue;
      depth.style.color = hue.fg;
    }
    depth.textContent = tr(model.depthCaption);
    body.appendChild(depth);
  }

  if (model.owed && model.topWipTitle) {
    const wip = doc.createElement("p");
    wip.className = "fff-file-tray__wip";
    wip.dataset.fffFileTrayWip = "1";
    wip.textContent = `${tr(FFF_WIP_OPEN_LABEL)} ${model.topWipTitle}`;
    body.appendChild(wip);
  }

  const grid = doc.createElement("div");
  grid.className = "fff-file-tray__grid";
  for (const stage of model.stages) {
    const card = doc.createElement("div");
    card.className = "fff-file-tray__stage";
    card.dataset.fffFileTrayStage = stage.id;
    if (model.highlight === stage.id) card.dataset.highlight = "1";

    const q = doc.createElement("div");
    q.className = "fff-file-tray__q";
    q.textContent = stage.question;
    const actor = doc.createElement("div");
    actor.className = "fff-file-tray__ev";
    actor.dataset.fffStageActor = stage.id;
    actor.textContent = stage.actor || "";
    const title = doc.createElement("div");
    title.className = "fff-file-tray__title";
    title.textContent = tr(stage.title);
    const count = doc.createElement("div");
    count.className = "fff-file-tray__count";
    count.textContent = stage.countLabel;
    const ev = doc.createElement("div");
    ev.className = "fff-file-tray__ev";
    // Evidence is runtime-composed — do not invent translations of counts.
    ev.textContent = stage.evidence;

    // Gravity pull line — the attractor speaks its named wants (or nothing).
    let pull = null;
    if (stage.pullLine) {
      pull = doc.createElement("div");
      pull.className = "fff-file-tray__ev";
      pull.dataset.fffGravityPull = stage.id;
      pull.style.color = "#f0d78c";
      pull.textContent = stage.pullLine;
    }

    const paths = doc.createElement("div");
    paths.className = "fff-file-tray__paths";
    paths.appendChild(
      pathwayButton(tr(stage.primary.label), { id: stage.primary.id }, {
        document: doc,
        next: model.highlight === stage.id,
        primary: model.highlight === stage.id,
      }),
    );
    for (const sec of stage.secondary) {
      if (!doorHasWork(sec.id)) {
        const note = doc.createElement("p");
        note.className = "fff-file-tray__ev";
        note.dataset.doorHonest = sec.id;
        note.textContent = tr(EMPTY_CONTENT_HONEST);
        paths.appendChild(note);
        paths.appendChild(
          pathwayButton(tr("Pull or add drawings →"), { id: "bid_upload" }, {
            document: doc,
            quiet: true,
          }),
        );
        continue;
      }
      paths.appendChild(
        pathwayButton(tr(sec.label), { id: sec.id }, {
          document: doc,
          quiet: true,
        }),
      );
    }

    card.addEventListener("click", (ev) => {
      if (ev.target?.closest?.("button, a")) return;
      setActiveFffLens(stage.id, { source: "file_tray" });
    });
    card.append(q, actor, title, count, ev);
    if (pull) card.appendChild(pull);
    card.appendChild(paths);
    grid.appendChild(card);
  }
  body.appendChild(grid);

  const ontology = doc.createElement("p");
  ontology.className = "fff-file-tray__face";
  ontology.style.marginTop = "8px";
  ontology.textContent = tr(model.traceLine);
  body.appendChild(ontology);

  details.appendChild(body);
  host.appendChild(details);
}
