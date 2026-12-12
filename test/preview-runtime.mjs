import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const wranglerPackage = require.resolve("wrangler/package.json");
const { Miniflare, Response } = createRequire(wranglerPackage)("miniflare");

test("the mock preview streams offline and uses isolated SQLite quotas", { timeout: 20_000 }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "zako-preview-"));
  const runtimes = [];
  t.after(async () => {
    await Promise.all(runtimes.map((runtime) => runtime.dispose()));
    await rm(directory, { recursive: true, force: true });
  });
  const config = JSON.parse(await readFile(join(root, "wrangler.preview.jsonc"), "utf8"));
  assert.equal(config.name, "zako-translation-mock-preview");
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.equal(config.route ?? config.routes, undefined);
  assert.equal(config.vars.ALLOWED_ORIGINS, "https://zako-preview.mcgeelee.com");
  assert.equal(config.vars.DEEPSEEK_API_KEY, undefined);
  const [quota] = config.durable_objects.bindings;
  assert.deepEqual(config.durable_objects.bindings, [{ name: "DAILY_RATE_LIMITER", class_name: "DailyRateLimiter" }]);
  assert.deepEqual(config.migrations[0].new_sqlite_classes, [quota.class_name]);

  execFileSync(process.execPath, [
    join(dirname(wranglerPackage), "bin/wrangler.js"),
    "deploy", "--config", "wrangler.preview.jsonc", "--dry-run", "--minify", "--outdir", directory,
  ], { cwd: root, env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_WRITE_LOGS: "false" } });
  const script = await readFile(join(directory, "preview.js"), "utf8");
  assert.doesNotMatch(script, /https?:\/\/api\.deepseek\.com/);

  let outboundRequests = 0;
  function start(label, vars = {}) {
    const runtime = new Miniflare({
      name: `${config.name}-${label}`,
      host: "127.0.0.1",
      port: 0,
      modules: true,
      script,
      compatibilityDate: config.compatibility_date,
      compatibilityFlags: config.compatibility_flags,
      durableObjects: { [quota.name]: { className: quota.class_name, useSQLite: true } },
      bindings: { ...config.vars, DAILY_IP_LIMIT: "2", DAILY_SERVICE_LIMIT: "5", ...vars },
      outboundService() {
        outboundRequests += 1;
        return new Response("Outbound traffic disabled for this preview test.", { status: 502 });
      },
    });
    runtimes.push(runtime);
    return runtime;
  }
  const first = start("first");
  const second = start("second");
  const guarded = start("guarded", { DEEPSEEK_API_KEY: "test-only-must-not-be-used" });
  const firstQuota = await first.getDurableObjectNamespace(quota.name);
  const secondQuota = await second.getDurableObjectNamespace(quota.name);
  assert.notEqual(firstQuota.idFromName("translate:test").toString(), secondQuota.idFromName("translate:test").toString());

  function translate(runtime, stream = true, address = "192.0.2.1") {
    return runtime.dispatchFetch("https://zako-preview.mcgeelee.com/v1/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": address },
      body: JSON.stringify({ text: "只用于模拟预览测试", stream }),
    });
  }

  const streaming = await translate(first);
  assert.equal(streaming.status, 200);
  assert.equal(streaming.headers.get("X-Zako-Preview"), "synthetic");
  assert.match(streaming.headers.get("Content-Type"), /text\/event-stream/);
  assert.equal(streaming.headers.get("X-RateLimit-Remaining"), "1");
  const reader = streaming.body.getReader();
  const decoder = new TextDecoder();
  const initial = decoder.decode((await reader.read()).value, { stream: true });
  assert.match(initial, /这是模拟/);
  assert.doesNotMatch(initial, /响应。|\[DONE\]/);
  let rest = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    rest += decoder.decode(value, { stream: true });
  }
  rest += decoder.decode();
  assert.match(rest, /流式响应。/);
  assert.match(rest, /data: \[DONE\]/);
  reader.releaseLock();

  const cancellable = await translate(first);
  assert.equal(cancellable.status, 200);
  assert.equal(cancellable.headers.get("X-RateLimit-Remaining"), "0");
  await cancellable.body.cancel();
  const throttled = await translate(first);
  assert.equal(throttled.status, 429);
  assert.match(throttled.headers.get("Retry-After"), /^\d+$/);
  assert.equal(throttled.headers.get("X-RateLimit-Remaining"), "0");
  for (const address of ["192.0.2.2", "192.0.2.3", "192.0.2.4"]) {
    const accepted = await translate(first, false, address);
    assert.equal(accepted.status, 200);
    await accepted.json();
  }
  const capped = await translate(first, false, "192.0.2.5");
  assert.equal(capped.status, 429);
  assert.equal(capped.headers.get("X-RateLimit-Service-Remaining"), "0");
  const isolated = await translate(second, false);
  assert.equal(isolated.status, 200);
  assert.equal(isolated.headers.get("X-RateLimit-Remaining"), "1");
  assert.equal((await isolated.json()).result, "这是模拟流式响应。");
  assert.equal((await translate(guarded)).status, 503);
  assert.equal(outboundRequests, 0);
});
