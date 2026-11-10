// Open Chat with a question already typed in. Never sends it: the person reads it and presses Send.
// (A "request:open_panel" prompt field is not read anywhere, so a button that relied on it opened
// an empty Chat — FE-005, 2026-10-12.)

export function askChatWith(doc, question, publish, { tries = 12, delayMs = 200, later = setTimeout } = {}) {
  const text = String(question || "").replace(/^\s*Ask:\s*/i, "").trim();
  if (!doc || !text) return;
  try {
    publish?.("request:open_panel", { id: "chat", source: "ask_line" });
  } catch {
    /* opening is best-effort; the fill below still runs */
  }
  let looked = 0;
  const fill = () => {
    looked += 1;
    const input = doc.querySelector("#chat_panel .llm-input");
    if (input && "value" in input) {
      input.value = text;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus?.();
      return;
    }
    if (looked < tries) later(fill, delayMs);
  };
  fill();
}

/** Visible action on the yellow What's next button, when that action is a question. */
export function whatsNextAskText(btn) {
  const action = String(btn?.querySelector?.(".spine-next-action")?.textContent || "").trim();
  const signal = String(btn?.dataset?.nextSignal || "");
  if (signal === "formations_ask" || /^Ask:\s*/i.test(action)) return action;
  return "";
}

/**
 * FE-005: in Formations the yellow What's next button already shows
 * "Ask: Is Pattern green…". Pressing it reopened Loop Monitor, which was
 * already open, so nothing moved. When that panel is the one on screen,
 * the same click opens Chat with the question typed and not sent.
 * @returns {boolean} true when this click was the ask
 */
export function followWhatsNextAsk(doc, btn, publish) {
  const ask = whatsNextAskText(btn);
  if (!ask || !doc || !btn) return false;
  const dest = String(btn.dataset?.nextPanel || "").trim();
  const panel = dest ? doc.getElementById(`${dest}_panel`) : null;
  // Another open panel must not hide this one. Reopening the panel she is
  // already looking at is what made the click look like it did nothing.
  if (!panel || !panel.classList.contains("visible")) return false;
  askChatWith(doc, ask, publish, { tries: 40, delayMs: 200 });
  return true;
}
