/**
 * Bring-in ingest honesty strip — contract + live preflight.
 * Amber allow: never disables Process.
 * Flips DWG language when fetchIngestCapabilities reports dwgConvertLive.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import {
  INGEST_CONTRACT_FACE,
  INGEST_CONTRACT_FACE_DWG_LIVE,
  INGEST_CONTRACT_ONE_LINER,
  INGEST_CONTRACT_ONE_LINER_DWG_LIVE,
  INGEST_DEFECT_VS_GATE_FACE,
  INGEST_DEFECT_VS_GATE_FACE_DWG_LIVE,
  FFF_OFFSITE_SCOPE_FACE,
  FFF_OFFSITE_SCOPE_BRIDGE,
} from "./sos_doctrine.js";
import {
  classifyIngestQueue,
  summarizeIngestPreflight,
} from "./ingest_preflight.js";
import { enrichFilesWithCsvHeaders } from "./ingest_file_sort.js";
import { fetchIngestCapabilities } from "./ingest_capabilities.js";
import { paintPublishCapabilityLine } from "./publish_capability_face.js";
import { ensureHarnessTypography } from "./harness_typography.js";

const STYLE_ID = "luxon-ingest-honesty-strip";

/** evidence_in/public_door — Add Files is not the public vendor door. */
export const PUBLIC_DOOR_INGEST_LINE =
  "Public vendor files are not Add Files. They land at #vendor-drop and wait in Vendors quarantine until an MDCC operator Accepts. Accept is a receipt — it does not enter a bid.";

function ensureStyles(doc) {
  if (!doc?.head) return;
  ensureHarnessTypography(doc);
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .ingest-honesty-strip {
      box-sizing: border-box;
      margin: 0 0 8px;
      padding: 8px 10px;
      border: 1px solid #3a4658;
      border-radius: 8px;
      background: linear-gradient(180deg, #1a2230 0%, #161b24 100%);
      color: #e8eef8;
      font-family: ui-sans-serif, system-ui, sans-serif;
    }
    .ingest-honesty-strip__label {
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #8eb4f0;
      margin: 0 0 4px;
      cursor: pointer;
    }
    .ingest-honesty-strip__why[open] .ingest-honesty-strip__label {
      margin-bottom: 8px;
    }
    .bid-hint__summary {
      cursor: pointer;
      color: #8eb4f0;
      font-weight: 700;
    }
    .bid-hint__body {
      margin-top: 6px;
    }
    .ingest-honesty-strip__contract {
      margin: 0 0 6px;
      font-weight: 600;
      color: #e8eef8;
    }
    .ingest-honesty-strip__oc {
      margin: 0 0 6px;
      font-weight: 600;
      color: #c8d0da;
    }
    .ingest-honesty-strip__headline {
      margin: 0 0 2px;
      font-weight: 700;
      color: #f5ecd0;
    }
    .ingest-honesty-strip__detail {
      margin: 0 0 4px;
      color: #b9c1cc;
    }
    .ingest-honesty-strip__gate {
      margin: 0;
      color: #9aa1ad;
    }
    .ingest-honesty-strip[data-level="ready"] .ingest-honesty-strip__headline {
      color: #8fd49a;
    }
    .ingest-honesty-strip[data-level="amber_gap"] .ingest-honesty-strip__headline,
    .ingest-honesty-strip[data-level="amber_scope"] .ingest-honesty-strip__headline {
      color: #f0d090;
    }
    .ingest-honesty-strip[data-level="empty"] .ingest-honesty-strip__headline {
      color: #9aa1ad;
      font-weight: 600;
    }
    .ingest-honesty-strip__public-door {
      margin: 0 0 6px;
      color: #d4c4a8;
    }
    .ingest-honesty-strip__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 8px 0 0;
      align-items: center;
    }
  `;
  doc.head.appendChild(style);
}

function applyChromeCopy(routeBanner, hint, dropzoneEl, live) {
  if (routeBanner) {
    routeBanner.innerHTML = live
      ? "<strong>Upload path:</strong> Filenames stay. Process extracts IFC · STEP · DXF + BOQ + PDFs; " +
        "DWG auto-converts to DXF when the runner converter is live. Revit / SketchUp need export. Then Versions → Open."
      : "<strong>Upload path:</strong> Filenames stay. Process extracts IFC · STEP · DXF + BOQ + PDFs. " +
        "DWG / Revit / SketchUp need export first (platform gap). Then Versions → Open.";
  }
  const hintBody = hint ? hint.querySelector(".bid-hint__body") || hint : null;
  if (hintBody) {
    // One plain sentence block (copy audit 2026-10-13): split by <strong>/<code> it never matched a
    // Filipino key and stayed English; the house words are glossed (ID, MEP) for the U1 jargon gate.
    hintBody.textContent = live
      ? tr("Add interior (ID) and services (MEP) files together — drawings, IFC/STEP/DXF/DWG, BOQ — not services only. No STEP library file is needed first; Process makes the parts. Name the bid like pilot-1. DWG converts on Process; export Revit and SketchUp files first. Employee files come From SharePoint (sign in with Microsoft); Chat cannot add files. Chat → Settings is IT-only.")
      : tr("Add interior (ID) and services (MEP) files together — drawings, IFC/STEP/DXF, BOQ — not services only. No STEP library file is needed first; Process makes the parts. Name the bid like pilot-1. Export DWG, Revit and SketchUp files before expecting 3D. Employee files come From SharePoint (sign in with Microsoft); Chat cannot add files. Chat → Settings is IT-only.");
    if (!hintBody.querySelector('[data-pathway="chat"]')) {
      hintBody.appendChild(pathwayButton("Open Chat settings →", { id: "chat" }));
    }
  }
  if (dropzoneEl) {
    const sub = dropzoneEl.querySelector(".bid-dropzone-sub");
    if (sub) {
      sub.textContent = live
        ? "IFC · STEP · DXF · DWG (auto) + BOQ + PDFs; Revit/SKP need export — or a whole folder"
        : "IFC · STEP · DXF + BOQ + PDFs process; DWG/RVT/SKP need export — or a whole folder";
    }
  }
}

/**
 * Build Bring-in route banner + hint + honesty strip (keeps bid_upload.js lean).
 * @param {(tag: string, props?: object, children?: unknown[]) => HTMLElement} el
 */
export function buildBidUploadIngestChrome(el) {
  const routeBanner = el("div", { className: "ingest-route-banner ingest-route-bids" });
  // The grammar hint folds behind one line (P2a) — the drop zone reads first.
  const hint = el("details", { className: "bid-hint" });
  const hintSummary = el("summary", { className: "bid-hint__summary" });
  hintSummary.textContent = tr("What to drop · who can ingest");
  const hintBody = el("div", { className: "bid-hint__body" });
  hint.appendChild(hintSummary);
  hint.appendChild(hintBody);
  applyChromeCopy(routeBanner, hint, null, false);
  const honestyHost = el("div", { className: "bid-ingest-honesty-host" });
  const { refresh, setDwgConvertLive, setPublishCapability } = mountIngestHonestyStrip({
    host: honestyHost,
    onLiveChange: (live) => applyChromeCopy(routeBanner, hint, null, live),
  });
  // Probe async — strip + banners flip when runner convert is live; Process
  // cue-only is named here so a missing droplet key is not a silent vacuum.
  void fetchIngestCapabilities().then((caps) => {
    setDwgConvertLive(caps.dwgConvertLive);
    setPublishCapability(caps);
    applyChromeCopy(routeBanner, hint, null, caps.dwgConvertLive);
  });
  return {
    routeBanner,
    hint,
    honestyHost,
    refreshIngestHonesty: refresh,
    dropzoneSub:
      "IFC · STEP · DXF + BOQ + PDFs process; DWG/RVT/SKP need export — or a whole folder",
    setDwgConvertLive,
  };
}

/**
 * @param {{ host: HTMLElement, document?: Document, onLiveChange?: (live: boolean) => void }} opts
 * @returns {{ refresh: (files?: unknown[]) => void, setDwgConvertLive: (live: boolean) => void, setPublishCapability: (caps?: object|null) => void, el: HTMLElement }}
 */
export function mountIngestHonestyStrip({ host, document: doc, onLiveChange } = {}) {
  const d = doc || (typeof document !== "undefined" ? document : null);
  if (!host || !d) {
    return { refresh() {}, setDwgConvertLive() {}, setPublishCapability() {}, el: null };
  }
  ensureStyles(d);

  let dwgConvertAvailable = false;
  let lastFiles = [];
  let lastCaps = null;
  let peekGen = 0;

  const root = d.createElement("div");
  root.className = "ingest-honesty-strip";
  root.dataset.ingestHonesty = "1";
  root.setAttribute("role", "status");

  // Action-first door (UX_UPGRADE_WALK_2026_09_07 P2a): the contract, the OC
  // grammar and the public-door line stay in the DOM word for word, but fold
  // behind one closed summary so the drop zone is the first thing read. The
  // live preflight (headline · detail · gate · next click) stays open.
  const why = d.createElement("details");
  why.className = "ingest-honesty-strip__why";
  why.dataset.ingestWhy = "1";
  const label = d.createElement("summary");
  label.className = "ingest-honesty-strip__label";
  label.textContent = tr("Ingest contract — why these files");

  const contract = d.createElement("p");
  contract.className = "ingest-honesty-strip__contract";
  contract.dataset.ingestContract = "1";

  const oc = d.createElement("p");
  oc.className = "ingest-honesty-strip__oc";
  oc.dataset.fffOffsiteScope = "1";
  oc.textContent = tr(FFF_OFFSITE_SCOPE_FACE);
  oc.title = tr(FFF_OFFSITE_SCOPE_BRIDGE);

  const publicDoor = d.createElement("p");
  publicDoor.className = "ingest-honesty-strip__public-door";
  publicDoor.dataset.publicDoorHonesty = "1";
  publicDoor.textContent = tr(PUBLIC_DOOR_INGEST_LINE);

  const headline = d.createElement("p");
  headline.className = "ingest-honesty-strip__headline";
  headline.dataset.ingestPreflightHeadline = "1";

  const detail = d.createElement("p");
  detail.className = "ingest-honesty-strip__detail";
  detail.dataset.ingestPreflightDetail = "1";

  const gate = d.createElement("p");
  gate.className = "ingest-honesty-strip__gate";
  gate.dataset.ingestDefectVsGate = "1";

  const actions = d.createElement("div");
  actions.className = "ingest-honesty-strip__actions";
  actions.dataset.ingestNext = "1";

  why.append(label, oc, publicDoor, contract);
  root.append(why, headline, detail, gate, actions);
  host.appendChild(root);

  function paint() {
    const face = dwgConvertAvailable ? INGEST_CONTRACT_FACE_DWG_LIVE : INGEST_CONTRACT_FACE;
    const one = dwgConvertAvailable
      ? INGEST_CONTRACT_ONE_LINER_DWG_LIVE
      : INGEST_CONTRACT_ONE_LINER;
    const gateFace = dwgConvertAvailable
      ? INGEST_DEFECT_VS_GATE_FACE_DWG_LIVE
      : INGEST_DEFECT_VS_GATE_FACE;
    contract.textContent = tr(face);
    contract.title = tr(one);
    root.dataset.dwgConvertLive = dwgConvertAvailable ? "1" : "0";
    const summary = summarizeIngestPreflight(
      classifyIngestQueue(lastFiles, { dwgConvertAvailable }),
    );
    root.dataset.level = summary.level;
    headline.textContent = tr(summary.headline);
    detail.textContent = tr(summary.detail);
    gate.textContent = tr(summary.defectVsGate || gateFace);
    paintPublishCapabilityLine(root, lastCaps, { document: d, tr });
    actions.replaceChildren();
    actions.appendChild(
      pathwayButton(tr("Open Vendors quarantine →"), { id: "vendor_catalog" }, {
        document: d,
      }),
    );
    const next = summary.nextAction;
    if (next?.panelId && next?.label) {
      const payload = { id: next.panelId };
      if (next.route) payload.route = next.route;
      actions.appendChild(
        pathwayButton(next.label, payload, { document: d, next: true }),
      );
    }
  }

  function refresh(files = []) {
    lastFiles = Array.isArray(files) ? files : [];
    paint();
    const gen = (peekGen += 1);
    void enrichFilesWithCsvHeaders(lastFiles).then((enriched) => {
      if (gen !== peekGen) return;
      lastFiles = enriched;
      paint();
    });
  }

  function setDwgConvertLive(live) {
    const next = Boolean(live);
    if (next === dwgConvertAvailable) return;
    dwgConvertAvailable = next;
    paint();
    if (typeof onLiveChange === "function") onLiveChange(next);
  }

  function setPublishCapability(caps) {
    lastCaps = caps || null;
    paint();
  }

  paint();
  return { refresh, setDwgConvertLive, setPublishCapability, el: root };
}
