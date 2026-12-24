import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { isAdminAuthenticated, isAdminConfigured } from '../../../lib/admin-auth';
import { jsonResponse } from '../../../lib/security';

export const prerender = false;

interface SessionRow {
  session_id: string;
  visitor_id: string;
  lang: string;
  device: string;
  referrer: string | null;
  entry_path: string;
  last_path: string;
  exit_path: string | null;
  max_scroll: number;
  pageviews: number;
  clicks: number;
  converted: number;
  started_at: string;
  last_seen_at: string;
}

interface EventRow {
  session_id: string;
  event_type: string;
  path: string;
  label: string | null;
  scroll_depth: number | null;
  created_at: string;
}

export const GET: APIRoute = async ({ request, url }) => {
  try {
    if (!isAdminConfigured()) return jsonResponse({ ok: false, error: 'not_configured' }, 503);
    if (!(await isAdminAuthenticated(request))) {
      return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
    }

    const range = url.searchParams.get('range') || '30d';
    const daysMap: Record<string, number> = { '1d': 1, '7d': 7, '30d': 30, '365d': 365 };
    const days = daysMap[range] ?? 30;
    const sinceIso = new Date(Date.now() - days * 86400 * 1000).toISOString();

    const db = env.DB;
    const [
      summaryRes,
      deviceRes,
      topPagesRes,
      exitsRes,
      topClicksRes,
      funnelRes,
      sessionsRes,
    ] = await Promise.all([
      db
        .prepare(
          `SELECT
             COUNT(*) AS sessions,
             COUNT(DISTINCT visitor_id) AS unique_visitors,
             COALESCE(SUM(pageviews), 0) AS pageviews,
             COALESCE(SUM(clicks), 0) AS clicks,
             COALESCE(ROUND(AVG(max_scroll)), 0) AS avg_scroll,
             COALESCE(SUM(converted), 0) AS conversions
           FROM analytics_sessions
           WHERE started_at >= ?1`,
        )
        .bind(sinceIso)
        .first<Record<string, number>>(),

      db
        .prepare(
          `SELECT device, COUNT(*) AS count
           FROM analytics_sessions
           WHERE started_at >= ?1
           GROUP BY device
           ORDER BY count DESC`,
        )
        .bind(sinceIso)
        .all<{ device: string; count: number }>(),

      db
        .prepare(
          `SELECT
             path,
             COUNT(*) AS views,
             COUNT(DISTINCT session_id) AS sessions
           FROM analytics_events
           WHERE event_type = 'pageview' AND created_at >= ?1
           GROUP BY path
           ORDER BY views DESC
           LIMIT 15`,
        )
        .bind(sinceIso)
        .all<{ path: string; views: number; sessions: number }>(),

      db
        .prepare(
          `SELECT
             COALESCE(exit_path, last_path) AS path,
             COUNT(*) AS exits,
             ROUND(AVG(max_scroll)) AS avg_scroll
           FROM analytics_sessions
           WHERE started_at >= ?1
           GROUP BY COALESCE(exit_path, last_path)
           ORDER BY exits DESC
           LIMIT 15`,
        )
        .bind(sinceIso)
        .all<{ path: string; exits: number; avg_scroll: number }>(),

      db
        .prepare(
          `SELECT label, path, COUNT(*) AS clicks
           FROM analytics_events
           WHERE event_type = 'click' AND label IS NOT NULL AND label != '' AND created_at >= ?1
           GROUP BY label, path
           ORDER BY clicks DESC
           LIMIT 15`,
        )
        .bind(sinceIso)
        .all<{ label: string; path: string; clicks: number }>(),

      db
        .prepare(
          `SELECT
             COUNT(DISTINCT session_id) AS total,
             COUNT(DISTINCT CASE WHEN path LIKE '%/services%' OR path LIKE '%/pricing%' THEN session_id END) AS service_or_price,
             COUNT(DISTINCT CASE WHEN path LIKE '%/book%' AND path NOT LIKE '%booking-status%' THEN session_id END) AS book_page,
             COUNT(DISTINCT CASE WHEN event_type = 'form_start' THEN session_id END) AS form_started,
             COUNT(DISTINCT CASE WHEN event_type = 'booking_submit' THEN session_id END) AS booked
           FROM analytics_events
           WHERE created_at >= ?1`,
        )
        .bind(sinceIso)
        .first<Record<string, number>>(),

      db
        .prepare(
          `SELECT session_id, visitor_id, lang, device, referrer, entry_path, last_path,
                  exit_path, max_scroll, pageviews, clicks, converted, started_at, last_seen_at
           FROM analytics_sessions
           WHERE started_at >= ?1
           ORDER BY last_seen_at DESC
           LIMIT 35`,
        )
        .bind(sinceIso)
        .all<SessionRow>(),
    ]);

    const sessions = sessionsRes.results || [];
    const eventsBySession = new Map<string, EventRow[]>();

    if (sessions.length > 0) {
      const ids = sessions.map((s) => s.session_id);
      const placeholders = ids.map((_, idx) => `?${idx + 1}`).join(',');
      const evRes = await db
        .prepare(
          `SELECT session_id, event_type, path, label, scroll_depth, created_at
           FROM analytics_events
           WHERE session_id IN (${placeholders})
           ORDER BY id ASC
           LIMIT 600`,
        )
        .bind(...ids)
        .all<EventRow>();
      for (const ev of evRes.results || []) {
        const list = eventsBySession.get(ev.session_id) || [];
        if (list.length < 25) list.push(ev);
        eventsBySession.set(ev.session_id, list);
      }
    }

    const exitMap = new Map<string, { exits: number; avgScroll: number }>();
    for (const ex of exitsRes.results || []) {
      exitMap.set(ex.path, { exits: ex.exits, avgScroll: Math.round(ex.avg_scroll || 0) });
    }

    const pages = (topPagesRes.results || []).map((p) => {
      const ex = exitMap.get(p.path);
      const exits = ex?.exits || 0;
      const exitRate = p.sessions > 0 ? Math.min(100, Math.round((exits / p.sessions) * 100)) : 0;
      return {
        path: p.path,
        views: p.views,
        sessions: p.sessions,
        exits,
        exitRate,
        avgScroll: ex?.avgScroll ?? 0,
      };
    });

    const journeys = sessions.map((s) => ({
      ...s,
      stoppedAt: s.exit_path || s.last_path,
      events: eventsBySession.get(s.session_id) || [],
    }));

    const totalSessions = Number(summaryRes?.sessions || 0);
    const conversions = Number(summaryRes?.conversions || 0);

    return jsonResponse({
      ok: true,
      range,
      summary: {
        sessions: totalSessions,
        uniqueVisitors: Number(summaryRes?.unique_visitors || 0),
        pageviews: Number(summaryRes?.pageviews || 0),
        clicks: Number(summaryRes?.clicks || 0),
        avgScroll: Number(summaryRes?.avg_scroll || 0),
        conversions,
        conversionRate:
          totalSessions > 0 ? Number(((conversions / totalSessions) * 100).toFixed(1)) : 0,
      },
      devices: deviceRes.results || [],
      funnel: [
        { key: 'visitors', label: 'Visited site', count: Number(funnelRes?.total || 0) },
        { key: 'services', label: 'Viewed services / pricing', count: Number(funnelRes?.service_or_price || 0) },
        { key: 'book_page', label: 'Opened booking page', count: Number(funnelRes?.book_page || 0) },
        { key: 'form_start', label: 'Started filling form', count: Number(funnelRes?.form_started || 0) },
        { key: 'booked', label: 'Submitted booking', count: Number(funnelRes?.booked || 0) },
      ],
      topPages: pages,
      topExits: (exitsRes.results || []).map((e) => ({
        path: e.path,
        exits: e.exits,
        avgScroll: Math.round(e.avg_scroll || 0),
      })),
      topClicks: topClicksRes.results || [],
      journeys,
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'admin_analytics_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse({ ok: false, error: 'server_error' }, 500);
  }
};
