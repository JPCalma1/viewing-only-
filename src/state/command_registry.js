/**
 * Command registry — the single dispatch table behind the DFMA spine's one
 * command bar (Wave 2 of the Decide-Loop Spine plan,
 * `app/docs/UI_SURFACE_INVENTORY.md`). It exists so the duplicate entry
 * points in the legacy shell (Settings ×5, "Add Files" ×6, "Ask AI" ×4,
 * EA/gate ×6+ — see the surface audit) can collapse to ONE definition per
 * action: every legacy button becomes a thin caller of `run(id)` instead of
 * re-implementing the behaviour.
 *
 * Pure module: no DOM, no fetch, no event bus. The real side effects live in
 * the handlers the app registers at mount time, so the registry itself stays
 * unit-testable in isolation (same discipline as the rest of `state/`).
 */

/** The four DFMA spine stages plus a cross-cutting "global" bucket. */
export const COMMAND_GROUPS = Object.freeze({
  BRING_IN: "bring_in",
  UNDERSTAND: "understand",
  DECIDE: "decide",
  ISSUE: "issue",
  GLOBAL: "global",
});

const GROUP_VALUES = new Set(Object.values(COMMAND_GROUPS));

/**
 * Coerce an arbitrary value to a known group, defaulting to GLOBAL so a
 * typo can never silently drop a command out of every list.
 * @param {unknown} group
 * @returns {string}
 */
export function normalizeGroup(group) {
  const g = String(group == null ? "" : group).trim();
  return GROUP_VALUES.has(g) ? g : COMMAND_GROUPS.GLOBAL;
}

/**
 * @typedef {object} Command
 * @property {string} id Stable identifier (e.g. "openSettings").
 * @property {string} title Human label for the command bar.
 * @property {string} group One of COMMAND_GROUPS.
 * @property {string[]} keywords Extra search terms for fuzzy matching.
 * @property {((state: unknown) => boolean) | null} when Optional availability predicate.
 * @property {(args?: unknown) => unknown} run The effect; may be async.
 */

/**
 * Create an isolated registry. The app uses the shared `commandRegistry`
 * singleton below; tests create throwaway instances so they never leak state.
 * @returns {{
 *   register: (cmd: Partial<Command> & {id: string, run: Function}) => () => void,
 *   unregister: (id: string) => boolean,
 *   has: (id: string) => boolean,
 *   get: (id: string) => Command|null,
 *   list: () => Command[],
 *   listByGroup: (group: string) => Command[],
 *   available: (state?: unknown) => Command[],
 *   run: (id: string, args?: unknown) => unknown,
 *   onRun: (fn: (event: {id: string, ok: boolean}) => void) => () => void,
 *   clear: () => void,
 *   size: () => number,
 * }}
 */
export function createCommandRegistry() {
  /** @type {Map<string, Command>} */
  const _commands = new Map();
  /** @type {Set<(event: {id: string, ok: boolean}) => void>} */
  const _runObservers = new Set();

  function _notifyRun(id, ok) {
    if (_runObservers.size === 0) return;
    for (const fn of [..._runObservers]) {
      try {
        fn({ id, ok });
      } catch {
        // An observer fault must never break the command it observed; the
        // registry stays a pure dispatch table (same contain-and-continue
        // discipline as the event bus).
      }
    }
  }

  function register(cmd) {
    if (!cmd || typeof cmd !== "object") {
      throw new Error("command must be an object");
    }
    const id = String(cmd.id || "").trim();
    if (!id) throw new Error("command.id is required");
    if (typeof cmd.run !== "function") {
      throw new Error(`command "${id}" needs a run() function`);
    }
    /** @type {Command} */
    const entry = {
      id,
      title: String(cmd.title || id),
      group: normalizeGroup(cmd.group),
      keywords: Array.isArray(cmd.keywords) ? cmd.keywords.map(String) : [],
      when: typeof cmd.when === "function" ? cmd.when : null,
      run: cmd.run,
    };
    _commands.set(id, entry);
    // Return a disposer that only removes THIS registration, so a later
    // re-register of the same id is not clobbered by a stale disposer.
    return () => {
      if (_commands.get(id) === entry) _commands.delete(id);
    };
  }

  function unregister(id) {
    return _commands.delete(String(id == null ? "" : id));
  }

  function has(id) {
    return _commands.has(String(id == null ? "" : id));
  }

  function get(id) {
    return _commands.get(String(id == null ? "" : id)) || null;
  }

  function list() {
    return [..._commands.values()];
  }

  function listByGroup(group) {
    const g = normalizeGroup(group);
    return list().filter((c) => c.group === g);
  }

  /** Commands whose `when(state)` passes (commands without a predicate always pass). */
  function available(state) {
    return list().filter((c) => {
      if (!c.when) return true;
      try {
        return !!c.when(state);
      } catch {
        // A faulty predicate hides the command rather than crashing the bar.
        return false;
      }
    });
  }

  function run(id, args) {
    const cmd = get(id);
    if (!cmd) throw new Error(`unknown command: ${String(id)}`);
    try {
      const result = cmd.run(args);
      _notifyRun(cmd.id, true);
      return result;
    } catch (err) {
      _notifyRun(cmd.id, false);
      throw err;
    }
  }

  /**
   * Observe command dispatches. The listener fires AFTER each `run(id)` with
   * `{ id, ok }` (`ok:false` when the handler threw synchronously). Returns an
   * unsubscribe handle. This is the only side-channel out of the otherwise pure
   * registry, and it exists so adoption can be measured headlessly (see
   * `src/signals_probe.js`) without wiring the bus into this module.
   * @param {(event: {id: string, ok: boolean}) => void} fn
   * @returns {() => void}
   */
  function onRun(fn) {
    if (typeof fn !== "function") return () => {};
    _runObservers.add(fn);
    return () => {
      _runObservers.delete(fn);
    };
  }

  function clear() {
    _commands.clear();
  }

  function size() {
    return _commands.size;
  }

  return {
    register,
    unregister,
    has,
    get,
    list,
    listByGroup,
    available,
    run,
    onRun,
    clear,
    size,
  };
}

/**
 * App-wide singleton — shared by the spine command bar and every legacy
 * caller that delegates to `run(id)`. Re-exported from `state/stores.js` so
 * the spine's "single live state source" has one import surface.
 */
export const commandRegistry = createCommandRegistry();
