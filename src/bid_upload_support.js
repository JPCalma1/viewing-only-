/**
 * Bid-upload copy + status lines — split from the frozen god-file
 * (bid_upload.js) so JB-4/JB-5 honesty could ship without growing it.
 */
import * as eventBus from "./event_bus.js";
import {
  afterPullWaitPayload,
  serverTransferredLine,
} from "./sharepoint_after_pull_receipt.js";
import { pullCompletenessLine } from "./sharepoint_pull_completeness_line.js";
import { applyPullProcessNext } from "./sharepoint_pull_process_wait.js";
import {
  applyPdfNotesProcessFace,
  applyPdfNotesPullFace,
  armPdfNotesStaged,
  isPdfNotesProcessFocus,
  isPdfNotesPullFocus,
  peekPdfNotesPullFocus,
} from "./rcd_pdf_notes_pull.js";
import { armNewPullStagedServer } from "./new_pull_staged.js";
import {
  operationFromResults,
  paintPullFiles,
  pullOperationLine,
  pullRowAccount,
  rememberPullOperation,
} from "./sharepoint_pull_operation_client.js";
import { mountFeedGateEcho } from "./feed_gate_echo.js";
import { CONTRACT, extOf } from "./ingest_contract.js";

const _READABLE_FAMILIES = new Set(["step", "cad_geom", "table", "intent"]);

/**
 * Single source of truth for extensions Process extracts directly — derived
 * from CONTRACT in ingest_contract.js (parity-locked to ingest_contract.py).
 */
export const READABLE_EXTENSIONS = Object.freeze(
  new Set(
    Object.entries(CONTRACT)
      .filter(([, row]) => _READABLE_FAMILIES.has(row.family))
      .map(([ext]) => ext),
  ),
);

const _IMAGE_EXTENSIONS = new Set([
  ...Object.entries(CONTRACT)
    .filter(([, row]) => row.family === "image")
    .map(([ext]) => ext),
  "gif",
  "webp",
  "bmp",
  "svg",
]);
const _SOLID_EDGE_EXTENSIONS = new Set(["asm", "par", "psm", "pwd"]);
export const TINY_DWG_BYTE_FLOOR = 1024;

function _itemSize(item) {
  if (!item || typeof item !== "object") return null;
  const raw = item.size ?? item.file?.size ?? item.sizeBytes ?? null;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

function _isReadableItem(name, size) {
  const ext = extOf(name);
  if (READABLE_EXTENSIONS.has(ext)) return true;
  if (ext === "dwg" && (size == null || size >= TINY_DWG_BYTE_FLOOR)) return true;
  return false;
}

/**
 * Return one plain line + action for a file Process will not read ("" if read).
 * Warns, never blocks.
 * @param {object} item
 * @param {string} [relPath]
 * @returns {string}
 */
export function warnUploadFile(item, relPath = "") {
  const name = String(
    relPath || item?.relPath || item?.name || item?.file?.name || "",
  ).trim();
  const ext = extOf(name);
  if (!ext) return "";
  const size = _itemSize(item);
  if (_SOLID_EDGE_EXTENSIONS.has(ext)) {
    return `Solid Edge .${ext} isn't read; export STEP (.stp).`;
  }
  if (ext === "skp") {
    return "SketchUp .skp isn't read; export STEP (.stp), IFC, or DXF.";
  }
  if (ext === "rvt" || ext === "rfa") {
    return `Revit .${ext} isn't read; export IFC or DXF.`;
  }
  if (ext === "cfg") {
    return "Configuration .cfg isn't read; include a STEP (.stp), IFC, DXF, PDF, or BOQ .xlsx.";
  }
  if (ext === "dwg") {
    if (size != null && size > 0 && size < TINY_DWG_BYTE_FLOOR) {
      return `DWG under 1 KB (${size} B) looks empty or truncated; re-export DXF or STEP (.stp).`;
    }
    return "";
  }
  if (READABLE_EXTENSIONS.has(ext) || _IMAGE_EXTENSIONS.has(ext)) return "";
  return `.${ext} isn't read by Process; export STEP (.stp), IFC, DXF, PDF, or BOQ .xlsx.`;
}

/**
 * Evaluate a batch of queued or pulled files for non-blocking warnings.
 * @param {Array<object>} files
 * @returns {{ warnings: string[], summaryLine: string, hasReadableInput: boolean }}
 */
export function warnUploadBatch(files) {
  const rows = Array.isArray(files) ? files.filter(Boolean) : [];
  if (!rows.length) {
    return { warnings: [], summaryLine: "", hasReadableInput: false };
  }
  const warnings = [];
  let hasReadableInput = false;
  let imageCount = 0;
  for (const row of rows) {
    const name = String(row.relPath || row.name || row.file?.name || "").trim();
    const size = _itemSize(row);
    if (_isReadableItem(name, size)) hasReadableInput = true;
    if (_IMAGE_EXTENSIONS.has(extOf(name))) imageCount += 1;
    const w = warnUploadFile(row);
    if (w && !warnings.includes(w)) warnings.push(w);
  }
  if (imageCount > 0 && !hasReadableInput) {
    const imgMsg =
      "Images alone aren't extracted into BOQ or 3D; add a PDF drawing, BOQ .xlsx, or STEP/IFC/DXF.";
    if (!warnings.includes(imgMsg)) warnings.push(imgMsg);
  }
  return {
    warnings,
    summaryLine: warnings.join(" "),
    hasReadableInput,
  };
}

/**
 * The naming convention, said on the face (the validator is the authority —
 * this stops the guess-then-error loop when teams name multiple projects).
 */
export const BID_NAME_HINT =
  "Lowercase letters, digits, hyphens; a slash groups a project: client-tower/fitout-2. Your SharePoint folder names stay yours — this only names the bid here.";

/** F6 closed: bid-summary download is this device only — not a server receipt.
 *  Send-back stays leftover until Return env is set (ops, not a gift of cleared). */
export const BID_SUMMARY_OUT_LABEL =
  "Download is this device only — not a server receipt. Send to SharePoint waits until the Return library is set.";

/**
 * Status line after staging a SharePoint pull — says the skip count instead
 * of silently dropping content-less files (JB-4, ARTIFACT_JAILBREAKS.md).
 * @param {number} added
 * @param {number} skipped
 */
export function spPulledStatusLine(added, skipped, warnings = []) {
  const pulled = `Pulled ${added} file${added === 1 ? "" : "s"} from SharePoint`;
  const warnSuffix =
    Array.isArray(warnings) && warnings.length ? ` ${warnings.join(" ")}` : "";
  if (skipped > 0) {
    return `${pulled}. ${skipped} had no content — pull ${skipped === 1 ? "it" : "them"} again.${warnSuffix} Next: Upload & Process.`;
  }
  return `${pulled}.${warnSuffix} Next: Upload & Process. Approve the ticket on Platform Command, then Open.`;
}

/**
 * Status line when a pull staged nothing — names the recovery, not a shrug.
 * @param {number} skipped how many arrived without content (0 = unknown read failure)
 */
export function spNothingStagedLine(skipped, total = 1) {
  if (skipped > 0) {
    return `Those ${skipped} SharePoint file${skipped === 1 ? "" : "s"} arrived without content — pull them again, or add them From my computer.`;
  }
  if (!total) {
    // A pull that returned no items (folder expanded to nothing) — say it here too.
    return "Nothing staged — the SharePoint pull returned no files. Open the folder and tick files, or retry.";
  }
  return "Could not read those SharePoint files. Open my SharePoint again.";
}

/**
 * The bid-summary artifact for workspace send-back / download.
 * @param {string} rawPrefix bid-name input value
 * @param {Array<{ relPath: string, sourceTypeLabel: string }>} queue staged files
 */
export function buildBidSummaryArtifact(rawPrefix, queue) {
  const prefix = String(rawPrefix || "").trim() || "this-bid";
  const rows = Array.isArray(queue) ? queue : [];
  const lines = rows.map((b) => `- ${b.relPath} (${b.sourceTypeLabel})`);
  const contentText = [
    "AEP AI bid summary",
    `Bid: ${prefix}`,
    `Files in package: ${rows.length}`,
    ...lines,
    `Generated: ${new Date().toISOString()}`,
  ].join("\n");
  const safe = prefix.replace(/[^a-z0-9._-]+/gi, "-");
  return { name: `AEP AI bid summary - ${safe}.txt`, contentText };
}

/**
 * Best-effort browser download of a text artifact (no-op where unsupported).
 * @param {{ name: string, contentText: string }} artifact
 * @param {HTMLElement} hostEl any element in the target document
 */
export function triggerArtifactDownload(artifact, hostEl) {
  try {
    const blob = new Blob([artifact.contentText || ""], { type: "text/plain" });
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      const url = URL.createObjectURL(blob);
      const doc = hostEl?.ownerDocument || document;
      const a = doc.createElement("a");
      a.href = url;
      a.download = artifact.name;
      (doc.body || hostEl).appendChild(a);
      a.click();
      a.remove();
      if (typeof URL.revokeObjectURL === "function") {
        setTimeout(() => URL.revokeObjectURL(url), 0);
      }
    }
  } catch {
    /* download is best-effort; the caller's signal still records intent */
  }
}

/**
 * JB-5 (ARRIVALS_TRAY.md): server-transferred files are ALREADY in the bid
 * package — announce the ingest rows (document lineage stays real) and say
 * the next click; nothing lands in the local queue.
 * @param {Array<{ id?: string, name?: string }>} transferred
 * @returns {string} the status line for the SharePoint section
 */
export function announceServerTransferred(transferred) {
  const rows = Array.isArray(transferred) ? transferred : [];
  const accountOf = (it) => pullRowAccount(it);
  const failed = rows.filter((it) => accountOf(it) === "failed");
  const list = rows.filter((it) => accountOf(it) === "transferred");
  const held = rows.filter((it) => {
    const account = accountOf(it);
    return account === "unread" || account === "unsupported";
  });
  for (const it of list) {
    try {
      eventBus.publish("ingest:row_added", {
        source: "sharepoint",
        rowId: `sp:${it.id || it.name || "file"}`,
        filename: String(it.name || ""),
        provenance: { source: "sharepoint", transfer: "server", itemId: String(it.id || ""), name: String(it.name || "") },
      });
    } catch {
      /* bus is best-effort */
    }
  }
  try {
    eventBus.publish("workspace:files_pulled", { count: list.length, source: "sharepoint" });
  } catch {
    /* bus is best-effort */
  }
  const n = list.length;
  if (n > 0) armNewPullStagedServer();
  if (peekPdfNotesPullFocus() && n > 0) {
    armPdfNotesStaged({ via: "server" });
  }
  const failedWarning = failed.length ? ` ${failed.length} failed (${failed.slice(0, 3).map((it) => it.name || it.id).join(", ")}). Pull those files again before processing a complete package.` : "";
  const batchWarn = warnUploadBatch(list.length ? list : rows).summaryLine;
  const warning = `${failedWarning}${batchWarn ? ` ${batchWarn}` : ""}`;
  const afterPull = transferred && transferred.afterPull;
  const op =
    transferred?.pullOperation ||
    operationFromResults(afterPull?.prefix || "", rows, rows);
  if (op?.destination) {
    rememberPullOperation(op.destination, op);
    const doc = typeof document !== "undefined" ? document : null;
    if (doc) paintPullFiles(doc, op, { status: false });
  }
  const wait = n > 0 ? afterPullWaitPayload(afterPull) : null;
  const statusEl =
    typeof document !== "undefined"
      ? document.querySelector("#bid_panel .bid-sp-status") ||
        document.querySelector(".bid-sp-status")
      : null;
  applyPullProcessNext(statusEl, wait ? afterPull : null);
  if (transferred && transferred.completeness) {
    return pullCompletenessLine(transferred.completeness);
  }
  if (!n && !failed.length && held.length && op) {
    return pullOperationLine(op);
  }
  return serverTransferredLine({ n, afterPull: wait ? afterPull : null, warning });
}

// Mirror of the server's rel_path segment screen (REL_PATH_SEGMENT_RE in
// examples/openclaw_sign_upload.py). The server stays the authority — this
// preflight exists so ONE bad filename fails ONE row with the characters
// named, instead of a whole-batch 400 killing the folder's Process.
const REL_PATH_SEGMENT_RE = /^[A-Za-z0-9 ._\-()\[\]&#',+@=!~]+$/;

/**
 * @param {string} relPath
 * @returns {{ ok: true } | { ok: false, segment: string, badChars: string }}
 */
export function relPathScreen(relPath) {
  const s = String(relPath || "").replace(/\\/g, "/");
  for (const seg of s.split("/")) {
    if (!seg || seg === "." || seg === "..") {
      return { ok: false, segment: seg || "(empty)", badChars: seg || "." };
    }
    if (!REL_PATH_SEGMENT_RE.test(seg)) {
      const badChars = [...new Set([...seg].filter((ch) => !REL_PATH_SEGMENT_RE.test(ch)))].join(" ");
      return { ok: false, segment: seg, badChars };
    }
  }
  return { ok: true };
}

/**
 * The named skip line for a screened-out file — the exact characters and
 * the fix, never a generic wall.
 * @param {string} relPath
 * @param {string} badChars
 */
export function relPathSkipLine(relPath, badChars) {
  return `${relPath} skipped: the server refuses these characters in file names: ${badChars} — rename it in SharePoint (or on your computer) and pull again.`;
}

/**
 * Preflight one queued file — size cap + the server's filename screen.
 * Returns "" when clean, else the named skip line (one bad file fails one
 * row, never the whole batch).
 * @param {{ size: number }} file
 * @param {string} relPath
 * @param {{ byteCap: number, formatBytes: (n: number) => string }} opts
 */
export function screenQueuedFile(file, relPath, opts) {
  if (file.size > opts.byteCap) {
    return `${relPath} skipped: ${opts.formatBytes(file.size)} exceeds ${opts.formatBytes(opts.byteCap)} cap`;
  }
  const screened = relPathScreen(relPath);
  if (!screened.ok) return relPathSkipLine(relPath, screened.badChars);
  return "";
}

/**
 * Wire the computer / SharePoint source segments (one visible source area).
 * @param {{ dropZone: HTMLElement, folderRow: HTMLElement, sharepointSection: HTMLElement, segComputer: HTMLElement, segSharepoint: HTMLElement }} els
 * @returns {(which: string) => void} showSource
 */
export function wireSourceSegments(els) {
  // Feed gate echo: rows added after a pull carry the gate's chip (FEED_GATE.md §5).
  try {
    mountFeedGateEcho({ panel: els.sharepointSection?.closest?.("#bid_panel") || null });
  } catch {
    /* advisory — Process still gates */
  }
  const showSource = (which) => {
    const sp = which === "sharepoint";
    els.dropZone.style.display = sp ? "none" : "";
    els.folderRow.style.display = sp ? "none" : "";
    els.sharepointSection.style.display = sp ? "" : "none";
    els.segComputer.classList.toggle("active", !sp);
    els.segSharepoint.classList.toggle("active", sp);
    els.segComputer.setAttribute("aria-pressed", String(!sp));
    els.segSharepoint.setAttribute("aria-pressed", String(sp));
  };
  els.segComputer.addEventListener("click", () => showSource("computer"));
  els.segSharepoint.addEventListener("click", () => showSource("sharepoint"));
  try {
    eventBus.subscribe("request:open_panel", (payload) => {
      const id = String(payload?.id || "").trim();
      if (id !== "bid_upload" && id !== "bid") return;
      const route = String(payload?.route || "").trim().toLowerCase();
      if (isPdfNotesProcessFocus(payload)) {
        applyPdfNotesProcessFace({
          showSource,
          statusEl: els.sharepointSection?.querySelector?.(".bid-sp-status"),
        });
        return;
      }
      if (isPdfNotesPullFocus(payload)) {
        applyPdfNotesPullFace({
          showSource,
          statusEl: els.sharepointSection?.querySelector?.(".bid-sp-status"),
          browseEl: els.sharepointSection?.querySelector?.('[data-workspace="browse"]'),
        });
        return;
      }
      if (route === "sharepoint" || route === "computer") showSource(route);
    });
  } catch {
    /* bus is optional in isolated mounts */
  }
  return showSource;
}

export default {
  BID_NAME_HINT,
  READABLE_EXTENSIONS,
  TINY_DWG_BYTE_FLOOR,
  spPulledStatusLine,
  spNothingStagedLine,
  buildBidSummaryArtifact,
  triggerArtifactDownload,
  announceServerTransferred,
  wireSourceSegments,
  relPathScreen,
  relPathSkipLine,
  warnUploadFile,
  warnUploadBatch,
};
