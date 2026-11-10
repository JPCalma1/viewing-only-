/**
 * RCD → Bid Review pathway honesty (field UAT a field user 2026-09-01 · D3).
 * RCD¹ Apply-proposals lives in Bid Review (EA); RCD² terminations stay
 * hand-authored after ONM seed. Pure helpers + one DOM appender.
 */

/**
 * Honesty line under RCD² when the table looks like a blank form.
 * @returns {string}
 */
export function rcdManualAuthorshipLine() {
  return (
    "Graph reads tagged lists and Excel tables in the bound RCD folder. It does not scrape cells. " +
    "Process also folds PDF table cells, then cues plus GLM (when a publish-droplet LLM key is set; the gateway chat key does not reach Process; LUXON_BID_DOC_LLM=0 turns it off) propose RCD¹. " +
    "Apply draft here or in Bid Review — machine never approves. " +
    "RCD² terminations (Rep / C·W·F) stay authored after ONM seed — seeded ≠ ready; not auto-fill of wet/flush/tile."
  );
}

/**
 * Append Bid Review pathway + authorship honesty into a pathways host.
 * @param {object} opts
 * @param {HTMLElement} opts.host
 * @param {(tag: string, opts?: object, kids?: any) => HTMLElement} opts.el
 * @param {(label: string, payload: object, extras?: object) => HTMLElement} opts.pathwayButton
 * @param {(s: string) => string} opts.tr
 * @param {boolean} [opts.primary]
 */
export function appendRcdBidReviewPathway(opts) {
  const { host, el, pathwayButton, tr, primary } = opts || {};
  if (!host || typeof pathwayButton !== "function" || typeof el !== "function") return;
  const t = typeof tr === "function" ? tr : (s) => s;
  const honesty = el("p", {
    cls: "rcd-meaning",
    text: t(rcdManualAuthorshipLine()),
  });
  honesty.dataset.rcdManualHonesty = "1";
  host.appendChild(honesty);
  host.appendChild(
    pathwayButton(t("Open Bid Review → Apply RCD proposals"), { id: "ea", focus: "rcd" }, {
      primary: Boolean(primary),
    }),
  );
}

export default { rcdManualAuthorshipLine, appendRcdBidReviewPathway };
