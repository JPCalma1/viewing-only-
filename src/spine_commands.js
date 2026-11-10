/**
 * Canonical spine commands — Wave 2 of the Decide-Loop Spine plan.
 *
 * The surface audit found the same action wired from many places: Settings
 * from 5, "Add Files" from 6, "Ask AI" from 4, governance from 6+. This
 * module defines ONE command per action and registers them in the shared
 * command registry. The spine command bar renders them, and every other
 * caller can `registry.run(id)` instead of re-implementing the behaviour —
 * that single dispatch table is what mechanically removes the duplication.
 *
 * Each command resolves to the existing canonical action (the same drawer
 * the legacy providers open), so behaviour is unchanged — only the number of
 * definitions shrinks. Pure-ish: DOM lookups are best-effort + guarded, so it
 * unit-tests against a stub host with no real DOM.
 */

import { qualityCheckPrompt } from "./quality_check.js";
import { runEnvSelfCheck } from "./env_selfcheck.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { getActiveAccount } from "./auth.js";
import { contextualRouteForCommand } from "./contextual_nav_routes.js";

/**
 * Best-effort reveal of the gateway settings form inside the chat panel —
 * mirrors the legacy `providers.onOpenSettings` affordance.
 * @param {Document|null} doc
 */
function revealSettingsForm(doc) {
  if (!doc || typeof doc.querySelector !== "function") return;
  try {
    doc.querySelector(".llm-settings-form")?.classList.add("visible");
  } catch {
    /* the drawer still opened; revealing the form is a nicety */
  }
}

/**
 * Prefer the real AI chat composer. The spine co-pilot hosts product feedback
 * (`llm_box`), not the assistant — Ask AI must not land there (UAT #20).
 * @param {Document|null} doc
 * @param {string} prompt
 */
function seedChatInput(doc, prompt) {
  const text = String(prompt || "").trim();
  if (!text || !doc || typeof doc.querySelector !== "function") return;
  try {
    const input = doc.querySelector(
      "#chat_panel .llm-input, .llm-panel .llm-input, .llm-input, .llm-panel textarea",
    );
    if (input) {
      input.value = text;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  } catch {
    /* seeding is optional */
  }
}

/**
 * Register the canonical commands into `registry`. Returns a disposer that
 * unregisters exactly the commands it added.
 *
 * @param {object} opts
 * @param {{register: Function}} opts.registry The command registry.
 * @param {{openDrawer?: Function, notify?: Function}} [opts.host] Shell host.
 * @param {(stage: string) => unknown} [opts.setActiveStage] Stage setter.
 * @param {Document} [opts.document] Injectable document (defaults to global).
 * @returns {() => void}
 */
export function registerSpineCommands({
  registry,
  host = {},
  setActiveStage,
  document: doc = typeof document !== "undefined" ? document : null,
} = {}) {
  if (!registry || typeof registry.register !== "function") return () => {};

  const open = (id) => {
    try {
      return host.openDrawer ? host.openDrawer(id) : undefined;
    } catch {
      return undefined;
    }
  };
  const goStage = (stage) => {
    try {
      if (typeof setActiveStage === "function") setActiveStage(stage);
    } catch {
      /* stage move is best-effort */
    }
  };
  const runRoute = (command) => {
    const route = contextualRouteForCommand(command);
    if (!route) return undefined;
    if (route.stage) goStage(route.stage);
    return open(route.panelId);
  };

  const defs = [
    {
      id: "addData",
      title: "Add data",
      group: "bring_in",
      keywords: ["upload", "files", "ingest", "bid", "drawings", "boq"],
      run: () => runRoute("addData"),
    },
    {
      id: "openVersions",
      title: "Open Versions",
      group: "bring_in",
      keywords: ["versions", "snapshots", "publish", "open bid", "part_index"],
      run: () => runRoute("openVersions"),
    },
    {
      id: "askAi",
      title: "Ask AI",
      group: "global",
      keywords: ["chat", "copilot", "assistant", "help"],
      run: (args) => {
        // Always open the Chat drawer — the spine co-pilot is product feedback
        // (llm_box), not the assistant (UAT #20).
        const r = runRoute("askAi");
        if (args && args.prompt) seedChatInput(doc, args.prompt);
        try {
          doc?.querySelector?.("#chat_panel .llm-input, .llm-input")?.focus?.({ preventScroll: true });
        } catch {
          /* focus is best-effort */
        }
        return r;
      },
    },
    {
      id: "qualityCheck",
      title: "AI quality check",
      group: "issue",
      keywords: ["quality", "audit", "readiness", "release", "review", "check"],
      run: () => {
        const r = runRoute("qualityCheck");
        seedChatInput(doc, qualityCheckPrompt());
        try {
          doc?.querySelector?.("#chat_panel .llm-input, .llm-input")?.focus?.({ preventScroll: true });
        } catch {
          /* focus is best-effort */
        }
        return r;
      },
    },
    {
      id: "openSettings",
      title: "Settings",
      group: "global",
      keywords: ["gateway", "connect", "token", "service url"],
      run: () => {
        const r = runRoute("openSettings");
        revealSettingsForm(doc);
        return r;
      },
    },
    {
      id: "runSelfCheck",
      title: "Run connection check",
      group: "global",
      // The "platform is broken / can't sign in / uploads don't work" reports
      // share one operator symptom: silence. This makes the state legible in one
      // line via the Notification Center — reachable by ⌘K / typing the symptom.
      keywords: ["self-check", "self check", "diagnostics", "connection", "health", "why is it broken", "not working", "troubleshoot", "can't sign in", "upload broken"],
      run: async () => {
        let res;
        try {
          res = await runEnvSelfCheck({ resolveAuth: resolveGatewayAuth, account: getActiveAccount?.() });
        } catch {
          res = { level: "warning", summary: "Couldn't run the connection check just now." };
        }
        try {
          host.notify?.(res.level, `Connection check — ${res.summary}`, {
            source: "self_check",
            timeoutMs: 9000,
            ...((res.level === "error" || res.level === "warning")
              ? { dfmaAction: { type: "open-panel", panel: "chat", label: "Open Chat settings" } }
              : {}),
          });
        } catch {
          /* notify is best-effort; the verdict is also returned to the caller */
        }
        return res;
      },
    },
    {
      id: "openStepLibrary",
      title: "Open STEP library",
      group: "understand",
      keywords: ["step library", "parts bank", "parts", "library growth"],
      run: () => runRoute("openStepLibrary"),
    },
    {
      id: "openLoopMonitor",
      title: "Open Loop Monitor",
      group: "understand",
      keywords: [
        "loop monitor",
        "pattern family",
        "component mapping",
        "sos 2",
        "sos pattern",
      ],
      run: () => runRoute("openLoopMonitor"),
    },
    {
      id: "openOnm",
      title: "Open ONM",
      group: "understand",
      keywords: [
        "onm",
        "open naming matrix",
        "naming matrix",
        "compound step",
        "ass family",
        "aggregation plan",
      ],
      run: () => runRoute("openOnm"),
    },
    {
      id: "openRcd",
      title: "Open RCD",
      group: "understand",
      keywords: ["rcd", "reference condition", "rcd2", "site instances", "terminations"],
      run: () => runRoute("openRcd"),
    },
    {
      id: "openHelp",
      title: "Open Help",
      group: "global",
      keywords: ["help", "spine of spine", "sos", "how do i", "guided"],
      run: () => runRoute("openHelp"),
    },
    {
      id: "openGovernance",
      title: "Release sign-off (founder)",
      group: "decide",
      keywords: [
        "ea",
        "governance",
        "gate sign-off",
        "founder sign-off",
        "proposals",
        "approvals",
        "console",
      ],
      run: () => runRoute("openGovernance"),
    },
    {
      id: "openManufacturing",
      title: "Open Platform Command",
      group: "issue",
      keywords: [
        "platform command",
        "problem board",
        "command centre",
        "fff wip",
        "fff",
        "form formless fix",
        "manufacturing",
        "release gate",
        "no-go",
        "clear blockers",
        "open platform command",
      ],
      run: () => runRoute("openManufacturing"),
    },
    {
      id: "openDecisionSpace",
      title: "Open Decision Space",
      group: "decide",
      // The runtime tool loop lives here. The "can't find the ribbon tools"
      // report was partly that the loop's home had NO command-bar entry — only
      // a buried drawer item. These keywords use the operator's own words for
      // it so ⌘K / typing surfaces it directly.
      keywords: ["decision space", "runtime loop", "tool loop", "runtime tools", "ribbon", "next best action", "advance"],
      run: () => runRoute("openDecisionSpace"),
    },
    {
      id: "openDeliverables",
      title: "Open deliverables",
      group: "issue",
      keywords: ["withdraw", "release", "sign-off", "issue", "package"],
      run: () => runRoute("openDeliverables"),
    },
    {
      id: "openVendorCatalog",
      title: "Open Vendors",
      group: "bring_in",
      keywords: [
        "vendors",
        "vendor catalog",
        "brochure",
        "price list",
        "catalog ingest",
        "sku",
      ],
      run: () => runRoute("openVendorCatalog"),
    },
    {
      id: "openVendorSelfRegister",
      title: "Register vendor",
      group: "bring_in",
      keywords: ["register vendor", "self-register", "vendor signup"],
      run: () => runRoute("openVendorSelfRegister"),
    },
    {
      id: "openVendorLinks",
      title: "Open Vendor Links",
      group: "decide",
      keywords: ["vendor links", "autolink", "product part link", "procurement match"],
      run: () => runRoute("openVendorLinks"),
    },
    {
      id: "openProcurement",
      title: "Open Purchase Orders",
      group: "issue",
      keywords: ["purchase orders", "procurement", "po", "rfq"],
      run: () => runRoute("openProcurement"),
    },
  ];

  const disposers = defs.map((d) => registry.register(d));
  return () => {
    for (const u of disposers) {
      try {
        u();
      } catch {
        /* idempotent */
      }
    }
  };
}

/** The command ids surfaced in the spine's persistent command bar, in order.
 * Settings + Classic live in More ▾ (spine_density) so the primary row stays thin. */
export const COMMAND_BAR_IDS = Object.freeze(["addData", "askAi"]);
