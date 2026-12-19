/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

// @astrojs/cloudflare が Worker に渡すバインディング (wrangler.toml の [assets])
declare module 'cloudflare:workers' {
  export const env: {
    ASSETS: { fetch(input: Request | URL | string): Promise<Response> };
  };
}
