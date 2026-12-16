# blog.jsmz.dev

書き溜め

## 構成

- Astro で `dist/` に静的ビルドし、Cloudflare Workers (Static Assets) で配信する
- `/api/*` だけ Worker (`worker/index.ts`) を通る。`/tool` 配下から使うサーバー処理はここに足す
- キャッシュヘッダーは `public/_headers` で指定する

```sh
npm run dev           # Astro の開発サーバー
npm run preview       # ビルドして wrangler dev で Worker ごと確認
npm run check:worker  # Worker の型チェック
npm run deploy        # ビルドして wrangler deploy
```

## Credit

[octicon](https://primer.style/foundations/icons)
