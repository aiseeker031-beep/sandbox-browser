import dns from 'node:dns/promises';
import { isPrivateOrReservedIp, validateSandboxUrl } from './url-security';

interface DnsCacheEntry {
  safe: boolean;
  reason?: string;
  expiresAt: number;
}

const DNS_CACHE_TTL_MS = 60_000;
const dnsSafetyCache = new Map<string, DnsCacheEntry>();

export async function assertSafePublicUrl(
  rawUrl: string
): Promise<{ ok: true; url: string } | { ok: false; reason: string }> {
  const checked = validateSandboxUrl(rawUrl);
  if (!checked.valid || !checked.normalizedUrl) {
    return {
      ok: false,
      reason: checked.reason || 'URL blocked by sandbox policy.',
    };
  }

  const parsed = new URL(checked.normalizedUrl);
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  // If IP literal, already checked by validateSandboxUrl
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':')) {
    if (isPrivateOrReservedIp(hostname)) {
      return {
        ok: false,
        reason: 'Private or loopback IP addresses are blocked by sandbox isolation.',
      };
    }
    return { ok: true, url: checked.normalizedUrl };
  }

  const now = Date.now();
  const cached = dnsSafetyCache.get(hostname);
  if (cached && cached.expiresAt > now) {
    if (!cached.safe) {
      return { ok: false, reason: cached.reason || 'Blocked host.' };
    }
    return { ok: true, url: checked.normalizedUrl };
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length) {
      return {
        ok: false,
        reason: `Could not resolve DNS for ${hostname}.`,
      };
    }

    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        const reason =
          'Resolved IP address belongs to a private or internal network and is blocked.';
        dnsSafetyCache.set(hostname, {
          safe: false,
          reason,
          expiresAt: now + DNS_CACHE_TTL_MS,
        });
        return { ok: false, reason };
      }
    }

    dnsSafetyCache.set(hostname, {
      safe: true,
      expiresAt: now + DNS_CACHE_TTL_MS,
    });
    return { ok: true, url: checked.normalizedUrl };
  } catch {
    return {
      ok: false,
      reason: `DNS lookup failed for ${hostname}. Check the domain name and try again.`,
    };
  }
}
