import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { isAdminAuthenticated, isAdminConfigured } from '../../../lib/admin-auth';
import { jsonResponse } from '../../../lib/security';
import { parseRequestBody } from '../../../lib/validation';

export const prerender = false;

async function ensureSettingsTable(db: D1Database) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS site_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    )
    .run();
}

export const GET: APIRoute = async ({ request }) => {
  if (!isAdminConfigured()) return jsonResponse({ ok: false, error: 'not_configured' }, 503);
  if (!(await isAdminAuthenticated(request))) return jsonResponse({ ok: false, error: 'unauthorized' }, 401);

  try {
    const db = env.DB;
    await ensureSettingsTable(db);
    const res = await db
      .prepare(`SELECT key, value, updated_at FROM site_settings WHERE key IN ('google_rating', 'google_review_count')`)
      .all<{ key: string; value: string; updated_at: string }>();

    const map = new Map((res.results || []).map((r) => [r.key, r]));
    const ratingRaw = map.get('google_rating')?.value ?? '';
    const countRaw = map.get('google_review_count')?.value ?? '';
    const rating = ratingRaw ? Number(ratingRaw) : null;
    const count = countRaw !== '' ? Number(countRaw) : null;

    return jsonResponse(
      {
        ok: true,
        rating: rating !== null && Number.isFinite(rating) ? rating : null,
        count: count !== null && Number.isFinite(count) ? count : null,
        updatedAt: map.get('google_rating')?.updated_at || map.get('google_review_count')?.updated_at || null,
      },
      200,
    );
  } catch (err) {
    console.error(JSON.stringify({ message: 'admin_gbp_get_error', error: String(err) }));
    return jsonResponse({ ok: false, error: 'server_error' }, 500);
  }
};

export const POST: APIRoute = async ({ request }) => {
  if (!isAdminConfigured()) return jsonResponse({ ok: false, error: 'not_configured' }, 503);
  if (!(await isAdminAuthenticated(request))) return jsonResponse({ ok: false, error: 'unauthorized' }, 401);

  try {
    const raw = await parseRequestBody(request);
    const clear = raw.clear === true;
    const db = env.DB;
    await ensureSettingsTable(db);

    if (clear) {
      await db
        .prepare(`DELETE FROM site_settings WHERE key IN ('google_rating', 'google_review_count')`)
        .run();
      return jsonResponse({ ok: true, rating: null, count: null }, 200);
    }

    const ratingNum = Number(raw.rating);
    const countNum =
      raw.count === '' || raw.count === null || raw.count === undefined
        ? null
        : Math.max(0, Math.round(Number(raw.count)));

    if (!Number.isFinite(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return jsonResponse(
        { ok: false, error: 'invalid_rating', message: 'Rating must be between 1.0 and 5.0.' },
        400,
      );
    }
    if (countNum !== null && (!Number.isFinite(countNum) || countNum < 0 || countNum > 1_000_000)) {
      return jsonResponse(
        { ok: false, error: 'invalid_count', message: 'Review count must be a valid non-negative number.' },
        400,
      );
    }

    const roundedRating = Math.round(ratingNum * 10) / 10;
    const nowIso = new Date().toISOString();

    await db
      .prepare(
        `INSERT INTO site_settings (key, value, updated_at)
         VALUES ('google_rating', ?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .bind(roundedRating.toFixed(1), nowIso)
      .run();

    if (countNum !== null) {
      await db
        .prepare(
          `INSERT INTO site_settings (key, value, updated_at)
           VALUES ('google_review_count', ?1, ?2)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        )
        .bind(String(countNum), nowIso)
        .run();
    } else {
      await db.prepare(`DELETE FROM site_settings WHERE key = 'google_review_count'`).run();
    }

    return jsonResponse(
      { ok: true, rating: roundedRating, count: countNum, updatedAt: nowIso },
      200,
    );
  } catch (err) {
    console.error(JSON.stringify({ message: 'admin_gbp_post_error', error: String(err) }));
    return jsonResponse({ ok: false, error: 'server_error', message: 'Could not save rating.' }, 500);
  }
};
