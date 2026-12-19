import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { makeExcerpt } from '../../utils/search';
import { SearchIndex, type SerializedIndex } from '../../utils/searchEngine';

export const prerender = false;

const MAX_QUERY_LENGTH = 100;
const MAX_RESULTS = 20;

// 索引は isolate ごとに一度だけ読み込み、以降のリクエストで使い回す
let indexPromise: Promise<SearchIndex> | undefined;

async function loadIndex(origin: string): Promise<SearchIndex> {
  if (import.meta.env.DEV) {
    // astro dev では search-index.json が静的アセットにないので、その場で作る
    const { buildSearchIndex } = await import('../../utils/searchIndex');
    return new SearchIndex(await buildSearchIndex());
  }
  const res = await env.ASSETS.fetch(new URL('/search-index.json', origin));
  if (!res.ok) throw new Error(`search index: ${res.status}`);
  return new SearchIndex((await res.json()) as SerializedIndex);
}

export const GET: APIRoute = async ({ url }) => {
  const query = (url.searchParams.get('q') ?? '')
    .trim()
    .slice(0, MAX_QUERY_LENGTH);
  // q が空のときも索引は読み込む (検索ダイアログを開いたときの先読み)
  indexPromise ??= loadIndex(url.origin).catch((e) => {
    indexPromise = undefined;
    throw e;
  });
  const index = await indexPromise;
  if (!query) return Response.json({ query, results: [] });

  const results = index
    .search(query)
    .slice(0, MAX_RESULTS)
    .map((hit) => ({
      title: hit.title as string,
      url: hit.url as string,
      excerpt: makeExcerpt(hit.content as string, hit.terms),
      // ハイライトする語 (索引中の語。前方一致やあいまい一致で広がったものを含む)
      terms: hit.terms,
    }));

  return Response.json(
    { query, results },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
};
