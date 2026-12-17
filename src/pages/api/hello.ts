import type { APIRoute } from 'astro';

// Worker 上でリクエストごとに実行されるサンプル
export const prerender = false;

export const GET: APIRoute = ({ url }) => {
  return Response.json({
    message: 'hello',
    path: url.pathname,
    time: new Date().toISOString(),
  });
};
