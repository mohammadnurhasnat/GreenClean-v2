import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { SITE } from '../../config/site';
import {
  checkRateLimit,
  generateReferenceCode,
  getClientIp,
  jsonResponse,
  normalizeBdPhone,
  verifyTurnstile,
} from '../../lib/security';
import {
  buildInquiryWhatsappUrl,
  inquirySchema,
  parseRequestBody,
} from '../../lib/validation';
import { formatInquiryTelegramMessage, sendTelegramAlert } from '../../lib/telegram';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const clientIp = getClientIp(request);
  try {
    const db = env.DB;
    const raw = await parseRequestBody(request);
    const parsed = inquirySchema.safeParse(raw);

    if (!parsed.success) {
      return jsonResponse(
        {
          ok: false,
          error: 'validation_error',
          message: parsed.error.issues[0]?.message || 'Please check your form details.',
          issues: parsed.error.flatten().fieldErrors,
        },
        400,
      );
    }

    const data = parsed.data;

    // Silent honeypot success for bots
    if (data.website && data.website.trim().length > 0) {
      console.log(JSON.stringify({ message: 'honeypot_triggered', route: '/api/inquiries', clientIp }));
      return jsonResponse({ ok: true, referenceCode: 'INQ-RECEIVED' }, 200);
    }

    // D1 rate limit: max 12 inquiries per IP per 10 minutes
    const rl = await checkRateLimit(db, `inquiries:${clientIp}`, 12, 600);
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

    const action = `inquiry_${data.kind}`;
    const turnstile = await verifyTurnstile({
      token: data['cf-turnstile-response'],
      expectedAction: action,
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

    const referenceCode = generateReferenceCode('INQ');
    const phoneNormalized = normalizeBdPhone(data.phone);

    await db
      .prepare(
        `INSERT INTO inquiries (
          reference_code, kind, status, lang, name, phone, phone_normalized,
          detail, message, source_path, client_ip
        ) VALUES (?1, ?2, 'new', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
      )
      .bind(
        referenceCode,
        data.kind,
        data.lang,
        data.name,
        data.phone,
        phoneNormalized,
        data.detail || null,
        data.message || null,
        data.source_path || null,
        clientIp,
      )
      .run();

    const whatsappUrl = buildInquiryWhatsappUrl(SITE.phoneDigits, {
      ref: referenceCode,
      kind: data.kind,
      name: data.name,
      phone: data.phone,
      detail: data.detail || undefined,
      message: data.message || undefined,
      lang: data.lang,
    });

    await sendTelegramAlert(
      formatInquiryTelegramMessage({
        referenceCode,
        kind: data.kind,
        name: data.name,
        phone: data.phone,
        detail: data.detail || null,
        message: data.message || null,
      }),
    );

    console.log(
      JSON.stringify({
        message: 'inquiry_created',
        referenceCode,
        kind: data.kind,
      }),
    );

    return jsonResponse(
      {
        ok: true,
        referenceCode,
        status: 'new',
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
        message: 'inquiry_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse(
      {
        ok: false,
        error: 'server_error',
        message: 'Could not send request right now. Please call or WhatsApp +8801577464706.',
      },
      500,
    );
  }
};
