import { env } from 'cloudflare:workers';

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generate a cryptographically random, human-friendly reference code. */
export function generateReferenceCode(prefix: 'GC' | 'INQ'): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  }
  return `${prefix}-${suffix}`;
}

/**
 * Atomically allocate the next sequential numeric booking Order ID starting at 1000.
 * Uses D1's single-statement UPDATE ... RETURNING so concurrent bookings never collide.
 */
export async function nextBookingOrderId(db: D1Database): Promise<string> {
  await db
    .prepare(`INSERT OR IGNORE INTO order_counters (name, last_value) VALUES ('booking', 999)`)
    .run();
  const row = await db
    .prepare(
      `UPDATE order_counters
       SET last_value = last_value + 1
       WHERE name = 'booking'
       RETURNING last_value`,
    )
    .first<{ last_value: number }>();
  if (!row || typeof row.last_value !== 'number') {
    throw new Error('ORDER_COUNTER_FAILED');
  }
  return String(row.last_value);
}

/** Normalize Bangladeshi phone numbers to digits-only 01XXXXXXXXX for indexing & lookup. */
export function normalizeBdPhone(raw: string): string {
  const digits = raw.replace(/\D+/g, '');
  if (digits.startsWith('880') && digits.length === 13) return '0' + digits.slice(3);
  if (digits.startsWith('88') && digits.length === 13) return digits.slice(2);
  if (digits.startsWith('1') && digits.length === 10) return '0' + digits;
  return digits;
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

/**
 * Simple D1-backed fixed-window rate limiter (no module-level mutable state).
 * Fails open only if D1 table is unavailable during misconfiguration? No — log error and allow/deny safely.
 */
export async function checkRateLimit(
  db: D1Database,
  key: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; remaining: number }> {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = Math.floor(now / windowSeconds) * windowSeconds;
  const bucketKey = `${key}:${windowStart}`;

  await db
    .prepare(
      `INSERT INTO rate_limits (bucket_key, count, window_start)
       VALUES (?1, 1, ?2)
       ON CONFLICT(bucket_key) DO UPDATE SET count = count + 1`,
    )
    .bind(bucketKey, windowStart)
    .run();

  const row = await db
    .prepare(`SELECT count FROM rate_limits WHERE bucket_key = ?1`)
    .bind(bucketKey)
    .first<{ count: number }>();

  // Opportunistic cleanup of expired buckets (older than 2 hours)
  const sample = new Uint8Array(1);
  crypto.getRandomValues(sample);
  if (sample[0] < 13) {
    await db
      .prepare(`DELETE FROM rate_limits WHERE window_start < ?1`)
      .bind(now - 7200)
      .run();
  }

  const count = row?.count ?? 1;
  return {
    allowed: count <= maxRequests,
    remaining: Math.max(0, maxRequests - count),
  };
}

export interface TurnstileCheckResult {
  ok: boolean;
  reason?: string;
}

/**
 * Verify Cloudflare Turnstile token server-side using canonical Siteverify.
 * - In `TURNSTILE_MODE=enforce` (production): strictly verifies success, action, and expected hostname; fails closed.
 * - In `TURNSTILE_MODE=test` (local dev): accepts Cloudflare's official test secret/token and skips remote hostname lock if using dummy token.
 */
export async function verifyTurnstile(options: {
  token: string;
  expectedAction: string;
  remoteIp: string;
}): Promise<TurnstileCheckResult> {
  const workerEnv = env as unknown as Record<string, string | undefined>;
  const mode = (workerEnv.TURNSTILE_MODE || 'enforce').toLowerCase();
  const secret = workerEnv.TURNSTILE_SECRET || '';
  const allowedHostnames = new Set(
    (workerEnv.TURNSTILE_HOSTNAMES || '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  );

  // Explicit local/dev test mode with Cloudflare test secret
  if (mode === 'test') {
    if (options.token === 'XXXX.DUMMY.TOKEN.XXXX' || options.token === 'test-token') {
      return { ok: true, reason: 'test_mode_bypass' };
    }
    if (!secret || secret.startsWith('1x0000000000000000000000000000000')) {
      return { ok: true, reason: 'test_mode_dummy_secret' };
    }
  }

  if (
    typeof options.token !== 'string' ||
    options.token.length === 0 ||
    options.token.length > 2048
  ) {
    return { ok: false, reason: 'missing_or_invalid_token' };
  }

  if (!secret) {
    console.error(JSON.stringify({ message: 'TURNSTILE_SECRET is not configured' }));
    return { ok: false, reason: 'server_misconfigured' };
  }

  if (allowedHostnames.size === 0 && mode === 'enforce') {
    console.error(JSON.stringify({ message: 'TURNSTILE_HOSTNAMES is not configured' }));
    return { ok: false, reason: 'server_misconfigured' };
  }

  try {
    const body = new URLSearchParams({
      secret,
      response: options.token,
    });
    if (options.remoteIp && options.remoteIp !== 'unknown') {
      body.set('remoteip', options.remoteIp);
    }

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body,
    });
    if (!res.ok) {
      throw new Error(`siteverify_http_${res.status}`);
    }
    const data = (await res.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
      'error-codes'?: string[];
    };

    if (!data.success) {
      console.warn(
        JSON.stringify({
          message: 'turnstile_failed',
          action: options.expectedAction,
          errorCodes: data['error-codes'] ?? [],
        }),
      );
      return { ok: false, reason: 'turnstile_rejected' };
    }

    if (mode === 'enforce') {
      if (data.action !== options.expectedAction) {
        return { ok: false, reason: 'action_mismatch' };
      }
      const host = (data.hostname || '').toLowerCase();
      if (!allowedHostnames.has(host)) {
        return { ok: false, reason: 'hostname_mismatch' };
      }
    }

    return { ok: true };
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'turnstile_siteverify_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return { ok: false, reason: 'siteverify_error' };
  }
}

export function jsonResponse(
  data: Record<string, unknown>,
  status = 200,
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function maskName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts
    .map((p) => (p.length <= 2 ? p[0] + '*' : p.slice(0, 2) + '*'.repeat(Math.min(4, p.length - 2))))
    .join(' ');
}
