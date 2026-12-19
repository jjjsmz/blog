import MiniSearch from 'minisearch';
import { indexOptions, type SearchDoc, stripMarkdown } from './search';
import type { SerializedIndex } from './searchEngine';
import { getContents } from './util';

async function buildMiniSearch(): Promise<MiniSearch<SearchDoc>> {
  const docs: SearchDoc[] = (await getContents())
    // exclude "sample" tag posts
    .filter((p) => !p.data.tags.includes('sample'))
    .map((p) => ({
      id: p.id,
      title: p.data.title,
      url: `/blog/${p.id}/`,
      content: stripMarkdown(typeof p.body === 'string' ? p.body : ''),
    }));
  const index = new MiniSearch<SearchDoc>(indexOptions);
  index.addAll(docs);
  return index;
}

// 索引は MiniSearch で作り、語をソートした形で書き出す (searchEngine.ts で読む)
export async function buildSearchIndex(): Promise<SerializedIndex> {
  const json = (await buildMiniSearch()).toJSON() as unknown as SerializedIndex;
  json.index.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return json;
}
