import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { jsonResponse } from '../../lib/security';

export const prerender = false;

const eventSchema = z.object({
  type: z.enum([
    'pageview',
    'click',
    'scroll',
    'exit',
    'form_start',
    'booking_submit',
    'track_search',
  ]),
  path: z.string().trim().min(1).max(160),
  label: z.string().trim().max(120).optional().default(''),
  scroll: z.number().int().min(0).max(100).optional(),
});

const batchSchema = z.object({
  sessionId: z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/),
  visitorId: z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/),
  lang: z.enum(['en', 'bn']).default('en'),
  device: z.enum(['mobile', 'tablet', 'desktop']).default('mobile'),
  referrer: z.string().max(200).optional().default(''),
  events: z.array(eventSchema).min(1).max(15),
});

function isLikelyBot(request: Request): boolean {
  const ua = (request.headers.get('user-agent') || '').toLowerCase();
  if (!ua) return true;
  return /bot|crawl|spider|slurp|headless|lighthouse|pingdom|uptimerobot/.test(ua);
}

export const POST: APIRoute = async ({ request }) => {
  try {
    if (isLikelyBot(request)) {
      return jsonResponse({ ok: true, skipped: true }, 202);
    }

    const rawText = await request.text();
    if (rawText.length > 8192) {
      return jsonResponse({ ok: false, error: 'payload_too_large' }, 413);
    }
    const parsed = batchSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) {
      return jsonResponse({ ok: false, error: 'invalid_event' }, 400);
    }

    const { sessionId, visitorId, lang, device, referrer, events } = parsed.data;
    // Never track admin dashboard paths
    const validEvents = events.filter(
      (ev) => !ev.path.startsWith('/admin') && !ev.path.startsWith('/api/'),
    );
    if (validEvents.length === 0) {
      return jsonResponse({ ok: true, skipped: true }, 202);
    }

    const db = env.DB;
    const firstPath = validEvents[0].path;
    const lastEvent = validEvents[validEvents.length - 1];
    const pageviewCount = validEvents.filter((e) => e.type === 'pageview').length;
    const clickCount = validEvents.filter((e) => e.type === 'click').length;
    const maxScroll = validEvents.reduce((acc, e) => Math.max(acc, e.scroll ?? 0), 0);
    const converted = validEvents.some((e) => e.type === 'booking_submit') ? 1 : 0;
    const exitEvent = [...validEvents].reverse().find((e) => e.type === 'exit');

    const safeRef = referrer ? referrer.slice(0, 200) : null;

    const stmts: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT INTO analytics_sessions (
            session_id, visitor_id, lang, device, referrer,
            entry_path, last_path, exit_path, max_scroll, pageviews, clicks, converted
          ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
          ON CONFLICT(session_id) DO UPDATE SET
            last_path = excluded.last_path,
            exit_path = COALESCE(excluded.exit_path, analytics_sessions.exit_path),
            max_scroll = MAX(analytics_sessions.max_scroll, excluded.max_scroll),
            pageviews = analytics_sessions.pageviews + excluded.pageviews,
            clicks = analytics_sessions.clicks + excluded.clicks,
            converted = MAX(analytics_sessions.converted, excluded.converted),
            last_seen_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')`,
        )
        .bind(
          sessionId,
          visitorId,
          lang,
          device,
          safeRef,
          firstPath,
          lastEvent.path,
          exitEvent ? exitEvent.path : null,
          maxScroll,
          pageviewCount,
          clickCount,
          converted,
        ),
    ];

    for (const ev of validEvents) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO analytics_events (session_id, visitor_id, event_type, path, label, scroll_depth)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
          )
          .bind(
            sessionId,
            visitorId,
            ev.type,
            ev.path,
            ev.label || null,
            ev.scroll ?? null,
          ),
      );
    }

    await db.batch(stmts);
    return jsonResponse({ ok: true }, 202);
  } catch (err) {
    // Analytics must never surface noisy 500s to visitors
    console.warn(
      JSON.stringify({
        message: 'analytics_ingest_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse({ ok: false }, 202);
  }
};
