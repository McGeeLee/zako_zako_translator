import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

function replaceSingle(source, pattern, replacement, field) {
  if ([...source.matchAll(pattern)].length !== 1) {
    throw new Error(`Expected exactly one ${field} in the source build.`);
  }
  return source.replace(pattern, replacement);
}

const [html, headers] = await Promise.all([
  readFile("index.html", "utf8"),
  readFile("_headers", "utf8"),
]);

const workerHtml = replaceSingle(
  html,
  /(<meta\s+name="api-url"\s+content=")https:\/\/[a-z0-9.-]+\/v1\/translate("\s*\/?>)/g,
  "$1/v1/translate$2",
  "absolute API endpoint",
);
let workerHeaders = headers;
for (const directive of ["script-src", "connect-src"]) {
  const pattern = new RegExp(`\\b${directive} [^;\\r\\n]+`, "g");
  workerHeaders = replaceSingle(workerHeaders, pattern, `${directive} 'self'`, `CSP ${directive} directive`);
}

// Keep edge analytics from modifying the Worker HTML outside its same-origin CSP.
const htmlCacheHeader = "  Cache-Control: public, max-age=0, must-revalidate, no-transform";
workerHeaders = `${workerHeaders.trimEnd()}\n\n/\n${htmlCacheHeader}\n\n/index.html\n${htmlCacheHeader}\n`;

await rm("dist", { force: true, recursive: true });
await mkdir("dist", { recursive: true });
await cp("index.html", "dist/index.html");
await cp("assets", "dist/assets", { recursive: true });
await cp("_headers", "dist/_headers");

await rm("dist-worker", { force: true, recursive: true });
await mkdir("dist-worker", { recursive: true });
await cp("dist/assets", "dist-worker/assets", { recursive: true });
await writeFile("dist-worker/index.html", workerHtml);
await writeFile("dist-worker/_headers", workerHeaders);
