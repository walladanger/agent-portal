/**
 * Secret redaction and safe URL diagnostics for Local AI gateway surfaces.
 * Pure module: removes embedded credentials, query tokens, bearer/API keys,
 * and header values before any UI display or copied diagnostics payload.
 */

const SENSITIVE_QUERY_PARAM = /^(?:token|access_token|api_key|apikey|key|secret|password|auth|authorization|code|hcode|client_secret)$/i;

const TOKEN_PATTERNS: [RegExp, string][] = [
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{4,}/gi, '$1 [REDACTED]'],
  [/\b(CF-Access-Client-Secret|X-API-Key|Authorization)\s*[:=]\s*[^\s,;]+/gi, '$1: [REDACTED]'],
  [/\b(?:sk|hf|oc|alc|ob)-[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_KEY]'],
  [/([?&](?:token|access_token|api_key|apikey|key|secret|password|auth|code|hcode|client_secret)=)[^&#\s]+/gi, '$1[REDACTED]'],
];

/** Scrubs userinfo, sensitive query params, and trailing tokens from an endpoint URL. */
export function redactEndpointUrl(raw: string | undefined | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';

  const scrubbedAuthority = trimmed.replace(/^([a-z][a-z\d+.-]*:\/\/)([^/?#@]+)@/i, '$1[REDACTED]@');
  try {
    const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(scrubbedAuthority)
      ? scrubbedAuthority
      : `http://${scrubbedAuthority}`;
    const parsed = new URL(withScheme);
    const hadScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed);
    const hadUserInfo = /^([a-z][a-z\d+.-]*:\/\/)?[^/?#@]+@/i.test(trimmed);

    for (const key of [...parsed.searchParams.keys()]) {
      if (SENSITIVE_QUERY_PARAM.test(key)) {
        parsed.searchParams.set(key, '[REDACTED]');
      }
    }
    if (parsed.hash) {
      parsed.hash = '';
    }
    parsed.username = '';
    parsed.password = '';

    const cleanPath = parsed.pathname.replace(/\/auth\/connect\/[A-Za-z0-9_-]+/gi, '/auth/connect/[REDACTED]');
    const query = parsed.searchParams.toString();
    const authority = `${hadUserInfo ? '[REDACTED]@' : ''}${parsed.host}`;
    const prefix = hadScheme ? `${parsed.protocol}//` : '';
    const pathname = cleanPath === '/' && !trimmed.endsWith('/') ? '' : cleanPath;
    return `${prefix}${authority}${pathname}${query ? `?${query}` : ''}`;
  } catch {
    return redactSecretsInText(scrubbedAuthority);
  }
}

/** Redacts bearer tokens, Basic auth, API keys, URL userinfo, and query secrets from free text. */
export function redactSecretsInText(input: string | undefined | null): string {
  if (!input) return '';
  let result = input.replace(/([a-z][a-z\d+.-]*:\/\/)([^/\s?#@]+)@/gi, '$1[REDACTED]@');
  for (const [pattern, replacement] of TOKEN_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

export type RouteTransportKind = 'tailscale' | 'cloudflare' | 'lan' | 'loopback' | 'remote';

export type EndpointSecuritySummary = {
  redactedUrl: string;
  routeKind: RouteTransportKind;
  tlsValid: boolean;
  tlsLabel: 'https-configured' | 'tailscale-private' | 'cleartext-lan' | 'loopback' | 'unconfigured';
  isPrivateRoute: boolean;
};

/** Classifies a gateway URL for route preference and TLS indicator badges. */
export function inspectGatewayEndpoint(rawUrl: string | undefined | null): EndpointSecuritySummary {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) {
    return {
      redactedUrl: '',
      routeKind: 'remote',
      tlsValid: false,
      tlsLabel: 'unconfigured',
      isPrivateRoute: false,
    };
  }

  const redactedUrl = redactEndpointUrl(trimmed);
  try {
    const parsed = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`);
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const isHttps = parsed.protocol === 'https:';

    if (host === 'localhost' || host.endsWith('.localhost') || /^127(\.\d{1,3}){3}$/.test(host) || host === '::1') {
      return {
        redactedUrl,
        routeKind: 'loopback',
        tlsValid: isHttps,
        tlsLabel: 'loopback',
        isPrivateRoute: true,
      };
    }

    const isTailscale =
      host.endsWith('.ts.net') ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}$/.test(host) ||
      host.startsWith('fd7a:115c:a1e0:');
    if (isTailscale) {
      return {
        redactedUrl,
        routeKind: 'tailscale',
        tlsValid: isHttps,
        tlsLabel: isHttps ? 'https-configured' : 'tailscale-private',
        isPrivateRoute: true,
      };
    }

    const isLan =
      host.endsWith('.local') ||
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host);
    if (isLan) {
      return {
        redactedUrl,
        routeKind: 'lan',
        tlsValid: isHttps,
        tlsLabel: isHttps ? 'https-configured' : 'cleartext-lan',
        isPrivateRoute: true,
      };
    }

    const isCloudflare =
      host.endsWith('.trycloudflare.com') ||
      host.endsWith('.cfargotunnel.com') ||
      host.includes('cloudflare');
    return {
      redactedUrl,
      routeKind: isCloudflare ? 'cloudflare' : 'remote',
      tlsValid: isHttps,
      tlsLabel: isHttps ? 'https-configured' : 'cleartext-lan',
      isPrivateRoute: false,
    };
  } catch {
    return {
      redactedUrl,
      routeKind: 'remote',
      tlsValid: false,
      tlsLabel: 'unconfigured',
      isPrivateRoute: false,
    };
  }
}
