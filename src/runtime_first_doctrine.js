/**
 * Runtime-first seals (RUNTIME_FIRST.md). Kept out of sos_doctrine.js on
 * purpose: that file is frozen at the budget line. Same sealing discipline:
 * the spec locks the words.
 */

export const RUNTIME_FIRST_FACE =
  "Runtime first: the machine runs the whole pipeline the moment something changes — into a sandbox, with a manifest and a report. A clean run promotes its inspected snapshot without recomputing; the runner re-runs only as fallback. You read what it wrote and what changed, and you hold, approve or deny in one action. Nothing goes live because a timer fired; nothing waits because nobody clicked.";

export const DRY_RUN_FACE =
  "Dry run: Process writes only to _dryrun/<run>/ — never live _outputs, _manifests, _rcd, or _decision_space. The sandbox is never an openable snapshot. Counts, never percentages. A missing artefact is named, never a silent partial. latest.json is the public pointer. Chat types dry run then clicks once. Nothing live until capabilities.dry_run.";

export const REPROCESS_TICKET_FACE =
  "Reprocess tickets: a dry run opens a ticket; a clean report publishes itself (machine:runtime). A person holds, approves or denies in one action — the ticket is the bypass. Approve promotes the inspected dry-run snapshot; the runner re-runs only as fallback. A sha advance re-runs on the current sha; an admin force with a reason stays.";

export const EVENT_DRY_FACE =
  "Event-driven Process: upload, a Process-tree change, Chat reprocess, or nightly starts a dry run — never live. CI --dry fails a push when fixture yield drops. Counts, never percentages.";

export const TRACEABILITY_FACE =
  "Traceability page: one read-only projection of dry_manifest.json and validation_report.json per run — inputs hash · sha · outputs with hashes · readiness · yield · diff vs live · honest gaps · the ticket and who approved. Never recomputed. Not a new dashboard. Chat where am I links here.";

export default { RUNTIME_FIRST_FACE, DRY_RUN_FACE, EVENT_DRY_FACE, REPROCESS_TICKET_FACE, TRACEABILITY_FACE };
