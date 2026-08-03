// Runtime-only binding. Its value is supplied as a Cloudflare Secret in
// production or through .dev.vars locally, never through wrangler.jsonc.
interface Env {
  DEEPSEEK_API_KEY: string;
}

declare namespace Cloudflare {
  interface Env {
    DEEPSEEK_API_KEY: string;
  }
}
