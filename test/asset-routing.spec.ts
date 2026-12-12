import { exports } from "cloudflare:workers";
import { env } from "cloudflare:test";
import { describe, expect, it, vi } from "vitest";
import worker from "../src/index";

const website = "https://zako.mcgeelee.com";
const apiHosts = [
  "https://api.zako.mcgeelee.com",
  "https://zako-zako-translator.mcgeelee.workers.dev",
];

describe("website and API host routing", () => {
  it("delegates website document and asset reads, while keeping its API requests in the Worker", async () => {
    const assetFetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const testEnv = { ...env, ASSETS: {
      fetch: assetFetch,
      connect() { throw new Error("Unexpected asset socket"); },
    } };
    const request = (path: string, init?: RequestInit) =>
      new Request(new URL(path, website), init) as Parameters<typeof worker.fetch>[0];
    const document = request("/");
    const stylesheet = request("/assets/translator.css", { method: "HEAD" });
    await worker.fetch(document, testEnv);
    await worker.fetch(stylesheet, testEnv);
    expect(assetFetch.mock.calls).toEqual([[document], [stylesheet]]);

    const health = await worker.fetch(request("/health"), testEnv);
    expect(await health.json()).toMatchObject({ ok: true, configured: true });
    const preflight = await worker.fetch(request("/v1/translate", {
      method: "OPTIONS",
      headers: { Origin: website },
    }), testEnv);
    expect(preflight.status).toBe(204);
    expect(assetFetch).toHaveBeenCalledTimes(2);
  });

  it("serves the built same-origin frontend and enforces its asset CSP", async () => {
    const response = await exports.default.fetch(website);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(response.headers.get("Content-Security-Policy")).toContain("connect-src 'self';");
    expect(await response.text()).toContain('name="api-url" content="/v1/translate"');
  });

  it.each(apiHosts)("keeps the existing API contract on %s", async (origin) => {
    const discover = await exports.default.fetch(origin);
    expect(discover.status).toBe(200);
    expect(discover.headers.get("Content-Type")).toContain("application/json");
    expect(discover.headers.get("Content-Security-Policy")).toBeNull();
    expect(await discover.json()).toEqual({
      name: "zako-zako-translator",
      version: "1.3.0",
      endpoints: {
        health: "/health",
        translate: "/v1/translate",
        chatCompletions: "/v1/chat/completions",
        models: "/v1/models",
      },
    });

    const health = await exports.default.fetch(`${origin}/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({
      ok: true,
      configured: true,
      model: "deepseek-v4-flash",
      version: "1.3.0",
    });

    const models = await exports.default.fetch(`${origin}/v1/models`);
    expect(models.status).toBe(200);
    expect(await models.json()).toMatchObject({ object: "list", data: [{ id: "zako-zako-translator" }] });

    for (const [path, methods] of [
      ["/v1/translate", "POST, OPTIONS"],
      ["/v1/chat/completions", "POST, OPTIONS"],
      ["/v1/models", "GET, OPTIONS"],
    ]) {
      const preflight = await exports.default.fetch(`${origin}${path}`, {
        method: "OPTIONS",
        headers: { Origin: website },
      });
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get("Access-Control-Allow-Methods")).toBe(methods);
      expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe("*");
    }

    const missing = await exports.default.fetch(`${origin}/assets/translator.js`);
    expect(missing.status).toBe(404);
    expect(missing.headers.get("Content-Type")).toContain("application/json");
    expect(await missing.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
  });
});
