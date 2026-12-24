import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { isAdminAuthenticated } from '../../../../lib/admin-auth';
import { jsonResponse } from '../../../../lib/security';
import { parseRequestBody } from '../../../../lib/validation';

export const prerender = false;

const updateBookingSchema = z.object({
  status: z
    .enum(['pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled'])
    .optional(),
  admin_note: z.string().max(1000).optional(),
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
      return jsonResponse({ ok: false, error: 'validation_error' }, 400);
    }

    const sets: string[] = ["updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')"];
    const binds: Array<string | number | null> = [];
    if (parsed.data.status !== undefined) {
      binds.push(parsed.data.status);
      sets.push(`status = ?${binds.length}`);
    }
    if (parsed.data.admin_note !== undefined) {
      binds.push(parsed.data.admin_note.trim() || null);
      sets.push(`admin_note = ?${binds.length}`);
    }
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
    console.log(JSON.stringify({ message: 'admin_booking_updated', id, status: parsed.data.status }));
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
