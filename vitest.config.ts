import { cloudflareTest } from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";

process.env.DEEPSEEK_API_KEY ??= "test-deepseek-key";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          DEEPSEEK_API_KEY: "test-deepseek-key",
        },
      },
    }),
  ],
});
