// What each returned file IS, from where it lives in the bid, not from its extension.
//
// Field report 2026-10-13 (Return, 8 of 8): five were the tester's own pulled files and three were
// AEP AI's records (run manifest, run catalog, document register), and nothing said which was which.
// A ".stp" she supplied read "minted STEP". Files under a "_" folder (_manifests, _outputs) are
// the product's own; anything else in the bid is a file someone put there.

import { tr } from "./i18n.js";
import { issuedFileKind } from "./issued_format_talk.js";

const RUN_RECORD = /^luxon-\d{8}t\d{6}z\.json$/;

/** @param {string} spacesKey @returns {{ kind: string, luxon: boolean }} */
export function returnFileKind(spacesKey) {
  const parts = String(spacesKey || "").split("/").filter(Boolean);
  const name = (parts[parts.length - 1] || "").toLowerCase();
  if (!name) return { kind: "", luxon: false };
  const luxon = parts.slice(0, -1).some((seg) => seg.startsWith("_"));
  if (!luxon) return { kind: tr("your file — the same bytes you pulled"), luxon: false };
  if (RUN_RECORD.test(name) || (parts.includes("_manifests") && name.endsWith(".json"))) {
    return { kind: tr("AEP AI run record — which files were read, their fingerprints and when"), luxon: true };
  }
  if (name === "luxon_run_catalog.csv") return { kind: tr("AEP AI run catalog — everything this run produced"), luxon: true };
  if (name === "decision_register.csv") {
    return { kind: tr("AEP AI decision register — each decision, its status, who decided it and when"), luxon: true };
  }
  if (name === "document_control.csv") {
    return { kind: tr("AEP AI document register — number, revision and status of each drawing"), luxon: true };
  }
  if (parts.includes("drawer") && name === "manifest.json") return { kind: tr("AEP AI drawing index"), luxon: true };
  return { kind: issuedFileKind(name) || tr("AEP AI output"), luxon: true };
}
