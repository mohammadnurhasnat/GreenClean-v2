import { env } from 'cloudflare:workers';

export const ADMIN_COOKIE_NAME = 'gc_admin_session';
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours

const encoder = new TextEncoder();

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** Constant-time byte comparison to prevent timing attacks on secrets/signatures. */
export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256(value: string): Promise<Uint8Array> {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return new Uint8Array(buf);
}

function getWorkerSecrets(): { adminPassword: string; signingSecret: string } {
  const w = env as unknown as Record<string, string | undefined>;
  const adminPassword = w.ADMIN_PASSWORD || '';
  const signingSecret = w.ADMIN_SESSION_SECRET || adminPassword;
  return { adminPassword, signingSecret };
}

export async function verifyAdminPassword(candidate: string): Promise<boolean> {
  const { adminPassword } = getWorkerSecrets();
  if (!adminPassword || !candidate) return false;
  const [a, b] = await Promise.all([sha256(candidate), sha256(adminPassword)]);
  return timingSafeEqualBytes(a, b);
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(`gc-admin-hmac:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function createSessionToken(): Promise<string> {
  const { signingSecret } = getWorkerSecrets();
  if (!signingSecret) throw new Error('ADMIN_PASSWORD_NOT_CONFIGURED');

  const nonce = new Uint8Array(16);
  crypto.getRandomValues(nonce);
  const payloadObj = {
    sub: 'admin',
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    n: base64UrlEncode(nonce),
  };
  const payloadB64 = base64UrlEncode(encoder.encode(JSON.stringify(payloadObj)));
  const key = await importHmacKey(signingSecret);
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  const sigB64 = base64UrlEncode(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export function buildSessionCookie(token: string, request: Request): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const parts = [
    `${ADMIN_COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookie(request: Request): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return part.slice(idx + 1).trim();
  }
  return null;
}

export async function isAdminAuthenticated(request: Request): Promise<boolean> {
  const { signingSecret } = getWorkerSecrets();
  if (!signingSecret) return false;
  const token = getCookie(request, ADMIN_COOKIE_NAME);
  if (!token) return false;
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const payloadB64 = token.slice(0, dot);
  const sigB64 = token.slice(dot + 1);
  const sigBytes = base64UrlDecode(sigB64);
  if (!sigBytes) return false;

  const key = await importHmacKey(signingSecret);
  const expectedBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  const expectedBytes = new Uint8Array(expectedBuf);
  if (!timingSafeEqualBytes(sigBytes, expectedBytes)) return false;

  const payloadBytes = base64UrlDecode(payloadB64);
  if (!payloadBytes) return false;
  try {
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      sub?: string;
      exp?: number;
    };
    const now = Math.floor(Date.now() / 1000);
    return payload.sub === 'admin' && typeof payload.exp === 'number' && payload.exp > now;
  } catch {
    return false;
  }
}

export function isAdminConfigured(): boolean {
  return Boolean(getWorkerSecrets().adminPassword);
}
