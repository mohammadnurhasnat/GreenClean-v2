import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { isAdminAuthenticated } from '../../../../lib/admin-auth';
import { jsonResponse, normalizeBdPhone } from '../../../../lib/security';
import { parseRequestBody } from '../../../../lib/validation';

export const prerender = false;

const bdPhoneRegex = /^01[3-9]\d{8}$/;

const updateBookingSchema = z.object({
  status: z
    .enum(['pending', 'confirmed', 'assigned', 'in_progress', 'on_hold', 'completed', 'cancelled'])
    .optional(),
  name: z.string().trim().min(2).max(100).optional(),
  phone: z
    .string()
    .trim()
    .min(10)
    .max(20)
    .refine((val) => bdPhoneRegex.test(normalizeBdPhone(val)), {
      message: 'Please enter a valid Bangladeshi mobile number (01XXXXXXXXX)',
    })
    .optional(),
  service: z.string().trim().min(2).max(80).optional(),
  area: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().min(3).max(300).optional(),
  visit_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a valid date')
    .optional(),
  time_slot: z.string().trim().min(1).max(60).optional(),
  frequency: z.enum(['once', 'weekly', 'monthly']).optional(),
  flat_size: z.union([z.enum(['', '1', '2', '3', '4', '5']), z.null()]).optional(),
  package_name: z.union([z.enum(['', 'essential', 'complete', 'deep']), z.null()]).optional(),
  promo_code: z.union([z.string().trim().max(40), z.null()]).optional(),
  estimated_total: z.union([z.number(), z.string(), z.null()]).optional(),
  note: z.union([z.string().max(500), z.null()]).optional(),
  admin_note: z.union([z.string().max(1000), z.null()]).optional(),
  lang: z.enum(['en', 'bn']).optional(),
});

export const PATCH: APIRoute = async ({ params, request }) => {
  if (!(await isAdminAuthenticated(request))) {
    return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
  }
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ ok: false, error: 'invalid_id' }, 400);
  }

  try {
    const raw = await parseRequestBody(request);
    const parsed = updateBookingSchema.safeParse(raw);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return jsonResponse(
        {
          ok: false,
          error: 'validation_error',
          message: firstIssue?.message || 'Invalid update fields.',
        },
        400,
      );
    }

    const d = parsed.data;
    const sets: string[] = ["updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')"];
    const binds: Array<string | number | null> = [];

    const addField = (col: string, val: string | number | null) => {
      binds.push(val);
      sets.push(`${col} = ?${binds.length}`);
    };

    if (d.status !== undefined) addField('status', d.status);
    if (d.name !== undefined) addField('name', d.name);
    if (d.phone !== undefined) {
      addField('phone', d.phone);
      addField('phone_normalized', normalizeBdPhone(d.phone));
    }
    if (d.service !== undefined) addField('service', d.service);
    if (d.area !== undefined) addField('area', d.area);
    if (d.address !== undefined) addField('address', d.address);
    if (d.visit_date !== undefined) addField('visit_date', d.visit_date);
    if (d.time_slot !== undefined) addField('time_slot', d.time_slot);
    if (d.frequency !== undefined) addField('frequency', d.frequency);
    if (d.flat_size !== undefined) addField('flat_size', d.flat_size || null);
    if (d.package_name !== undefined) addField('package_name', d.package_name || null);
    if (d.promo_code !== undefined) addField('promo_code', d.promo_code?.trim().toUpperCase() || null);
    if (d.estimated_total !== undefined) {
      if (d.estimated_total === null || d.estimated_total === '') {
        addField('estimated_total', null);
      } else {
        const num = Number(d.estimated_total);
        if (!Number.isFinite(num) || num < 0 || num > 10_000_000) {
          return jsonResponse({ ok: false, error: 'invalid_price' }, 400);
        }
        addField('estimated_total', Math.round(num));
      }
    }
    if (d.note !== undefined) addField('note', d.note?.trim() || null);
    if (d.admin_note !== undefined) addField('admin_note', d.admin_note?.trim() || null);
    if (d.lang !== undefined) addField('lang', d.lang);

    if (binds.length === 0) {
      return jsonResponse({ ok: false, error: 'nothing_to_update' }, 400);
    }

    binds.push(id);
    const res = await env.DB.prepare(
      `UPDATE bookings SET ${sets.join(', ')} WHERE id = ?${binds.length}`,
    )
      .bind(...binds)
      .run();

    if (!res.meta.changes) {
      return jsonResponse({ ok: false, error: 'not_found' }, 404);
    }
    console.log(JSON.stringify({ message: 'admin_booking_updated', id, status: d.status }));
    return jsonResponse({ ok: true });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'admin_booking_update_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse({ ok: false, error: 'server_error' }, 500);
  }
};

export const DELETE: APIRoute = async ({ params, request }) => {
  if (!(await isAdminAuthenticated(request))) {
    return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
  }
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ ok: false, error: 'invalid_id' }, 400);
  }
  try {
    const res = await env.DB.prepare('DELETE FROM bookings WHERE id = ?1').bind(id).run();
    if (!res.meta.changes) {
      return jsonResponse({ ok: false, error: 'not_found' }, 404);
    }
    console.log(JSON.stringify({ message: 'admin_booking_deleted', id }));
    return jsonResponse({ ok: true });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'admin_booking_delete_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse({ ok: false, error: 'server_error' }, 500);
  }
};
