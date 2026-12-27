import type { APIRoute } from 'astro';

export const prerender = false;

// 使う項目だけ。プランや接続によって入らないものがある
// https://developers.cloudflare.com/workers/runtime-apis/request/#incomingrequestcfproperties
type Cf = Partial<{
  tlsVersion: string;
  tlsCipher: string;
  tlsClientKeyExchangeGroup: string;
  tlsClientHelloLength: string;
  tlsClientCiphersSha1: string;
  tlsClientExtensionsSha1: string;
  httpProtocol: string;
  clientAcceptEncoding: string | null;
  clientTcpRtt: number;
  clientQuicRtt: number;
  colo: string;
  asn: number;
  asOrganization: string;
  country: string | null;
  region: string | null;
  city: string | null;
  timezone: string;
}>;

type Value = string | number | null | undefined;

/** 値のない項目を落とす */
const compact = (group: Record<string, Value>) =>
  Object.fromEntries(
    Object.entries(group).filter(([, value]) => value != null && value !== ''),
  );

function collect(request: Request) {
  const cf = (request as Request & { cf?: Cf }).cf ?? {};
  const ip = request.headers.get('cf-connecting-ip');

  return {
    tls: compact({
      version: cf.tlsVersion,
      cipher: cf.tlsCipher,
      keyExchangeGroup: cf.tlsClientKeyExchangeGroup,
      clientHelloLength: cf.tlsClientHelloLength,
      clientCiphersSha1: cf.tlsClientCiphersSha1,
      clientExtensionsSha1: cf.tlsClientExtensionsSha1,
    }),
    http: compact({
      protocol: cf.httpProtocol,
      // Cloudflare が Accept-Encoding を書き換えたときだけ、元の値が cf に入る
      acceptEncoding:
        cf.clientAcceptEncoding ?? request.headers.get('accept-encoding'),
    }),
    network: compact({
      // HTTP/3 では clientTcpRtt がなく、clientQuicRtt が入る
      rttMs: cf.clientTcpRtt ?? cf.clientQuicRtt,
      colo: cf.colo,
    }),
    client: compact({
      ip,
      ipVersion: ip && (ip.includes(':') ? 'IPv6' : 'IPv4'),
      asn: cf.asn,
      asOrganization: cf.asOrganization,
      country: cf.country,
      region: cf.region,
      city: cf.city,
      timezone: cf.timezone,
    }),
    headers: Object.fromEntries(request.headers),
  };
}

export const GET: APIRoute = ({ request, url }) => {
  const info = collect(request);
  const headers = { 'Cache-Control': 'no-store' };

  const format = url.searchParams.get('format');
  const asText = format
    ? format === 'text'
    : request.headers.get('accept')?.includes('text/plain');
  if (!asText) return Response.json(info, { headers });

  const lines = Object.entries(info).flatMap(([group, values]) =>
    Object.entries(values).map(([key, value]) => `${group}.${key}: ${value}`),
  );
  return new Response(`${lines.join('\n')}\n`, { headers });
};
