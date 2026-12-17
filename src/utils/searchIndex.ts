import MiniSearch from 'minisearch';
import { indexOptions, type SearchDoc, stripMarkdown } from './search';
import { getContents } from './util';

export async function buildSearchIndex(): Promise<MiniSearch<SearchDoc>> {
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
