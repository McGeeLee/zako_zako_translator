import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [html, robots, sitemap] = await Promise.all([
  readFile("dist/index.html", "utf8"),
  readFile("dist/robots.txt", "utf8"),
  readFile("dist/sitemap.xml", "utf8"),
]);

assert.match(html, /<title>Zako — AI 语气改写工具｜雌小鬼转换器<\/title>/);
assert.match(html, /rel="canonical" href="https:\/\/zako\.mcgeelee\.com\/"/);
assert.match(html, /name="description"/);
assert.match(html, /property="og:url" content="https:\/\/zako\.mcgeelee\.com\/"/);
assert.match(html, /type="application\/ld\+json"/);
assert.match(html, /https:\/\/api\.zako\.mcgeelee\.com\/v1\/translate/);
assert.doesNotMatch(html, /zako-zako-translator\.mcgeelee\.workers\.dev/);
assert.match(robots, /Sitemap: https:\/\/zako\.mcgeelee\.com\/sitemap\.xml/);
assert.match(sitemap, /<loc>https:\/\/zako\.mcgeelee\.com\/<\/loc>/);

console.log("Cloudflare Pages SEO output verified");
