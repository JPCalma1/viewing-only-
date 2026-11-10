/**
 * Command bar — Wave 2 of the Decide-Loop Spine plan.
 *
 * A `lit-html` toolbar rendered from the shared command registry. It is the
 * single home for the converged global actions (Add data / Ask AI / Settings)
 * so the operator stops hunting the same button across five panels. Clicking
 * a button runs the command through the registry, the one dispatch table.
 *
 * Pure view layer: the registry owns behaviour, this owns rendering. Renders
 * to real DOM, so it is unit-testable in jsdom.
 */
import { html, render } from "lit-html";
import { tr } from "./i18n.js";

/**
 * Build the lit template for a list of command entries.
 * @param {Array<{id: string, title: string}>} commands
 */
export function commandBarTemplate(commands) {
  const list = Array.isArray(commands) ? commands : [];
  return html`
    <div class="spine-cmdbar" role="toolbar" aria-label="Commands">
      ${list.map(
        (c) => html`<button
          type="button"
          class="spine-cmd"
          data-command=${c.id}
          title=${tr(c.title)}
        >
          ${tr(c.title)}
        </button>`,
      )}
    </div>
  `;
}

/**
 * Resolve which command entries to show: an explicit `ids` ordering (skipping
 * unknown ids) or the registry's full list.
 * @param {{get: Function, list: Function}} registry
 * @param {string[]} [ids]
 * @returns {Array<{id: string, title: string}>}
 */
export function resolveCommands(registry, ids) {
  if (!registry) return [];
  if (Array.isArray(ids) && ids.length) {
    return ids
      .map((id) => registry.get && registry.get(id))
      .filter((c) => c && typeof c === "object");
  }
  return registry.list ? registry.list() : [];
}

/**
 * Mount the command bar into `container`, rendering from `registry`.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.container Host element.
 * @param {{get: Function, list: Function, run: Function}} opts.registry
 * @param {string[]} [opts.ids] Explicit command ordering (default: all).
 * @param {(id: string, err: unknown) => void} [opts.onError] Run-error hook.
 * @returns {{ refresh: () => void, dispose: () => void }}
 */
export function mountCommandBar({ container, registry, ids, onError } = {}) {
  if (!container || !registry) {
    return { refresh: () => {}, dispose: () => {} };
  }

  function refresh() {
    render(commandBarTemplate(resolveCommands(registry, ids)), container);
  }

  function onClick(e) {
    const t = e.target;
    const btn = t && typeof t.closest === "function" ? t.closest("[data-command]") : null;
    if (!btn) return;
    e.preventDefault();
    const id = btn.dataset.command;
    try {
      registry.run(id);
    } catch (err) {
      if (typeof onError === "function") onError(id, err);
      else {
        try {
          console.warn(`[luxon-spine] command "${id}" failed:`, err);
        } catch {
          /* console may be unavailable */
        }
      }
    }
  }

  container.addEventListener("click", onClick);
  refresh();

  return {
    refresh,
    dispose() {
      container.removeEventListener("click", onClick);
      try {
        render(html``, container);
      } catch {
        /* ignore */
      }
    },
  };
}
