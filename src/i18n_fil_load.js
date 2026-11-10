/**
 * Lazy Filipino dictionary (TARGET_STATE P5 T1).
 *
 * `fil.json` is ~780 kB. A static or `import()` JS-module load puts it in
 * the landing graph / the total-JS gzip concat. English never needs it.
 * Load the JSON asset only when the locale is Filipino.
 */

let _dict = Object.create(null);
let _pending = null;

export function filDict() {
  return _dict;
}

function _apply(raw) {
  _dict = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : Object.create(null);
  return _dict;
}

/**
 * Tests install from disk so this module never `import()`s fil.json
 * (a JS-module chunk grew total JS gzip past the T4 ceiling).
 */
export function installFilDict(raw) {
  _apply(raw);
  _pending = Promise.resolve(_dict);
  return _pending;
}

/** Resolve the dictionary (idempotent). English callers never need this. */
export function loadFilDict() {
  if (_pending) return _pending;
  _pending = fetch(new URL("./i18n/fil.json", import.meta.url), {
    signal: AbortSignal.timeout(30_000),
  }).then(async (r) => {
    if (!r.ok) return _apply(null);
    return _apply(await r.json());
  });
  return _pending;
}

export const FIL = new Proxy(
  {},
  {
    get(_t, prop) {
      if (prop === Symbol.toStringTag) return "Object";
      if (prop === "then") return undefined;
      return _dict[prop];
    },
    ownKeys() {
      return Reflect.ownKeys(_dict);
    },
    getOwnPropertyDescriptor(_t, prop) {
      if (!(prop in _dict)) return undefined;
      return { configurable: true, enumerable: true, writable: false, value: _dict[prop] };
    },
    has(_t, prop) {
      return prop in _dict;
    },
  },
);
