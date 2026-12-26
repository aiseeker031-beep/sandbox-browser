export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  reason?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

/**
 * Checks whether an IPv4 address belongs to a private, loopback, link-local,
 * CGNAT, multicast, or reserved range.
 */
export function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((part) => Number(part));
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
    return true;
  }

  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a >= 224) return true; // multicast & reserved
  return false;
}

/**
 * Checks whether an IPv4 or IPv6 address literal should be blocked from outbound sandbox access.
 */
export function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  // Strip IPv6 zone ID if present
  const cleaned = ip.split('%')[0];

  // IPv4 literal
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleaned)) {
    return isPrivateOrReservedIpv4(cleaned);
  }

  // IPv4-mapped IPv6 (e.g., ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (cleaned.startsWith('::ffff:')) {
    const suffix = cleaned.slice('::ffff:'.length);
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(suffix)) {
      return isPrivateOrReservedIpv4(suffix);
    }
    return true;
  }

  // Standard IPv6 loopback / unspecified / ULA / link-local / multicast
  if (
    cleaned === '::' ||
    cleaned === '::1' ||
    cleaned === '0:0:0:0:0:0:0:1' ||
    cleaned === '0:0:0:0:0:0:0:0' ||
    cleaned.startsWith('fc') ||
    cleaned.startsWith('fd') ||
    cleaned.startsWith('fe8') ||
    cleaned.startsWith('fe9') ||
    cleaned.startsWith('fea') ||
    cleaned.startsWith('feb') ||
    cleaned.startsWith('ff')
  ) {
    return true;
  }

  return false;
}

/**
 * Normalizes and validates a user-entered URL before any sandbox network access.
 * Blocks non-HTTP(S) protocols, embedded credentials, internal hostnames, and private IP ranges.
 */
export function validateSandboxUrl(rawInput: string): UrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Please enter a website URL to test.' };
  }

  if (trimmed.length > 2048) {
    return { valid: false, reason: 'URL exceeds maximum allowed length.' };
  }

  // Reject explicit disallowed schemes before adding default https://
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    if (!/^https?:\/\//i.test(trimmed)) {
      return {
        valid: false,
        reason: 'Only http:// and https:// URLs are allowed inside the sandbox.',
      };
    }
  }

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      reason: 'That does not look like a valid website address.',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      reason: 'Only http:// and https:// URLs are allowed inside the sandbox.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      reason: 'URLs containing embedded credentials are blocked for safety.',
    };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!hostname) {
    return { valid: false, reason: 'Missing hostname in URL.' };
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return {
      valid: false,
      reason: 'Local and internal network addresses are blocked by sandbox isolation.',
    };
  }

  // Numeric/obfuscated IP check (e.g. http://2130706433 or octal 0177.0.0.1)
  if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname)) {
    return {
      valid: false,
      reason: 'Raw numeric IP addresses are blocked by sandbox isolation.',
    };
  }

  // IPv4 or IPv6 literal check
  const bareHost = hostname.replace(/^\[|\]$/g, '');
  if (
    /^\d{1,3}(\.\d{1,3}){3}$/.test(bareHost) ||
    bareHost.includes(':')
  ) {
    if (isPrivateOrReservedIp(bareHost)) {
      return {
        valid: false,
        reason: 'Private, loopback, and cloud metadata IP ranges are blocked by sandbox isolation.',
      };
    }
  } else if (!hostname.includes('.')) {
    return {
      valid: false,
      reason: 'Please enter a full public domain name (for example, example.com).',
    };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
  };
}
