import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { isAdminAuthenticated, isAdminConfigured } from '../../../lib/admin-auth';
import { jsonResponse } from '../../../lib/security';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  try {
    if (!isAdminConfigured()) {
      return jsonResponse({ ok: false, error: 'not_configured' }, 503);
    }
    const authed = await isAdminAuthenticated(request);
    if (!authed) {
      return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
    }

    const db = env.DB;
    const [bookingsRes, inquiriesRes] = await Promise.all([
      db
        .prepare(
          `SELECT id, reference_code, status, lang, name, phone, service, area, address,
                  visit_date, time_slot, frequency, flat_size, package_name, promo_code,
                  base_amount, discount_amount, estimated_total, note, admin_note,
                  created_at, updated_at
           FROM bookings
           ORDER BY created_at DESC
           LIMIT 250`,
        )
        .all(),
      db
        .prepare(
          `SELECT id, reference_code, kind, status, lang, name, phone, detail, message,
                  source_path, admin_note, created_at
           FROM inquiries
           ORDER BY created_at DESC
           LIMIT 250`,
        )
        .all(),
    ]);

    const bookings = (bookingsRes.results || []) as Array<Record<string, unknown>>;
    const inquiries = (inquiriesRes.results || []) as Array<Record<string, unknown>>;

    let pendingCount = 0;
    let activeCount = 0;
    let completedCount = 0;
    let estimatedRevenue = 0;

    for (const b of bookings) {
      const st = String(b.status || '');
      if (st === 'pending') pendingCount++;
      if (st === 'confirmed' || st === 'assigned' || st === 'in_progress') activeCount++;
      if (st === 'completed') completedCount++;
      if (st !== 'cancelled' && typeof b.estimated_total === 'number') {
        estimatedRevenue += b.estimated_total;
      }
    }

    const newInquiries = inquiries.filter((i) => i.status === 'new').length;

    return jsonResponse({
      ok: true,
      stats: {
        totalBookings: bookings.length,
        pendingBookings: pendingCount,
        activeBookings: activeCount,
        completedBookings: completedCount,
        estimatedRevenue,
        totalInquiries: inquiries.length,
        newInquiries,
      },
      bookings,
      inquiries,
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'admin_overview_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse({ ok: false, error: 'server_error' }, 500);
  }
};
