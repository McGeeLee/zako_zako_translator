import { cp, mkdir, rm } from "node:fs/promises";

await rm("dist", { force: true, recursive: true });
await mkdir("dist", { recursive: true });
await cp("index.html", "dist/index.html");
await cp("public", "dist", { recursive: true });
