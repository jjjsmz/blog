// ブログ検索の共通部分。索引を作るビルド時 (Node) と検索する Worker の両方で使う
import type { Options, SearchOptions } from 'minisearch';

export type SearchDoc = {
  id: string;
  title: string;
  url: string;
  content: string;
};

// 日本語は空白で区切られないので、Intl.Segmenter で語に分ける
const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });

export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  for (const { segment, isWordLike } of segmenter.segment(text)) {
    if (isWordLike) tokens.push(segment);
  }
  return tokens;
}

export const searchOptions: SearchOptions = {
  boost: { title: 2 },
  prefix: true,
  fuzzy: 0.2,
};

// 索引を作るときと読み込むときで同じものを渡す
export const indexOptions: Options<SearchDoc> = {
  fields: ['title', 'content'],
  storeFields: ['title', 'url', 'content'],
  tokenize,
  searchOptions,
};

export function stripMarkdown(md: string): string {
  if (!md) return '';
  let s = md;
  s = s.replace(/```[\s\S]*?```/g, ' ');
  s = s.replace(/`[^`]*`/g, ' ');
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  s = s.replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, '$1');
  s = s.replace(/^\s*[#>\-+*]+\s+/gm, '');
  s = s.replace(/^\s*-{3,}\s*$/gm, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

// 最初に見つかった語の少し手前から maxLen 文字を切り出す
export function makeExcerpt(
  text: string,
  terms: string[],
  maxLen = 160,
): string {
  const lower = text.toLowerCase();
  let idx = -1;
  for (const t of terms) {
    idx = lower.indexOf(t.toLowerCase());
    if (idx >= 0) break;
  }
  const start = idx >= 0 ? Math.max(0, idx - Math.floor(maxLen * 0.25)) : 0;
  const raw = text.slice(start, start + maxLen);
  const prefix = start > 0 ? '...' : '';
  const suffix = start + maxLen < text.length ? '...' : '';
  return `${prefix}${raw}${suffix}`;
}
