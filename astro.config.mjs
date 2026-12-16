import { unified } from '@astrojs/markdown-remark';
import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeKatex from 'rehype-katex';
import rehypeSlug from 'rehype-slug';
import remarkBreaks from 'remark-breaks';
import remarkMath from 'remark-math';
import rehypeGithubPermalinkEmbed from './src/plugins/rehypeGithubPermalinkEmbed';
import addCodeUtil from './src/plugins/remarkAddCodeUtil';
import remarkGithubPermalinkEmbed from './src/plugins/remarkGithubPermalinkEmbed';
import linkNewTab from './src/plugins/remarkLinkNewTab';
import remarkMermaidDetector from './src/plugins/remarkMermaidDetector';
import { blogLastmodSerialize } from './src/utils/blogLastmod.js';

// https://astro.build/config
export default defineConfig({
  site: 'https://blog.jsmz.dev',
  redirects: {
    '/blog': '/',
  },
  trailingSlash: 'ignore',
  // 既定は静的生成。`export const prerender = false` を書いたページだけ Worker で動く
  adapter: cloudflare({
    // og.ts などが node:fs を使うので、ビルド時の静的生成は Node で行う
    prerenderEnvironment: 'node',
    // 画像はビルド時に変換し、Cloudflare Images は使わない
    imageService: 'compile',
  }),
  // セッションは使わない (使うと KV namespace が自動作成される)
  session: false,
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => !page.match(/\/blog\/draft\//g),
      priority: 0.7,
      serialize: blogLastmodSerialize,
    }),
  ],
  markdown: {
    shikiConfig: {
      theme: 'github-dark-dimmed',
      wrap: true,
    },
    syntaxHighlight: {
      type: 'shiki',
      excludeLangs: ['mermaid'],
    },
    processor: unified({
      remarkPlugins: [
        addCodeUtil,
        remarkGithubPermalinkEmbed,
        linkNewTab,
        remarkMermaidDetector,
        remarkMath,
        remarkBreaks,
      ],
      rehypePlugins: [
        rehypeGithubPermalinkEmbed,
        rehypeKatex,
        rehypeSlug,
        [
          rehypeAutolinkHeadings,
          {
            behavior: 'wrap',
          },
        ],
      ],
    }),
  },
  vite: {
    optimizeDeps: {
      exclude: ['sharp'],
    },
  },
});
