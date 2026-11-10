function _isThenable(value) {
  return Boolean(value && typeof value.then === "function");
}

/** Defer entry.mount() until first open. Sync mounts stay sync. */
export function attachLazyMount(entry, opts = {}) {
  const { mount, panelEl, toggleBtn, host, onMountError, onFirstAsyncOpen } = opts;
  let done = false;
  let mountResult = null;
  let inflight = null;

  function ensureMounted() {
    if (done) return mountResult;
    if (inflight) return inflight;
    if (typeof mount !== "function") {
      done = true;
      entry.mountResult = null;
      return null;
    }
    let result;
    try {
      result = mount({ panelEl, toggleBtn, host });
    } catch (err) {
      onMountError?.(err);
      throw err;
    }
    if (_isThenable(result)) {
      inflight = result.then(
        (resolved) => {
          mountResult = resolved;
          entry.mountResult = resolved;
          done = true;
          inflight = null;
          return resolved;
        },
        (err) => {
          inflight = null;
          onMountError?.(err);
          throw err;
        },
      );
      return inflight;
    }
    mountResult = result;
    entry.mountResult = result;
    done = true;
    return result;
  }

  entry.ensureMounted = ensureMounted;
  entry.mountResult = null;

  if (toggleBtn && typeof toggleBtn.addEventListener === "function") {
    toggleBtn.addEventListener(
      "click",
      () => {
        if (done) return;
        let result;
        try {
          result = ensureMounted();
        } catch {
          return;
        }
        if (_isThenable(result)) {
          const panel = panelEl;
          result
            .then(() => {
              onFirstAsyncOpen?.();
              // Mount registers the legacy toggle during this click. Force-open
              // sets .visible, then that toggle sees the same click and closes.
              // Restore after the click. A later click still toggles.
              const restore = () => {
                if (panel instanceof HTMLElement && !panel.classList.contains("visible")) {
                  panel.classList.add("visible");
                }
              };
              const view = toggleBtn.ownerDocument?.defaultView;
              if (view && typeof view.setTimeout === "function") view.setTimeout(restore, 0);
              else restore();
            })
            .catch(() => {});
        }
      },
      { capture: true },
    );
  }

  return entry;
}

export function isThenable(value) {
  return _isThenable(value);
}
