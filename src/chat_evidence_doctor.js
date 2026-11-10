/**
 * Chat evidence doctor — look-class "is this bid board-ready?" answer.
 *
 * Reads the last `pack.evidence` glance (gateway verify sweep) and answers
 * with counts + the Withdraw pathway. Look only: paints a card, never
 * auto-opens a panel — Approve stays the human door. Reply shape matches
 * the ingest doctor so `paintIngestDoctorTurn` is reused (one card style).
 */

import { tr } from "./i18n.js";
import { lastEvidence } from "./loop_context_client.js";

/**
 * Conservative matcher: board-ready / evidence-ready / audit-chain asks only.
 * Never steals "what now", "what's next", or how-to phrasing.
 * @param {string} text
 * @returns {boolean}
 */
export function matchEvidenceAsk(text) {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return false;
  if (/^how (?:do i|to)\b/.test(t) || /^paano\b/.test(t)) return false;
  if (/\bboard[- ]?ready\b/.test(t)) return true;
  // "material evidence …" belongs to the material doctor unless the ask is
  // explicitly board-ready (handled above).
  if (/\bmaterial evidence\b/.test(t)) return false;
  if (/\bevidence\s+(?:ready|ok|clean|pack)\b/.test(t)) return true;
  if (/\bnext for (?:the )?evidence\b/.test(t)) return true;
  if (/\baudit\s+chain\b/.test(t)) return true;
  if (/\btamper/.test(t)) return true;
  if (/\bhanda\s+ba\s+sa\s+board\b/.test(t)) return true;
  // Leftover vs one RCD is the catch stream, not the evidence pack.
  if (/\bas[- ]?built leftover\b/.test(t) || /\bone rcd source\b/.test(t)) return false;
  if (/\brcd(?:¹|1)? baseline\b/.test(t) || /\bsecond rcd\b/.test(t)) return false;
  if (/\bas[- ]?built\b/.test(t)) return true;
  return false;
}

/**
 * @returns {{ answer: string, buttonLabel: string, pathwayId: string }}
 */
export function buildEvidenceDoctorReply() {
  const look = tr("Chat can read this bid's status. It won't take actions for you.");
  const glance = lastEvidence();
  if (!glance || glance.present !== true) {
    return {
      answer:
        tr(
          "No evidence glance for this bid yet — open a processed bid so the gateway can verify its ledgers.",
        ) +
        "\n" +
        look,
      buttonLabel: tr("Open Withdraw"),
      pathwayId: "withdraw",
    };
  }
  const lines = [];
  const broken = Number(glance.ledgers_broken) || 0;
  const ok = Number(glance.ledgers_ok) || 0;
  const approvals = Number(glance.approvals_count) || 0;
  if (glance.chain_enabled !== true) {
    lines.push(tr("Audit chain env is off — ledgers exist but integrity is unverified."));
  } else if (broken > 0) {
    lines.push(
      tr("Not board-ready: {n} ledger(s) fail the tamper-evident verify.").replace(
        "{n}",
        String(broken),
      ),
    );
  } else {
    lines.push(
      tr("Chain clean: {n} ledger(s) verified on Spaces.").replace("{n}", String(ok)),
    );
  }
  lines.push(tr("Approvals on record: {n}.").replace("{n}", String(approvals)));
  // Provisional as-built honesty (AS_BUILT_PROVISIONAL_FACE): the register
  // may exist before RCD²; only rich as-built is Quiet.
  const abRows = Number(glance.as_built_rows) || 0;
  if (glance.as_built_state === "provisional" && abRows > 0) {
    lines.push(
      tr(
        "Provisional as-built: {n} register row(s) from committed evidence — RCD² is not owed first; new committed evidence thickens it.",
      ).replace("{n}", String(abRows)),
    );
  } else if (glance.as_built_state === "empty") {
    lines.push(
      tr("No committed as-built rows yet — approve a deliverable or confirm a PO first."),
    );
  }
  const issued = Number(glance.issued_schedule) || 0;
  if (issued > 0) {
    lines.push(
      tr("Issued pending: {n} — not shop completed.").replace("{n}", String(issued)),
    );
  }
  // Maturity facts (never a percent): coverage count pairs + the next
  // evidence the co-pilot proposes to land — humans still land it.
  const m = glance.as_built_maturity;
  if (m && typeof m === "object") {
    lines.push(
      tr("As-built maturity: {a} of {b} deliverables approved · {c} of {d} POs confirmed · {e} of {f} drawings current · {g} RCD² site rows · {h} OSM binds.")
        .replace("{a}", String(Number(m.deliverables_approved) || 0))
        .replace("{b}", String(Number(m.deliverables_total) || 0))
        .replace("{c}", String(Number(m.purchase_orders_confirmed) || 0))
        .replace("{d}", String(Number(m.purchase_orders_total) || 0))
        .replace("{e}", String(Number(m.drawings_current) || 0))
        .replace("{f}", String(Number(m.drawings_total) || 0))
        .replace("{g}", String(Number(m.rcd_site_rows) || 0))
        .replace("{h}", String(Number(m.osm_binds) || 0)),
    );
    const gaps = Array.isArray(m.gaps) ? m.gaps.filter(Boolean) : [];
    if (gaps.length) {
      lines.push(
        `${tr("Next evidence to land (rich still needs):")} ${gaps.join(" · ")}. ${tr("You land it — the register re-reads.")}`,
      );
    } else {
      lines.push(
        tr("No named maturity gaps — rich stays a human judgment on the final drawing."),
      );
    }
  }
  lines.push(
    glance.pack_fresh === true
      ? tr("A clean evidence_pack verify receipt covers this bid.")
      : tr("No fresh evidence_pack — compose one in Withdraw for a board."),
  );
  lines.push(look);
  return {
    answer: lines.join("\n"),
    buttonLabel: tr("Open Withdraw"),
    pathwayId: "withdraw",
  };
}
