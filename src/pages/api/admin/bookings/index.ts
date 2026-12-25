import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { isAdminAuthenticated } from '../../../../lib/admin-auth';
import { calculateBookingQuote } from '../../../../config/pricing';
import {
  jsonResponse,
  nextBookingOrderId,
  normalizeBdPhone,
} from '../../../../lib/security';
import { parseRequestBody } from '../../../../lib/validation';

export const prerender = false;

const bdPhoneRegex = /^01[3-9]\d{8}$/;

const createBookingSchema = z.object({
  lang: z.enum(['en', 'bn']).optional().default('bn'),
  status: z
    .enum(['pending', 'confirmed', 'assigned', 'in_progress', 'on_hold', 'completed', 'cancelled'])
    .optional()
    .default('confirmed'),
  name: z.string().trim().min(2, 'Customer name is required').max(100),
  phone: z
    .string()
    .trim()
    .min(10, 'Valid mobile number required')
    .max(20)
    .refine((val) => bdPhoneRegex.test(normalizeBdPhone(val)), {
      message: 'Please enter a valid Bangladeshi mobile number (01XXXXXXXXX)',
    }),
  service: z.string().trim().min(2).max(80),
  area: z.string().trim().min(2).max(80),
  address: z.string().trim().min(3, 'Address is required').max(300),
  visit_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a valid date'),
  time_slot: z.string().trim().min(1).max(60),
  frequency: z.enum(['once', 'weekly', 'monthly']).optional().default('once'),
  flat_size: z.enum(['', '1', '2', '3', '4', '5']).optional().default(''),
  package_name: z.enum(['', 'essential', 'complete', 'deep']).optional().default(''),
  promo_code: z.string().trim().max(40).optional().default(''),
  estimated_total: z.union([z.number(), z.string(), z.null()]).optional(),
  note: z.string().max(500).optional().default(''),
  admin_note: z.string().max(1000).optional().default(''),
});

function parseOptionalPrice(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0 || num > 10_000_000) return null;
  return Math.round(num);
}

export const POST: APIRoute = async ({ request }) => {
  if (!(await isAdminAuthenticated(request))) {
    return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
  }

  try {
    const raw = await parseRequestBody(request);
    const parsed = createBookingSchema.safeParse(raw);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return jsonResponse(
        {
          ok: false,
          error: 'validation_error',
          message: firstIssue?.message || 'Please check the order details.',
        },
        400,
      );
    }

    const d = parsed.data;
    const phoneNorm = normalizeBdPhone(d.phone);
    const quote = calculateBookingQuote({
      service: d.service,
      size: d.flat_size,
      pkg: d.package_name,
      frequency: d.frequency,
      promo: d.promo_code,
    });

    const manualTotal = parseOptionalPrice(d.estimated_total);
    const finalTotal = manualTotal !== null ? manualTotal : quote.finalAmount;
    const baseAmount = quote.baseAmount ?? finalTotal;
    const discountAmount = manualTotal !== null ? 0 : quote.frequencyDiscount + quote.promoDiscount;
    const promoApplied = quote.promoCode || (d.promo_code.trim().toUpperCase() || null);

    const ref = await nextBookingOrderId(env.DB);
    const res = await env.DB.prepare(
      `INSERT INTO bookings (
        reference_code, status, lang, name, phone, phone_normalized,
        service, area, address, visit_date, time_slot, frequency,
        flat_size, package_name, promo_code, base_amount, discount_amount,
        estimated_total, note, admin_note
      ) VALUES (
        ?1, ?2, ?3, ?4, ?5, ?6,
        ?7, ?8, ?9, ?10, ?11, ?12,
        ?13, ?14, ?15, ?16, ?17,
        ?18, ?19, ?20
      )`,
    )
      .bind(
        ref,
        d.status,
        d.lang,
        d.name,
        d.phone,
        phoneNorm,
        d.service,
        d.area,
        d.address,
        d.visit_date,
        d.time_slot,
        d.frequency,
        d.flat_size || null,
        d.package_name || null,
        promoApplied,
        baseAmount,
        discountAmount,
        finalTotal,
        d.note.trim() || null,
        d.admin_note.trim() || null,
      )
      .run();

    console.log(
      JSON.stringify({
        message: 'admin_booking_created',
        id: res.meta.last_row_id,
        referenceCode: ref,
        status: d.status,
      }),
    );

    return jsonResponse(
      {
        ok: true,
        id: res.meta.last_row_id,
        referenceCode: ref,
        estimatedTotal: finalTotal,
      },
      201,
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'admin_booking_create_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse({ ok: false, error: 'server_error' }, 500);
  }
};
