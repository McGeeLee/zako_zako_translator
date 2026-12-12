import { createTranslatorWorker } from "./translator";

export { DailyRateLimiter } from "./translator";

type PreviewEnv = Env & { ZAKO_SYNTHETIC_PREVIEW?: string };

const fragments = ["这是模拟", "流式响应。"];
const usage = { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 };
const completion = {
  id: "zako-preview-synthetic",
  created: 0,
  model: "zako-preview-synthetic",
};

function syntheticStream(signal: AbortSignal): Response {
  const encoder = new TextEncoder();
  const frame = (data: object | "[DONE]") =>
    encoder.encode(`data: ${typeof data === "string" ? data : JSON.stringify(data)}\n\n`);
  const envelope = { ...completion, object: "chat.completion.chunk" };
  const events = [
    ...fragments.map((content) => frame({
      ...envelope,
      choices: [{ index: 0, delta: { content }, finish_reason: null }],
    })),
    frame({ ...envelope, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
    frame({ ...envelope, choices: [], usage }),
    frame("[DONE]"),
  ];

  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let position = 0;
      const abort = () => {
        stop();
        controller.error(signal.reason);
      };
      stop = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
      };
      const send = () => {
        controller.enqueue(events[position++]);
        if (position === events.length) {
          stop();
          controller.close();
        } else {
          timer = setTimeout(send, 150);
        }
      };
      if (signal.aborted) {
        abort();
        return;
      }
      signal.addEventListener("abort", abort, { once: true });
      send();
    },
    cancel() {
      stop();
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
}

const mockWorker = createTranslatorWorker({
  configured: () => true,
  async request(_env, body, signal) {
    signal.throwIfAborted();
    if (JSON.parse(body).stream === true) return syntheticStream(signal);
    return Response.json({
      ...completion,
      object: "chat.completion",
      choices: [{ index: 0, message: { role: "assistant", content: fragments.join("") }, finish_reason: "stop" }],
      usage,
    });
  },
});

export default {
  async fetch(request, env): Promise<Response> {
    // This entry point must only run with a mock configuration.
    if (env.ZAKO_SYNTHETIC_PREVIEW !== "1" || "DEEPSEEK_API_KEY" in env) {
      return new Response("Synthetic preview configuration required.", { status: 503 });
    }
    const response = await mockWorker.fetch(request, env);
    const headers = new Headers(response.headers);
    headers.set("X-Zako-Preview", "synthetic");
    return new Response(response.body, { status: response.status, headers });
  },
} satisfies ExportedHandler<PreviewEnv>;
