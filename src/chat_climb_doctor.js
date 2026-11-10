/**
 * Chat climb doctor — "why is the board blank / stuck?" answered from the
 * live Platform Command payload, zero tokens (CONSTANT_CLIMB.md).
 *
 * Field: the heat map painted "·" for every bid and users read it as "the
 * platform is dead". The honest answer was always derivable — how many bids
 * are staged-but-never-scored, which one blocks first, and the ONE input the
 * climb needs — but Chat had no local answer, so the ask either hit the paid
 * LLM or died. Look-only: the map, never the driver.
 */
import { tr } from "./i18n.js";
import { noteFriction } from "./friction_evidence.js";
import { heatLegendLine, heatReadingFace } from "./constant_climb.js";
import { attractionLine, pullReadings, gravityGlanceLine } from "./fff_gravity.js";
import { readFffWipStreams } from "./platform_fff_wip.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";

let _glance = null;

/** Stale-glance fence: the panel polls every ~12s while open; a glance older
 * than this is another session's board — never narrate it (Grok P1). */
export const GLANCE_TTL_MS = 60 * 1000;

/** Platform Command remembers its last payload here on every poll. */
export function rememberCommandGlance(payload) {
  if (!payload || typeof payload !== "object") return;
  _glance = { at: Date.now(), payload };
}

/** Fresh Command GET payload, or null. Never a Chat-only fetch. */
export function lastCommandGlance(now = Date.now()) {
  if (!_glance || !_glance.payload || typeof _glance.payload !== "object") return null;
  if (now - _glance.at >= GLANCE_TTL_MS) return null;
  return _glance.payload;
}

export function _resetClimbGlanceForTests() {
  _glance = null;
}

const _BOARDISH = /(heat ?map|board|table|portfolio|gates?|dashboard)/i;
const _BLANKISH = /(blank|empty|dots|blanko|walang laman|puro tuldok|all dots)/i;
const _STUCKISH = /(stuck|not climbing|hindi umaakyat|walang galaw|not moving|napako)/i;

/**
 * A climb ask: a blank-board or stuck complaint. Never steals path asks
 * ("show me the path") or how-to phrasing.
 * @param {string} text
 */
export function matchClimbAsk(text) {
  const t = String(text || "").trim();
  if (!t || t.length > 200) return false;
  if (/^how\b|^paano\b/i.test(t)) return false;
  if (_BOARDISH.test(t) && _BLANKISH.test(t)) return true;
  if (_STUCKISH.test(t)) return true;
  return false;
}

// --- Verdict glossary + "who decided" (field feedback 2026-08-27) ---------
// Testers asked the board's own words — "what does staged mean?", "bakit
// fail yung pattern?", "who decided fail?", "why is RCD auto approved?" —
// and either hit the paid LLM or got stolen by a generic how-to essay.
// These asks are look-class: the honest answers are already sealed.
const _GLOSSARY = /(what does|ano ang|ano ibig sabihin|ibig sabihin ng|meaning of).{0,24}(pass|warning|fail|palya|babala|staged|◌|●|▲|■)/i;
const _WHY_FAIL = /(bakit|why).{0,40}(fail|bagsak|palya|hindi.{0,8}(green|pasado)|not green)|(pattern|release gate|gate).{0,20}(fail|palya|bagsak)/i;
const _WHO_DECIDED = /(who|sino).{0,30}(decided|decide|nag-?fail|failed|nag-?apruba|approved|set fail|nag-?decide|may desisyon)/i;
const _RCD_AUTO = /(bakit|why).{0,40}(auto.?approv|approved? na agad|rcd.{0,24}approved?)|rcd.{0,20}auto.?approv/i;
const _TIER = /(what is|ano ang|ano ba ang).{0,10}tier.?[12]/i;
// FFF gravity asks (FFF_GRAVITY.md): which F pulls hardest / what does an F
// still lack — EN + Taglish. Look-only, answered from the cached streams.
const _GRAVITY = /(which|what|ano|alin).{0,20}(pull|gravity|vacuum|hila)|(kulang|lacks?|missing|wants?).{0,20}(form|formless|fix)\b|\b(form|formless|fix)\b.{0,20}(kulang|lacks?|pull|wants?)/i;

/**
 * A verdict/actor ask the board's own words provoke — routed BEFORE nav and
 * how-to so the Decide/RCD essays can never steal "decided"/"approved".
 * @param {string} text
 */
export function matchVerdictAsk(text) {
  const t = String(text || "").trim();
  if (!t || t.length > 220) return false;
  return (
    _GLOSSARY.test(t) ||
    _WHY_FAIL.test(t) ||
    _WHO_DECIDED.test(t) ||
    _RCD_AUTO.test(t) ||
    _TIER.test(t) ||
    _GRAVITY.test(t)
  );
}

/**
 * Deterministic answer for a verdict/actor ask — sealed faces + the live
 * glance when fresh. Look-only, zero tokens.
 * @param {string} text
 */
export function buildVerdictDoctorReply(text) {
  const t = String(text || "");
  try {
    noteFriction("stuck:verdict_ask", "chat");
  } catch {
    /* best-effort evidence */
  }
  const lines = [];
  if (_GRAVITY.test(t) && !_TIER.test(t) && !_RCD_AUTO.test(t) && !_WHO_DECIDED.test(t)) {
    // FFF gravity glance — per-F pull from the cached Production Command
    // streams (unknown cache stays honest: open the board once).
    const cache = readFffWipStreams();
    if (cache.streams == null) {
      lines.push(
        tr("I can read the FFF pull only after Platform Command loads once — open it and ask again. Gravity = each F's named open wants; fill a want and the pull drops."),
      );
    } else {
      const g = pullReadings(cache.streams, {
        patternGreen: Boolean(cache.patternGreen),
      });
      lines.push(gravityGlanceLine(g));
      lines.push(
        tr("Pull per F: Form {a} · Formless {b} · Fix {c} open want(s) — counts, never a percent.")
          .replace("{a}", String(g.form.count))
          .replace("{b}", String(g.formless.count))
          .replace("{c}", String(g.fix.count)),
      );
      const freshEnough = _glance && Date.now() - _glance.at < GLANCE_TTL_MS;
      const bids = freshEnough && Array.isArray(_glance.payload?.bids) ? _glance.payload.bids : [];
      const items = bids.map((b) => b?.climb?.attraction).find((a) => Array.isArray(a) && a.length);
      const attr = attractionLine(items);
      if (attr) lines.push(attr);
    }
    lines.push(tr("This answer is local — it costs no AI credits."));
    return {
      answer: lines.join("\n"),
      buttonLabel: tr("Open Platform Command"),
      pathwayId: "manufacturing",
    };
  }
  if (_TIER.test(t)) {
    lines.push(
      tr("Tier-1 on the bottom strip is the DFMA data badge: Tier-1 means the numbers come from the live gateway; Tier-2/mock means local or sample data. It is a data-source label, not a grade."),
    );
  } else if (_RCD_AUTO.test(t)) {
    lines.push(
      tr("RCD is never approved by the machine. The status chip shows what a person recorded at ingest (draft or approved); Publish only copies that last saved status forward. Machine extracts always stay draft. Approved with empty tables is not grounding — yellow stays until params or overrides have weight."),
    );
  } else if (_WHO_DECIDED.test(t)) {
    lines.push(
      tr("No person decided that mark — pass / warning / fail are machine readings computed from committed evidence when a bid is published. Humans decide at the gates: Validate / Reject in Decision Space, Approve in Deliverables."),
    );
  } else {
    lines.push(heatReadingFace());
    lines.push(heatLegendLine());
  }
  if (_WHY_FAIL.test(t)) {
    const freshEnough = _glance && Date.now() - _glance.at < GLANCE_TTL_MS;
    const blocker = freshEnough ? _glance.payload?.platform_glance?.first_blocker : null;
    if (blocker && blocker.rung_id) {
      lines.push(
        tr("Live first blocker right now: {r} — {n}")
          .replace("{r}", String(blocker.rung_id))
          .replace("{n}", String(blocker.notes || "").slice(0, 140)),
      );
    } else {
      lines.push(
        tr("A fail mark names its missing evidence on hover. Land the file, then Publish if never scored — or Re-Process if already published empty. Open Platform Command for this bid's exact first move."),
      );
    }
  }
  lines.push(tr("This answer is local — it costs no AI credits."));
  return {
    answer: lines.join("\n"),
    buttonLabel: tr("Open Platform Command"),
    pathwayId: "manufacturing",
  };
}

function _bidGlance(bids) {
  let scored = 0;
  let staged = 0;
  let empty = 0;
  let firstStaged = null;
  let firstNeeds = "";
  for (const bid of bids) {
    // The named need speaks for ANY bid — not only staged ones (Grok P2).
    if (!firstNeeds && bid?.climb?.needs) firstNeeds = String(bid.climb.needs);
    const rungs = bid?.sos?.rungs || {};
    const isScored = Object.values(rungs).some(
      (r) => String(r?.state || "unknown") !== "unknown",
    );
    // staged == null means the backend saw a readiness report (published,
    // possibly all-na) and skipped the probe — that bid has NOT "nothing
    // landed" (Grok P1). readiness_present is the same fact when a leftover
    // staged.present probe still rides the payload — never a Publish bucket.
    if (isScored || bid?.staged == null || Boolean(bid?.climb?.readiness_present)) {
      scored += 1;
      continue;
    }
    if (bid.staged.present) {
      staged += 1;
      if (!firstStaged) firstStaged = bid;
    } else {
      empty += 1;
    }
  }
  return { scored, staged, empty, firstStaged, firstNeeds };
}

/**
 * The blank board explained from live evidence — counts, the first move,
 * and where the climb waits on a human. Honest when no glance exists yet.
 */
export function buildClimbDoctorReply() {
  try {
    noteFriction("stuck:portfolio_blank", "chat");
  } catch {
    /* best-effort evidence */
  }
  const freshEnough = _glance && Date.now() - _glance.at < GLANCE_TTL_MS;
  const payload = freshEnough ? _glance.payload : null;
  const bids = Array.isArray(payload?.bids) ? payload.bids : null;
  if (!bids) {
    return {
      answer: tr(
        "I can only read the board while Platform Command is open — open it once and ask again. Blank cells mean no gate reading exists yet. Publish scores gates ①–⑤ from staged files that were never scored; if this bid already published empty, Re-Process — do not Publish again.",
      ),
      buttonLabel: tr("Open Platform Command"),
      pathwayId: "manufacturing",
    };
  }
  const g = _bidGlance(bids);
  const lines = [];
  lines.push(
    tr("The board is honest, not dead — {n} bid(s): {s} scored · {w} staged (never scored) · {e} with nothing landed yet.")
      .replace("{n}", String(bids.length))
      .replace("{s}", String(g.scored))
      .replace("{w}", String(g.staged))
      .replace("{e}", String(g.empty)),
  );
  if (g.firstStaged) {
    lines.push(
      tr("First move: Publish “{bid}” — {k} file(s) are staged but never scored (◌).")
        .replace("{bid}", String(g.firstStaged.bid_id || ""))
        .replace("{k}", String(g.firstStaged.staged?.files ?? "?")),
    );
  } else if (g.firstNeeds) {
    lines.push(tr("The climb waits on: {x}").replace("{x}", g.firstNeeds));
  } else if (g.empty === bids.length) {
    lines.push(tr("Nothing is landed yet — pull drawings from SharePoint or use Bid Upload, then Publish."));
  }
  const blocker = payload?.platform_glance?.first_blocker;
  if (blocker && blocker.rung_id) {
    lines.push(
      tr("First scored blocker: {r} — {n}")
        .replace("{r}", String(blocker.rung_id))
        .replace("{n}", String(blocker.notes || "").slice(0, 140)),
    );
  }
  lines.push(tr("This answer is local — it costs no AI credits."));
  const emptyBoard = g.empty === bids.length && !g.firstStaged && !g.firstNeeds;
  return {
    answer: lines.join("\n"),
    buttonLabel: emptyBoard ? doThisPathwayLabel("bid_upload") : tr("Open Platform Command"),
    pathwayId: emptyBoard ? "bid_upload" : "manufacturing",
  };
}

export default {
  rememberCommandGlance,
  lastCommandGlance,
  matchClimbAsk,
  buildClimbDoctorReply,
  matchVerdictAsk,
  buildVerdictDoctorReply,
  _resetClimbGlanceForTests,
};
