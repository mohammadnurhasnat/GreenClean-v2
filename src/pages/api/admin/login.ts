import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import {
  buildSessionCookie,
  createSessionToken,
  isAdminConfigured,
  verifyAdminPassword,
} from '../../../lib/admin-auth';
import { checkRateLimit, getClientIp, jsonResponse } from '../../../lib/security';
import { parseRequestBody } from '../../../lib/validation';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const clientIp = getClientIp(request);
  try {
    if (!isAdminConfigured()) {
      return jsonResponse(
        { ok: false, error: 'not_configured', message: 'ADMIN_PASSWORD secret is not configured.' },
        503,
      );
    }

    const rl = await checkRateLimit(env.DB, `admin_login:${clientIp}`, 8, 900);
    if (!rl.allowed) {
      return jsonResponse(
        { ok: false, error: 'rate_limited', message: 'Too many login attempts. Try again in 15 minutes.' },
        429,
      );
    }

    const raw = await parseRequestBody(request);
    const password = typeof raw.password === 'string' ? raw.password : '';
    const ok = await verifyAdminPassword(password);

    if (!ok) {
      console.warn(JSON.stringify({ message: 'admin_login_failed', clientIp }));
      return jsonResponse(
        { ok: false, error: 'invalid_password', message: 'Incorrect password.' },
        401,
      );
    }

    const token = await createSessionToken();
    console.log(JSON.stringify({ message: 'admin_login_success', clientIp }));

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Set-Cookie': buildSessionCookie(token, request),
      },
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'admin_login_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse({ ok: false, error: 'server_error', message: 'Login failed.' }, 500);
  }
};
