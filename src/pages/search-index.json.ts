import type { APIRoute } from 'astro';
import { buildSearchIndex } from '../utils/searchIndex';

// ビルド時に作る検索索引。/api/search が Worker で読み込む
export const GET: APIRoute = async () => {
  const index = await buildSearchIndex();
  return new Response(JSON.stringify(index), {
    headers: { 'Content-Type': 'application/json' },
  });
};
