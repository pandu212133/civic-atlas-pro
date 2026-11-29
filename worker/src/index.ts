export interface Env {
  ALLOWED_ORIGINS?: string;
}

export const ALLOWED_FEED_HOSTS = new Set([
  'pib.gov.in',
  'www.pib.gov.in',
  'rbi.org.in',
  'www.rbi.org.in',
  'www.sebi.gov.in',
  'sebi.gov.in',
  'thehindu.com',
  'www.thehindu.com',
  'indianexpress.com',
  'www.indianexpress.com',
  'livemint.com',
  'www.livemint.com',
  'business-standard.com',
  'www.business-standard.com',
  'economictimes.indiatimes.com',
  'downtoearth.org.in',
  'www.downtoearth.org.in',
  'livelaw.in',
  'www.livelaw.in',
  'deccanchronicle.com',
  'www.deccanchronicle.com',
  'scroll.in',
  'www.scroll.in',
  'feeds.feedburner.com',
  'feeds.bbci.co.uk',
  'bbc.com',
  'www.bbc.com',
  'bbc.co.uk',
  'www.bbc.co.uk',
  'sciencedaily.com',
  'www.sciencedaily.com',
  'news.google.com',
  'prsindia.org',
  'www.prsindia.org',
  'niti.gov.in',
  'www.niti.gov.in',
  'isro.gov.in',
  'www.isro.gov.in',
  'mea.gov.in',
  'www.mea.gov.in',
  'sci.gov.in',
  'www.sci.gov.in',
  'eci.gov.in',
  'www.eci.gov.in',
  'mospi.gov.in',
  'www.mospi.gov.in',
  'ap.gov.in',
  'www.ap.gov.in',
  'psc.ap.gov.in',
  'crda.ap.gov.in',
  'apfinance.gov.in',
  'aphc.gov.in',
  'api.crossref.org',
  'api.openalex.org',
  'api.gdeltproject.org',
]);

export function isBlockedIpOrHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }

  // IPv4 literal check
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, aStr, bStr] = ipv4Match;
    const a = Number(aStr);
    const b = Number(bStr);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }

  // IPv6 loopback / unique local / link-local
  if (
    host === '::1' ||
    host === '::' ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80')
  ) {
    return true;
  }

  return false;
}

export function validateRelayTarget(rawUrl: string, allowNvidia = false): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid target URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS targets are permitted.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Non-standard ports are blocked.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Embedded URL credentials are blocked.');
  }
  if (isBlockedIpOrHostname(parsed.hostname)) {
    throw new Error('Private, loopback, and link-local addresses are blocked.');
  }

  const host = parsed.hostname.toLowerCase();
  if (allowNvidia && host === 'integrate.api.nvidia.com') {
    return parsed;
  }
  if (!ALLOWED_FEED_HOSTS.has(host)) {
    throw new Error(`Destination host "${host}" is not in the explicit allowlist.`);
  }
  return parsed;
}

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;

async function safeFetchWithValidatedRedirects(
  initialUrl: URL,
  init: RequestInit,
  timeoutMs = 12_000
): Promise<Response> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(currentUrl.toString(), {
        ...init,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location) {
          throw new Error('Redirect without Location header.');
        }
        const nextUrl = new URL(location, currentUrl);
        validateRelayTarget(nextUrl.toString(), currentUrl.hostname === 'integrate.api.nvidia.com');
        currentUrl = nextUrl;
        continue;
      }

      const contentLength = Number(resp.headers.get('content-length') ?? '0');
      if (contentLength > MAX_RESPONSE_BYTES) {
        throw new Error('Upstream payload exceeds 2 MB safety limit.');
      }
      return resp;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Exceeded maximum redirect hops.');
}

function buildCorsHeaders(origin: string | null, env: Env): Record<string, string> {
  const allowedList = (env.ALLOWED_ORIGINS ?? '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowOrigin =
    allowedList.includes('*') || (origin && allowedList.includes(origin))
      ? origin ?? '*'
      : allowedList[0] ?? 'null';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, If-None-Match, If-Modified-Since',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin');
    const corsHeaders = buildCorsHeaders(origin, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const reqUrl = new URL(request.url);

    // 1. NVIDIA API pass-through (/nvidia/v1/models, /nvidia/models, /nvidia/v1/chat/completions, /nvidia/chat/completions)
    if (reqUrl.pathname.startsWith('/nvidia/')) {
      const rawPath = reqUrl.pathname.replace(/^\/nvidia/, '');
      const nvidiaPath = rawPath.startsWith('/v1/') ? rawPath : `/v1${rawPath}`;
      if (nvidiaPath !== '/v1/models' && nvidiaPath !== '/v1/chat/completions') {
        return new Response(JSON.stringify({ error: 'Unsupported NVIDIA endpoint path.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      try {
        const target = validateRelayTarget(`https://integrate.api.nvidia.com${nvidiaPath}`, true);
        const forwardHeaders = new Headers();
        const auth = request.headers.get('Authorization');
        if (auth) forwardHeaders.set('Authorization', auth);
        forwardHeaders.set('Content-Type', 'application/json');
        forwardHeaders.set('Accept', 'application/json');

        const upstream = await safeFetchWithValidatedRedirects(
          target,
          {
            method: request.method,
            headers: forwardHeaders,
            body: request.method === 'POST' ? await request.text() : undefined,
          },
          90_000
        );

        const respHeaders = new Headers(corsHeaders);
        respHeaders.set('Content-Type', upstream.headers.get('Content-Type') ?? 'application/json');
        return new Response(upstream.body, { status: upstream.status, headers: respHeaders });
      } catch (err) {
        return new Response(
          JSON.stringify({ error: err instanceof Error ? err.message : 'NVIDIA relay error' }),
          {
            status: 502,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        );
      }
    }

    // 2. Allowlisted RSS / Public Feed Proxy (/proxy?url=...)
    if (reqUrl.pathname === '/proxy' && request.method === 'GET') {
      const targetParam = reqUrl.searchParams.get('url');
      if (!targetParam) {
        return new Response(JSON.stringify({ error: 'Missing url query parameter.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      try {
        const target = validateRelayTarget(targetParam, false);
        const upstream = await safeFetchWithValidatedRedirects(target, {
          method: 'GET',
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; CivicAtlasPro-Relay/1.0)',
            Accept:
              'application/rss+xml, application/atom+xml, application/xml, application/json, text/xml, text/html, application/xhtml+xml',
          },
        });
        const respHeaders = new Headers(corsHeaders);
        respHeaders.set('Content-Type', upstream.headers.get('Content-Type') ?? 'application/xml');
        return new Response(upstream.body, { status: upstream.status, headers: respHeaders });
      } catch (err) {
        return new Response(
          JSON.stringify({ error: err instanceof Error ? err.message : 'Blocked by relay policy' }),
          {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        );
      }
    }

    return new Response(JSON.stringify({ status: 'Civic Atlas Pro Relay OK' }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  },
};
