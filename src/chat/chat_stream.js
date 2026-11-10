/**
 * Chat streaming client — Track C of `app/docs/UI_SDK_ADOPTION_PLAN.md`.
 *
 * The viewer's Chat panel currently POSTs `/v1/chat/completions` with
 * `stream: false` and waits for the whole reply (`llm_panel.js` →
 * `callGateway`). This module adds a token-by-token streaming path on top
 * of `@microsoft/fetch-event-source` (tiny; mirrors the pure-SSE approach
 * already used by `sse_dispatcher.js`).
 *
 * It is opt-in via `?chatstream=1` and degrades gracefully: if the gateway
 * responds with plain JSON instead of `text/event-stream` (the v1 default
 * — gateway streaming is the documented backend prerequisite C1), the
 * stream resolves empty so the caller can fall back to the non-streaming
 * path. Parsing + accumulation are pure functions, fully unit-testable
 * without a network; the transport is injectable for tests.
 */
import { fetchEventSource } from "@microsoft/fetch-event-source";

/** OpenAI streaming terminator. */
export const DONE_SENTINEL = "[DONE]";

/** Internal marker: the response was not an SSE stream → fall back. */
const NOT_A_STREAM = Symbol("luxon.chat.not_a_stream");

/**
 * @param {unknown} data
 * @returns {boolean} true when `data` is the OpenAI `[DONE]` sentinel.
 */
export function isDoneSentinel(data) {
  return String(data ?? "").trim() === DONE_SENTINEL;
}

/**
 * Extract the assistant text delta from one OpenAI streaming chunk
 * (`data:` payload). Handles both `delta.content` (streaming) and
 * `message.content` (some providers' final frame). Returns "" for
 * anything it can't parse — never throws.
 * @param {string|object} chunk
 * @returns {string}
 */
export function deltaFromOpenAiChunk(chunk) {
  try {
    const obj = typeof chunk === "string" ? JSON.parse(chunk) : chunk;
    const choice = obj && Array.isArray(obj.choices) ? obj.choices[0] : null;
    if (!choice) return "";
    const delta = choice.delta && choice.delta.content;
    if (typeof delta === "string") return delta;
    const message = choice.message && choice.message.content;
    return typeof message === "string" ? message : "";
  } catch {
    return "";
  }
}

/**
 * Build an accumulator that turns a sequence of streamed `data:` payloads
 * into the full assistant text. `push(data)` returns the running state.
 * @returns {{push: (data: unknown) => {done: boolean, delta: string, text: string}, readonly text: string}}
 */
export function createChatAccumulator() {
  let text = "";
  return {
    push(data) {
      if (isDoneSentinel(data)) return { done: true, delta: "", text };
      const delta = deltaFromOpenAiChunk(data);
      if (delta) text += delta;
      return { done: false, delta, text };
    },
    get text() {
      return text;
    },
  };
}

/**
 * Parse the `?chatstream=` opt-in flag. Accepts a bare search string or a
 * full href (matching the other viewer flags).
 * @param {string} [search]
 * @returns {boolean}
 */
export function chatStreamingEnabledFromUrl(search) {
  try {
    let s =
      search != null
        ? String(search)
        : typeof window !== "undefined"
          ? window.location.search
          : "";
    const q = s.indexOf("?");
    if (q >= 0) s = s.slice(q + 1);
    const hash = s.indexOf("#");
    if (hash >= 0) s = s.slice(0, hash);
    const params = new URLSearchParams(s);
    const v = (params.get("chatstream") || "").toLowerCase().trim();
    if (v === "1" || v === "true" || v === "on" || v === "yes") return true;
    // The DFMA spine co-pilot streams by default (still falls back when the
    // gateway doesn't actually stream), so ?shell=spine implies streaming — and ?shell=panes, the
    // three-pane layout of the same spine (THREE_PANE_LAYOUT.md).
    return ["spine", "panes"].includes((params.get("shell") || "").toLowerCase().trim());
  } catch {
    return false;
  }
}

/**
 * Stream a chat completion, invoking `onToken(delta, fullText)` as tokens
 * arrive and resolving with the full assistant text. Resolves with "" when
 * the gateway did not actually stream (so the caller can fall back to the
 * non-streaming request). Rejects only on genuine transport errors.
 *
 * @param {object} opts
 * @param {string} opts.url            Fully-qualified `/v1/chat/completions` URL
 * @param {string} opts.authorization  Authorization header value
 * @param {string} opts.model
 * @param {Array<{role: string, content: string}>} opts.messages
 * @param {object|null} [opts.luxonContext]  PRD §9.3 envelope (optional)
 * @param {(delta: string, fullText: string) => void} [opts.onToken]
 * @param {(fullText: string) => void} [opts.onDone]
 * @param {(err: Error) => void} [opts.onError]
 * @param {AbortSignal|null} [opts.signal]
 * @param {Function} [opts.transport]  Injectable fetchEventSource (tests)
 * @returns {Promise<string>}
 */
export async function streamChatCompletion({
  url,
  authorization,
  model,
  messages,
  luxonContext = null,
  onToken = null,
  onDone = null,
  onError = null,
  signal = null,
  transport = fetchEventSource,
} = {}) {
  const body = { model, messages, stream: true, temperature: 0.2 };
  if (luxonContext && typeof luxonContext === "object") {
    body.luxon_context = luxonContext;
  }
  const acc = createChatAccumulator();
  let finished = false;

  return new Promise((resolve, reject) => {
    const settleOk = () => {
      if (finished) return;
      finished = true;
      try {
        if (onDone) onDone(acc.text);
      } catch {
        /* listener faults must not break resolution */
      }
      resolve(acc.text);
    };
    const settleFallback = () => {
      if (finished) return;
      finished = true;
      resolve("");
    };
    const settleErr = (err) => {
      if (finished) return;
      finished = true;
      const e = err instanceof Error ? err : new Error(String(err));
      try {
        if (onError) onError(e);
      } catch {
        /* ignore */
      }
      reject(e);
    };

    Promise.resolve(
      transport(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authorization || "",
          Accept: "text/event-stream",
        },
        body: JSON.stringify(body),
        signal: signal || undefined,
        openWhenHidden: true,
        async onopen(response) {
          const ct =
            response && response.headers && typeof response.headers.get === "function"
              ? response.headers.get("content-type") || ""
              : "";
          if (response && response.ok && ct.includes("text/event-stream")) {
            return;
          }
          // Plain JSON / error response: signal a graceful fallback.
          const e = new Error("not_event_stream");
          e[NOT_A_STREAM] = true;
          throw e;
        },
        onmessage(ev) {
          const { done, delta } = acc.push(ev && ev.data);
          if (done) {
            settleOk();
            return;
          }
          if (delta && onToken) {
            try {
              onToken(delta, acc.text);
            } catch {
              /* render fault must not break the stream */
            }
          }
        },
        onclose() {
          settleOk();
        },
        onerror(err) {
          // Returning would retry; throw to stop and surface via .catch.
          throw err;
        },
      }),
    )
      .then(() => settleOk())
      .catch((err) => {
        if (err && err[NOT_A_STREAM]) {
          settleFallback();
          return;
        }
        settleErr(err);
      });
  });
}
