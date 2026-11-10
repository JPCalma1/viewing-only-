/**
 * Phase 39 J1–J4 — Chat composer '+' ("Add context") circuit menu.
 *
 * Collapses the 5 journey & scale circuits (Actions · Mentions · Files · Folder · Scene)
 * into one popover beside `.llm-input`. Zero new panels, zero new backend stores, and
 * human authority preserved (reads or prefills `.llm-input` / opens the MAI door).
 */
import { tr } from "../i18n.js";
import { journeyNextLine, journeyNextStep, openBidPrefix } from "../journey_next_step.js";
import { openMaiStepDoor } from "../mai_step_read.js";
import { renderFilesSection, renderFolderSection } from "./context_files_scope.js";
import { renderMentionsSection } from "./context_mentions.js";
import { renderSceneRetestSection } from "./context_scene_retest.js";

const MCP_LENS_PROMPTS = Object.freeze([
  Object.freeze({
    id: "waiting_on_me",
    label: "What is waiting on me?",
    prompt: "What is waiting on me on this bid right now?",
  }),
  Object.freeze({
    id: "what_changed",
    label: "What changed between snapshots?",
    prompt: "What changed between the two newest snapshots on this bid?",
  }),
  Object.freeze({
    id: "reconciliation_state",
    label: "Check reconciliation state",
    prompt: "What is the reconciliation state and any gaps on this bid?",
  }),
  Object.freeze({
    id: "value_trail",
    label: "Trace value provenance trail",
    prompt: "Show the value trail from source sheet to issued pack on this bid.",
  }),
]);

function renderActionsSection({ doc, inputEl, publish, closeMenu }) {
  const sec = doc.createElement("div");
  sec.className = "lux-ctx-section";
  sec.dataset.contextSection = "actions";
  const heading = doc.createElement("div");
  heading.className = "lux-ctx-section-title";
  heading.textContent = tr("Actions");
  sec.appendChild(heading);

  const prefix = openBidPrefix();
  const next = journeyNextStep(prefix);
  const nextLine = journeyNextLine(prefix);
  if (next && nextLine) {
    const nextBtn = doc.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "lux-ctx-item";
    nextBtn.dataset.contextAction = "journey_next";
    nextBtn.textContent = nextLine;
    nextBtn.addEventListener("click", () => {
      if (next.step) {
        openMaiStepDoor(next.step, publish);
      }
      closeMenu();
    });
    sec.appendChild(nextBtn);
  }

  for (const lens of MCP_LENS_PROMPTS) {
    const lBtn = doc.createElement("button");
    lBtn.type = "button";
    lBtn.className = "lux-ctx-item";
    lBtn.dataset.contextLens = lens.id;
    lBtn.textContent = tr(lens.label);
    lBtn.addEventListener("click", () => {
      if (inputEl) {
        inputEl.value = lens.prompt;
        inputEl.focus?.();
      }
      closeMenu();
    });
    sec.appendChild(lBtn);
  }
  return sec;
}

/**
 * Mount the '+' Add context button and popover menu inside `#chat_panel .llm-input-row`.
 * Idempotent per panel.
 * @param {{ panelEl: HTMLElement, document?: Document, publish?: Function }} opts
 */
export function mountChatContextMenu({ panelEl, document: docOpt, publish: pubOpt }) {
  if (!panelEl) return;
  const doc = docOpt || panelEl.ownerDocument || document;
  const inputRow = panelEl.querySelector(".llm-input-row");
  const inputEl = panelEl.querySelector(".llm-input");
  if (!inputRow || !inputEl) return;
  if (inputRow.querySelector("[data-chat-context-toggle]")) return;

  const publish =
    typeof pubOpt === "function"
      ? pubOpt
      : (topic, payload) => {
          try {
            window.eventBus?.publish?.(topic, payload);
          } catch {
            /* advisory */
          }
        };

  const plusBtn = doc.createElement("button");
  plusBtn.type = "button";
  plusBtn.className = "lux-ctx-toggle";
  plusBtn.dataset.chatContextToggle = "1";
  plusBtn.title = tr("Add context");
  plusBtn.setAttribute("aria-label", tr("Add context"));
  plusBtn.setAttribute("aria-expanded", "false");
  plusBtn.textContent = "+";

  const menuEl = doc.createElement("div");
  menuEl.className = "lux-ctx-menu";
  menuEl.dataset.chatContextMenu = "1";
  menuEl.hidden = true;

  function closeMenu() {
    menuEl.hidden = true;
    plusBtn.setAttribute("aria-expanded", "false");
  }

  function openMenu() {
    menuEl.innerHTML = "";
    const hdr = doc.createElement("div");
    hdr.className = "lux-ctx-header";
    hdr.dataset.contextHeader = "1";
    hdr.textContent = tr("Add context");
    const ctxOpts = { doc, inputEl, publish, closeMenu };
    menuEl.append(
      hdr,
      renderActionsSection(ctxOpts),
      renderMentionsSection(ctxOpts),
      renderFilesSection(ctxOpts),
      renderFolderSection(ctxOpts),
      renderSceneRetestSection(ctxOpts),
    );
    menuEl.hidden = false;
    plusBtn.setAttribute("aria-expanded", "true");
  }

  plusBtn.addEventListener("click", () => {
    if (menuEl.hidden) openMenu();
    else closeMenu();
  });

  doc.addEventListener("mousedown", (ev) => {
    if (menuEl.hidden) return;
    const t = ev.target;
    if (t && (plusBtn.contains?.(t) || menuEl.contains?.(t))) return;
    closeMenu();
  });

  inputEl.addEventListener("input", () => {
    const val = String(inputEl.value || "");
    if (/(?:^|\s)@$/.test(val)) {
      openMenu();
    }
  });

  inputEl.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !menuEl.hidden) {
      closeMenu();
    }
  });

  inputRow.insertBefore(plusBtn, inputEl);
  inputRow.appendChild(menuEl);
}
