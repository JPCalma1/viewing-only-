import { tr } from "./i18n.js";
import { makeButton } from "./ui/buttons.js";

// Disclosure preferences survive a row repaint; event data is always re-read.
const openReaders = new Set();

/** The stream reader is a lazy chunk; mounting rows makes no truth requests. */
export function truthChip(opts = {}) {
  const doc = opts.document || document;
  const host = doc.createElement("div");
  host.style.cssText = "max-width:100%;white-space:normal;overflow-wrap:anywhere;font-size:var(--lux-fs-xs, 0.8rem)";
  const state = new Set(["read", "sourced", "claimed", "decided", "committed", "installed", "superseded", "withdrawn", "expired"]).has(opts.reading?.state) ? opts.reading.state : "unread";
  host.setAttribute("data-truth-chip", state);
  const button = makeButton({ document: doc, variant: "ghost" });
  button.textContent = state === "unread" ? tr("Truth stream · unread") : `${tr("Truth stream")} · ${tr(state === "sourced" ? "read" : state)}`;
  button.setAttribute("aria-expanded", "false");
  host.appendChild(button);
  let reader;
  const key = JSON.stringify([opts.prefix, opts.subject, opts.path]);
  button.addEventListener("click", async () => {
    if (reader) return reader.toggle();
    button.disabled = true;
    try {
      const { mountTruthStream } = await import("./truth_chip_stream.js");
      reader = mountTruthStream(host, button, { ...opts, onOpen: (open) => open ? openReaders.add(key) : openReaders.delete(key) });
      await reader.toggle();
    } catch {
      button.textContent = tr("Truth unread — retry");
    } finally {
      button.disabled = false;
    }
  });
  if (openReaders.has(key)) queueMicrotask(() => { if (host.isConnected) button.click(); });
  return host;
}
