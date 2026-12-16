// Cloudflare Worker のエントリーポイント
//
// サイト本体は Astro が dist/ に吐いた静的ファイルで、Workers Static Assets が
// そのまま配信する (wrangler.toml の [assets])。この Worker が呼ばれるのは
// run_worker_first に書いたパス (/api/*) だけ。
//
// /tool 配下のページから叩くサーバー側の処理はここに足していく。

interface Env {
  ASSETS: Fetcher;
}

type Handler = (
  request: Request,
  env: Env,
  ctx: ExecutionContext,
) => Response | Promise<Response>;

// `/api/tool/<name>` のように、パスとハンドラを対応させる
const routes: Record<string, Handler> = {};

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const handler = routes[pathname.replace(/\/+$/, '')];
    if (handler) {
      return handler(request, env, ctx);
    }
    return Response.json({ error: 'not found' }, { status: 404 });
  },
} satisfies ExportedHandler<Env>;
