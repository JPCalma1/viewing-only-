/** Rehouse existing header consumers; the current bid and runtime engines still own their readings. */
import { tr } from "./i18n.js";
import { bidContext } from "./state/stores.js";
import { bidContextViewModel, paintBidContextChips } from "./bid_context_strip.js";
import { injectIdentityHeaderStyles } from "./identity_header_styles.js";
import { pathwayButton } from "./pathway_button.js";
import { subscribe } from "./event_bus.js";
import "./workspace_header.css";

export function mountWorkspaceHeader(root) {
  if (!root || root.querySelector("[data-workspace-header]")) return;
  injectIdentityHeaderStyles();
  root.classList.add("workspace-header");
  const details = document.createElement("details");
  details.dataset.workspaceHeader = "";
  const summary = document.createElement("summary");
  summary.tabIndex = 0;
  summary.setAttribute("aria-label", tr("Workspace details"));
  const context = document.createElement("span"), snapshot = document.createElement("span"), alert = document.createElement("span");
  context.className = "workspace-header-context";
  snapshot.className = "workspace-header-snapshot";
  alert.className = "workspace-header-alert";
  const reading = document.createElement("span");
  reading.className = "workspace-header-reading";
  reading.append(snapshot, alert);
  summary.append(context, reading);
  const content = document.createElement("div");
  content.className = "workspace-header-content";
  if (typeof content.showPopover === "function") content.setAttribute("popover", "manual");
  const shell = root.closest(".luxon-shell-root");
  if (!content.hasAttribute("popover")) shell?.classList.add("workspace-header-fallback");
  const heading = document.createElement("h3");
  heading.textContent = tr("Workspace details");
  const identity = document.createElement("p");
  identity.dataset.workspaceIdentity = "";
  // The direct bid switch (same Versions pathway as the panes' "Switch bid →"),
  // so Details alone can serve as the bid route on a phone.
  const bidSwitch = pathwayButton(tr("Switch bid →"), { id: "versions" }, { quiet: true });
  bidSwitch.dataset.workspaceBidSwitch = "";
  content.append(heading, identity, bidSwitch);
  details.append(summary, content);
  root.append(details);
  let followsRetainedContext = bidContext.get() != null;
  const narrow = window.matchMedia?.("(max-width: 719px)");
  const drawer = root.closest(".luxon-shell-root")?.querySelector('[data-shell-region="drawer"]');
  const preferences = new Map();
  const restorePreferences = () => {
    for (const [node, marker] of preferences) {
      if (marker.parentNode && node.nextSibling !== marker) marker.parentNode.insertBefore(node, marker);
    }
  };
  const set = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const update = () => {
    if (narrow?.matches) {
      for (const selector of [".luxon-lang", ".luxon-textscale"]) {
        const node = drawer?.querySelector(selector);
        if (!node) continue;
        let marker = preferences.get(node);
        if (!marker?.parentNode) { marker = document.createComment("workspace preference"); node.before(marker); preferences.set(node, marker); }
        content.append(node);
      }
    } else restorePreferences();
    // The retained current bid survives an unavailable identity gateway. Reuse
    // the existing chip renderer and actions instead of clearing known context.
    const bid = bidContext.get(), vm = bidContextViewModel(bid);
    const chips = root.querySelector(".id-header-chips");
    const snapshotLabel = vm.hasSnapshot ? vm.snapshotLabel : tr(vm.hasBid ? "No snapshot open" : "No snapshot");
    if (chips && (followsRetainedContext || vm.hasBid) && (chips.querySelector("[data-bid-context-label]")?.textContent !== vm.label ||
      chips.querySelector("[data-bid-context-snapshot]")?.textContent !== snapshotLabel)) {
      paintBidContextChips(chips, bid);
    }
    for (const selector of [".id-header-presence-slot", ".id-header-classes", ".id-header-chips",
      ".id-header-run", ".id-header-objective-slot", ".id-header-cost-meter", ".project-switcher"]) {
      const node = root.querySelector(selector);
      if (node && node.parentNode !== content) content.append(node);
    }
    // Classic owns its existing recommended action; never leave it inside diagnostics.
    const next = root.querySelector("[data-classic-waiting]");
    if (next && next.parentNode !== root) root.append(next);
    set(context, root.querySelector("[data-bid-context-label]")?.textContent?.replace(/^Active bid: /, "") || tr("No bid loaded"));
    set(snapshot, root.querySelector("[data-bid-context-snapshot]")?.textContent || tr("No snapshot"));
    set(identity, root.querySelector(".id-header-subject")?.textContent || "");
    set(bidSwitch, tr(vm.hasBid ? "Switch bid →" : "Open a bid — Versions →"));
    const cost = root.querySelector(".id-header-cost-meter");
    const downgrade = cost?.querySelector(".id-header-cost-meter-downgrade");
    const objective = root.querySelector('.id-header-objective[data-band="fail"]');
    const blocker = cost && !cost.hidden && downgrade && !downgrade.hidden ? downgrade.textContent : objective?.dataset.top || "";
    set(alert, blocker);
    if (alert.hidden !== !blocker) alert.hidden = !blocker;
    const label = [tr("Workspace details"), context.textContent, snapshot.textContent, blocker].filter(Boolean).join(". ");
    if (summary.getAttribute("aria-label") !== label) summary.setAttribute("aria-label", label);
    // UX PUSH 2 — the closed summary ellipsizes long project/bid identity;
    // the title carries the full name so it is never silently cut.
    if (summary.title !== label) summary.title = label;
  };
  update();
  const observer = new MutationObserver(update);
  observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true,
    attributeFilter: ["hidden", "class", "data-band", "data-top"] });
  if (drawer) observer.observe(drawer, { childList: true, subtree: true });
  narrow?.addEventListener("change", update);
  const unsubscribe = bidContext.listen(bid => {
    followsRetainedContext = true;
    const run = root.querySelector(".id-header-run");
    if (run) run.hidden = !bid;
    update();
  });
  const close = () => { details.open = false; if (content.hasAttribute("popover") && content.matches(":popover-open")) content.hidePopover(); };
  const onToggle = () => {
    if (content.hasAttribute("popover")) {
      if (details.open) content.showPopover();
      else if (content.matches(":popover-open")) content.hidePopover();
    }
    if (details.open) content.querySelector("button:not([disabled]), select:not([disabled]), [tabindex='0']")?.focus({ preventScroll: true });
  };
  details.addEventListener("toggle", onToggle);
  const unsubscribeNavigation = subscribe("request:open_panel", close);
  const outside = event => { if (details.open && !details.contains(event.target)) close(); };
  document.addEventListener("click", outside, true);
  details.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented && details.open) {
      event.preventDefault(); event.stopPropagation(); close(); summary.focus();
    }
  });
  return () => {
    observer.disconnect(); unsubscribe(); unsubscribeNavigation(); narrow?.removeEventListener("change", update);
    details.removeEventListener("toggle", onToggle);
    close();
    document.removeEventListener("click", outside, true); restorePreferences();
    shell?.classList.remove("workspace-header-fallback");
    for (const marker of preferences.values()) marker.remove();
  };
}
