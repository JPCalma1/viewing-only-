/**
 * Process `runner` is stamped by the fake runner. publish_runner.py does not
 * write it. The face says lab. A droplet name stays a name.
 */

import { tr } from "./i18n.js";

export const PROCESS_RUNNER_LAB = "runner: fake (lab)";

/**
 * @param {unknown} runner
 * @returns {string}
 */
export function processRunnerHead(runner) {
  const name = String(runner || "").trim();
  if (!name || name === "0") return "";
  if (name === "fake") return tr(PROCESS_RUNNER_LAB);
  return tr("runner: {name} (lab)").replace(/\{name\}/g, name);
}

/**
 * `runner_why` is stamped by the fake runner. publish_runner.py does not
 * write it. The clause says lab. The extractor sentence stays.
 * @param {unknown} why
 * @returns {string}
 */
export function processRunnerWhy(why) {
  const text = String(why || "").trim();
  if (!text || text === "0") return "";
  return `${text} (lab)`;
}
