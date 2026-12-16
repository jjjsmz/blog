# blog.jsmz.dev

書き溜め

## 構成

- Astro + `@astrojs/cloudflare` で Cloudflare Workers に載せる
- ページは基本的に静的生成。`export const prerender = false` を書いたページやエンドポイントだけ Worker で動く (`/tool` 配下のサーバー処理など)
- キャッシュヘッダーは `public/_headers` で指定する

```sh
npm run dev      # Astro の開発サーバー
npm run preview  # ビルドして wrangler dev で Worker ごと確認
npm run deploy   # ビルドして wrangler deploy
```

## Credit

[octicon](https://primer.style/foundations/icons)
