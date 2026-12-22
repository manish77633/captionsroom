import { timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { HelmetOptions } from 'helmet';

/** Precomputed cost-12 bcrypt hash used to equalize login latency for unknown emails. */
export const DUMMY_PASSWORD_HASH = bcrypt.hashSync('captionroom-dummy-timing-guard', 12);

/** Safe percent-decoder that never throws URIError on malformed OAuth returnTo cookies. */
export function decodeReturnTo(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
}

/** Constant-time string comparison for OAuth state and CSRF tokens. */
export function safeEqualStrings(left: string, right: string): boolean {
  const a = Buffer.from(left, 'utf8');
  const b = Buffer.from(right, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Rejects ASCII control characters (C0 + DEL) in names and user-supplied labels. */
export const hasControlChars = (value: string) => /[\u0000-\u001f\u007f]/.test(value);

/** Checks that a Unix epoch timestamp in seconds falls within a plausible window. */
export function isReasonableEpoch(seconds: number, maxDaysPast = 366, maxDaysFuture = 45, nowMs = Date.now()): boolean {
  if (!Number.isFinite(seconds) || seconds <= 0) return false;
  const nowSec = nowMs / 1000;
  return seconds >= nowSec - maxDaysPast * 86400 && seconds <= nowSec + maxDaysFuture * 86400;
}

/** Validates Razorpay hosted checkout/invoice URLs to HTTPS on Razorpay domains only. */
export function isRazorpayHostedUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ['rzp.io', 'razorpay.com', 'rzp.in'].includes(url.hostname);
  } catch {
    return false;
  }
}

/** Hardened Helmet configuration for JSON API backends. */
export const apiHelmetOptions: HelmetOptions = {
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'none'"],
    },
  },
  hsts: { maxAge: 31_536_000, includeSubDomains: true },
  referrerPolicy: { policy: 'no-referrer' },
  crossOriginResourcePolicy: { policy: 'same-site' },
  frameguard: { action: 'deny' },
};

export const API_PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=()';
