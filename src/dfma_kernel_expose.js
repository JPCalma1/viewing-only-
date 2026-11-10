/**
 * Dev / MCP exposure for the DFMA coordination kernel.
 * Kept out of dfma_coordination_kernel.js so the kernel stays under the line budget.
 */

import {
  getHighestPriorityGateOrWarning,
} from "./dfma_coordination_kernel.js";

const KERNEL_VERSION = 1;

/**
 * @param {{
 *   getCurrent: Function,
 *   subscribe: Function,
 *   patchSosLadder?: Function,
 *   updateFrom: Function,
 *   forceStale: Function,
 *   reset: Function,
 * }} kernelInstance
 */
export function exposeKernelForDev(kernelInstance) {
  if (typeof window === "undefined" || !kernelInstance) return;

  window.dfmaKernel = Object.freeze({
    getCurrent: kernelInstance.getCurrent,
    subscribe: kernelInstance.subscribe,
    patchSosLadder: kernelInstance.patchSosLadder,
    getHighestPriorityGateOrWarning() {
      return getHighestPriorityGateOrWarning(kernelInstance.getCurrent());
    },
    __version: KERNEL_VERSION,
  });

  if (typeof process === "undefined" || process.env?.NODE_ENV !== "production") {
    window.__dfmaTestDriver = Object.freeze({
      forceState(sources) {
        return kernelInstance.updateFrom(sources || {});
      },
      forceStale(reason) {
        return kernelInstance.forceStale(reason || "mcp-forced");
      },
      resetForTesting() {
        return kernelInstance.reset();
      },
      getHighestPriority() {
        return getHighestPriorityGateOrWarning(kernelInstance.getCurrent());
      },
      pauseRefresh() {
        window.__dfmaKernelRefreshPaused = true;
        return true;
      },
      resumeRefresh() {
        window.__dfmaKernelRefreshPaused = false;
        return true;
      },
      isRefreshPaused() {
        return !!window.__dfmaKernelRefreshPaused;
      },
      __note:
        "Dev-only test driver for MCP/auditors. Use pauseRefresh() before forceState to avoid 15s poll clobber. Not for prod.",
    });
  }
}
