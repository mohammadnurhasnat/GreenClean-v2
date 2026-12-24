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

interface BookingRow {
  reference_code: string;
  status: string;
  name: string;
  service: string;
  area: string;
  visit_date: string;
  time_slot: string;
  frequency: string;
  package_name: string | null;
  promo_code: string | null;
  estimated_total: number | null;
  created_at: string;
}

export const GET: APIRoute = async ({ request, url }) => {
  const clientIp = getClientIp(request);
  try {
    const db = env.DB;

    const rl = await checkRateLimit(db, `status:${clientIp}`, 30, 300);
    if (!rl.allowed) {
      return jsonResponse(
        { ok: false, error: 'rate_limited', message: 'Too many lookups. Please wait a moment.' },
        429,
      );
    }

    const ref = (url.searchParams.get('ref') || '').trim().toUpperCase();
    const rawPhone = (url.searchParams.get('phone') || '').trim();
    const phone = normalizeBdPhone(rawPhone);

    if (!ref && phone.length < 10) {
      return jsonResponse(
        {
          ok: false,
          error: 'missing_query',
          message: 'Provide a booking reference (e.g. GC-XXXXXX) or mobile number.',
        },
        400,
      );
    }

    let rows: BookingRow[] = [];

    if (ref && phone.length >= 10) {
      const res = await db
        .prepare(
          `SELECT reference_code, status, name, service, area, visit_date, time_slot,
                  frequency, package_name, promo_code, estimated_total, created_at
           FROM bookings
           WHERE reference_code = ?1 AND phone_normalized = ?2
           ORDER BY created_at DESC LIMIT 5`,
        )
        .bind(ref, phone)
        .all<BookingRow>();
      rows = res.results ?? [];
    } else if (ref) {
      const res = await db
        .prepare(
          `SELECT reference_code, status, name, service, area, visit_date, time_slot,
                  frequency, package_name, promo_code, estimated_total, created_at
           FROM bookings
           WHERE reference_code = ?1
           LIMIT 1`,
        )
        .bind(ref)
        .all<BookingRow>();
      rows = res.results ?? [];
    } else {
      const res = await db
        .prepare(
          `SELECT reference_code, status, name, service, area, visit_date, time_slot,
                  frequency, package_name, promo_code, estimated_total, created_at
           FROM bookings
           WHERE phone_normalized = ?1
           ORDER BY created_at DESC LIMIT 5`,
        )
        .bind(phone)
        .all<BookingRow>();
      rows = res.results ?? [];
    }

    const bookings = rows.map((r) => ({
      referenceCode: r.reference_code,
      status: r.status,
      customer: maskName(r.name),
      service: r.service,
      area: r.area,
      visitDate: r.visit_date,
      timeSlot: r.time_slot,
      frequency: r.frequency,
      packageName: r.package_name,
      promoCode: r.promo_code,
      estimatedTotal: r.estimated_total,
      createdAt: r.created_at,
    }));

    return jsonResponse({ ok: true, bookings }, 200);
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
