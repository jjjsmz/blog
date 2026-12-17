import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import MiniSearch from 'minisearch';
import { indexOptions, makeExcerpt, type SearchDoc } from '../../utils/search';

export const prerender = false;

const MAX_QUERY_LENGTH = 100;
const MAX_RESULTS = 20;

// 索引は isolate ごとに一度だけ読み込み、以降のリクエストで使い回す
let indexPromise: Promise<MiniSearch<SearchDoc>> | undefined;

async function loadIndex(origin: string): Promise<MiniSearch<SearchDoc>> {
  if (import.meta.env.DEV) {
    // astro dev では search-index.json が静的アセットにないので、その場で作る
    const { buildSearchIndex } = await import('../../utils/searchIndex');
    return buildSearchIndex();
  }
  const res = await env.ASSETS.fetch(new URL('/search-index.json', origin));
  if (!res.ok) throw new Error(`search index: ${res.status}`);
  return MiniSearch.loadJSON<SearchDoc>(await res.text(), indexOptions);
}

export const GET: APIRoute = async ({ url }) => {
  const query = (url.searchParams.get('q') ?? '')
    .trim()
    .slice(0, MAX_QUERY_LENGTH);
  if (!query) return Response.json({ query, results: [] });

  indexPromise ??= loadIndex(url.origin).catch((e) => {
    indexPromise = undefined;
    throw e;
  });
  const index = await indexPromise;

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
