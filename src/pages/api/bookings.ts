import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { calculateBookingQuote } from '../../config/pricing';
import { SITE } from '../../config/site';
import {
  checkRateLimit,
  getClientIp,
  jsonResponse,
  nextBookingOrderId,
  normalizeBdPhone,
  verifyTurnstile,
} from '../../lib/security';
import {
  bookingSchema,
  buildBookingWhatsappUrl,
  parseRequestBody,
} from '../../lib/validation';
import { formatBookingTelegramMessage, sendTelegramAlert } from '../../lib/telegram';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const clientIp = getClientIp(request);
  try {
    const db = env.DB;
    const raw = await parseRequestBody(request);
    const parsed = bookingSchema.safeParse(raw);

    if (!parsed.success) {
      return jsonResponse(
        {
          ok: false,
          error: 'validation_error',
          message: parsed.error.issues[0]?.message || 'Please check your booking details.',
          issues: parsed.error.flatten().fieldErrors,
        },
        400,
      );
    }

    const data = parsed.data;

    // Silent honeypot success for bots
    if (data.website && data.website.trim().length > 0) {
      console.log(JSON.stringify({ message: 'honeypot_triggered', route: '/api/bookings', clientIp }));
      return jsonResponse({ ok: true, referenceCode: '1000' }, 200);
    }

    // D1 rate limit: max 10 bookings per IP per 10 minutes
    const rl = await checkRateLimit(db, `bookings:${clientIp}`, 10, 600);
    if (!rl.allowed) {
      return jsonResponse(
        {
          ok: false,
          error: 'rate_limited',
          message:
            data.lang === 'bn'
              ? 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন অথবা কল করুন।'
              : 'Too many requests. Please wait a few minutes or call us directly.',
        },
        429,
      );
    }

    // Validate visit date is between today (Dhaka time UTC+6) and +60 days
    const nowDhaka = new Date(Date.now() + 6 * 3600 * 1000);
    const minDate = nowDhaka.toISOString().slice(0, 10);
    const maxDateObj = new Date(nowDhaka.getTime() + 60 * 86400 * 1000);
    const maxDate = maxDateObj.toISOString().slice(0, 10);
    if (data.date < minDate || data.date > maxDate) {
      return jsonResponse(
        {
          ok: false,
          error: 'invalid_date',
          message:
            data.lang === 'bn'
              ? `অনুগ্রহ করে ${minDate} থেকে ${maxDate}-এর মধ্যে একটি তারিখ বেছে নিন।`
              : `Please choose a date between ${minDate} and ${maxDate}.`,
        },
        400,
      );
    }

    // Cloudflare Turnstile verification
    const turnstile = await verifyTurnstile({
      token: data['cf-turnstile-response'],
      expectedAction: 'booking',
      remoteIp: clientIp,
    });
    if (!turnstile.ok) {
      return jsonResponse(
        {
          ok: false,
          error: 'turnstile_failed',
          message:
            data.lang === 'bn'
              ? 'বট যাচাইকরণ ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Verification failed. Please complete the check and try again.',
        },
        403,
      );
    }

    // Recompute price server-side
    const quote = calculateBookingQuote({
      service: data.service,
      size: data.size,
      pkg: data.package,
      frequency: data.frequency,
    });

    const extraList = Array.from(
      new Set((data.extraServices || []).filter((s) => s && s !== data.service)),
    );
    const combinedService = [data.service, ...extraList].join(' + ').slice(0, 400);

    const referenceCode = await nextBookingOrderId(db);
    const phoneNormalized = normalizeBdPhone(data.phone);
    const discountAmount = quote.frequencyDiscount;

    await db
      .prepare(
        `INSERT INTO bookings (
          reference_code, status, lang, name, phone, phone_normalized,
          service, area, address, visit_date, time_slot, frequency,
          flat_size, package_name, promo_code, base_amount, discount_amount,
          estimated_total, note, client_ip
        ) VALUES (?1, 'pending', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)`,
      )
      .bind(
        referenceCode,
        data.lang,
        data.name,
        data.phone,
        phoneNormalized,
        combinedService,
        data.area,
        data.address,
        data.date,
        data.slot,
        data.frequency,
        data.size || null,
        data.package || null,
        null,
        quote.baseAmount,
        discountAmount,
        quote.finalAmount,
        data.note || null,
        clientIp,
      )
      .run();

    const whatsappUrl = buildBookingWhatsappUrl(SITE.phoneDigits, {
      ref: referenceCode,
      name: data.name,
      phone: data.phone,
      service: combinedService,
      area: data.area,
      address: data.address,
      date: data.date,
      slot: data.slot,
      frequency: data.frequency,
      flatSize: data.size || undefined,
      packageName: data.package || undefined,
      estimatedTotal: quote.finalAmount,
      note: data.note || undefined,
      lang: data.lang,
    });

    await sendTelegramAlert(
      formatBookingTelegramMessage({
        referenceCode,
        name: data.name,
        phone: data.phone,
        service: combinedService,
        area: data.area,
        address: data.address,
        date: data.date,
        slot: data.slot,
        frequency: data.frequency,
        flatSize: data.size || null,
        packageName: data.package || null,
        estimatedTotal: quote.finalAmount,
        note: data.note || null,
        lang: data.lang,
      }),
    );

    console.log(
      JSON.stringify({
        message: 'booking_created',
        referenceCode,
        service: combinedService,
        area: data.area,
        estimatedTotal: quote.finalAmount,
      }),
    );

    return jsonResponse(
      {
        ok: true,
        referenceCode,
        status: 'pending',
        quote: {
          baseAmount: quote.baseAmount,
          frequencyDiscount: quote.frequencyDiscount,
          estimatedTotal: quote.finalAmount,
        },
        whatsappUrl,
      },
      201,
    );
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      return jsonResponse({ ok: false, error: 'payload_too_large' }, 413);
    }
    if (err instanceof SyntaxError) {
      return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
    }
    console.error(
      JSON.stringify({
        message: 'booking_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse(
      {
        ok: false,
        error: 'server_error',
        message: 'Could not save booking right now. Please call or WhatsApp +8801577464706.',
      },
      500,
    );
  }
};
