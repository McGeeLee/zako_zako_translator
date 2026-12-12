import { createTranslatorWorker } from "./translator";

export { DailyRateLimiter } from "./translator";

const translator = createTranslatorWorker({
  configured(env) {
    return Boolean(
      env.DEEPSEEK_API_KEY &&
        env.DEEPSEEK_API_KEY !== "local-development-placeholder",
    );
  },
  request(env, body, signal) {
    return fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
        "Content-Type": "application/json",
      },
      body,
      signal,
    });
  },
});

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const isWebsiteRead = url.hostname === "zako.mcgeelee.com" &&
      (request.method === "GET" || request.method === "HEAD");
    const isApiPath = url.pathname === "/health" || url.pathname.startsWith("/v1/");
    if (isWebsiteRead && !isApiPath) return env.ASSETS.fetch(request);
    return translator.fetch(request, env);
  },
} satisfies ExportedHandler<Env>;
