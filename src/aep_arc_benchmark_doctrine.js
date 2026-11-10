/**
 * AEP arc benchmark seals (AEP_ARC_BENCHMARK.md). Kept out of sos_doctrine.js on
 * purpose: that file is frozen at the budget line. Same sealing discipline:
 * the spec locks the words.
 */

export const AEP_ARC_BENCHMARK_FACE =
  "Arc benchmark: every stage of the arc — read, arrange, engineer, supply, decide, produce, as-built, reuse — has authored reference cases and a deterministic score, in the existing aep_eval harness. A stage with no cases says no cases; it is never green by absence. Scores are counts against keys written before the run — never an LLM judge, never a percent without its denominator. A red product stays red and names its stage.";

export default { AEP_ARC_BENCHMARK_FACE };
