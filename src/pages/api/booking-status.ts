import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import {
  checkRateLimit,
  getClientIp,
  jsonResponse,
  maskName,
  normalizeBdPhone,
} from '../../lib/security';

export const prerender = false;

const ACTIVE_STATUSES = new Set(['pending', 'confirmed', 'assigned', 'in_progress', 'on_hold']);

interface BookingRow {
  reference_code: string;
  status: string;
  name: string;
  service: string;
  area: string;
  visit_date: string;
  time_slot: string;
  frequency: string;
  flat_size: string | null;
  package_name: string | null;
  promo_code: string | null;
  estimated_total: number | null;
  created_at: string;
}

export const GET: APIRoute = async ({ request, url }) => {
  const clientIp = getClientIp(request);
  try {
    const db = env.DB;

    const rl = await checkRateLimit(db, `status:${clientIp}`, 60, 300);
    if (!rl.allowed) {
      return jsonResponse(
        { ok: false, error: 'rate_limited', message: 'Too many lookups. Please wait a moment.' },
        429,
      );
    }

    const ref = (url.searchParams.get('ref') || '').replace(/^#/, '').trim().toUpperCase();
    const rawPhone = (url.searchParams.get('phone') || '').trim();
    const phone = normalizeBdPhone(rawPhone);
    const last4 = (url.searchParams.get('last4') || '').replace(/\D+/g, '').slice(-4);

    if (!ref && phone.length < 10) {
      return jsonResponse(
        {
          ok: false,
          error: 'missing_query',
          message: 'Please enter your mobile number (e.g. 017XXXXXXXX) or Order ID with last 4 digits (e.g. 1000-4706).',
        },
        400,
      );
    }

    if (ref && phone.length < 10 && last4.length !== 4) {
      return jsonResponse(
        {
          ok: false,
          error: 'phone_required',
          message: 'For privacy, please enter your mobile number (017XXXXXXXX) or Order ID + last 4 digits of your phone (e.g. 1000-4706).',
        },
        400,
      );
    }

    let rows: BookingRow[] = [];

    // Order running/active bookings first, then completed/cancelled, newest first within each group.
    const orderSql = `
      ORDER BY
        CASE WHEN status IN ('pending', 'confirmed', 'assigned', 'in_progress', 'on_hold') THEN 0 ELSE 1 END ASC,
        created_at DESC
    `;

    if (ref && phone.length >= 10) {
      const res = await db
        .prepare(
          `SELECT reference_code, status, name, service, area, visit_date, time_slot,
                  frequency, flat_size, package_name, promo_code, estimated_total, created_at
           FROM bookings
           WHERE reference_code = ?1 AND phone_normalized = ?2
           ${orderSql}
           LIMIT 50`,
        )
        .bind(ref, phone)
        .all<BookingRow>();
      rows = res.results ?? [];
    } else if (ref && last4.length === 4) {
      const res = await db
        .prepare(
          `SELECT reference_code, status, name, service, area, visit_date, time_slot,
                  frequency, flat_size, package_name, promo_code, estimated_total, created_at
           FROM bookings
           WHERE reference_code = ?1 AND phone_normalized LIKE ?2
           ${orderSql}
           LIMIT 5`,
        )
        .bind(ref, `%${last4}`)
        .all<BookingRow>();
      rows = res.results ?? [];
    } else {
      const res = await db
        .prepare(
          `SELECT reference_code, status, name, service, area, visit_date, time_slot,
                  frequency, flat_size, package_name, promo_code, estimated_total, created_at
           FROM bookings
           WHERE phone_normalized = ?1
           ${orderSql}
           LIMIT 50`,
        )
        .bind(phone)
        .all<BookingRow>();
      rows = res.results ?? [];
    }

    const bookings = rows.map((r) => ({
      referenceCode: r.reference_code,
      status: r.status,
      isActive: ACTIVE_STATUSES.has(r.status),
      customer: maskName(r.name),
      service: r.service,
      area: r.area,
      visitDate: r.visit_date,
      timeSlot: r.time_slot,
      frequency: r.frequency,
      flatSize: r.flat_size,
      packageName: r.package_name,
      promoCode: r.promo_code,
      estimatedTotal: r.estimated_total,
      createdAt: r.created_at,
    }));

    const activeCount = bookings.filter((b) => b.isActive).length;
    const pastCount = bookings.length - activeCount;

    return jsonResponse({ ok: true, activeCount, pastCount, bookings }, 200);
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'booking_status_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse(
      { ok: false, error: 'server_error', message: 'Unable to check status right now.' },
      500,
    );
  }
};
