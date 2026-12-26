import { z } from 'zod';
import { normalizeBdPhone } from './security';

const bdPhoneRegex = /^01[3-9]\d{8}$/;

export const bookingSchema = z.object({
  lang: z.enum(['en', 'bn']).default('en'),
  website: z.string().max(200).optional().default(''),
  name: z.string().trim().min(2, 'Please enter your name').max(100),
  phone: z
    .string()
    .trim()
    .min(10, 'Please enter a valid mobile number')
    .max(20)
    .refine((val) => bdPhoneRegex.test(normalizeBdPhone(val)), {
      message: 'Please enter a valid Bangladeshi mobile number (01XXXXXXXXX)',
    }),
  service: z.string().trim().min(2).max(400),
  extraServices: z.array(z.string().trim().min(1).max(80)).max(20).optional().default([]),
  area: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5, 'Please enter your full address').max(300),
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a valid date'),
  slot: z.string().trim().min(1).max(60),
  frequency: z.enum(['once', 'weekly', 'monthly']).default('once'),
  size: z.enum(['', '1', '2', '3', '4', '5']).optional().default(''),
  package: z.enum(['', 'essential', 'complete', 'deep']).optional().default(''),
  promo: z.string().trim().max(40).optional().default(''),
  note: z.string().trim().max(500).optional().default(''),
  'cf-turnstile-response': z.string().optional().default(''),
});

export const inquirySchema = z.object({
  lang: z.enum(['en', 'bn']).default('en'),
  kind: z.enum(['contact', 'office', 'career', 'sector']).default('contact'),
  website: z.string().max(200).optional().default(''),
  name: z.string().trim().min(2, 'Please enter your name').max(100),
  phone: z
    .string()
    .trim()
    .min(10, 'Please enter a valid mobile number')
    .max(20)
    .refine((val) => bdPhoneRegex.test(normalizeBdPhone(val)), {
      message: 'Please enter a valid Bangladeshi mobile number (01XXXXXXXXX)',
    }),
  detail: z.string().trim().max(200).optional().default(''),
  message: z.string().trim().max(1000).optional().default(''),
  source_path: z.string().trim().max(200).optional().default(''),
  'cf-turnstile-response': z.string().optional().default(''),
});

export function buildBookingWhatsappUrl(
  phoneDigits: string,
  payload: {
    ref: string;
    name: string;
    phone: string;
    service: string;
    area: string;
    address: string;
    date: string;
    slot: string;
    frequency: string;
    flatSize?: string;
    packageName?: string;
    promoCode?: string | null;
    estimatedTotal?: number | null;
    note?: string;
    lang: 'en' | 'bn';
  },
): string {
  const lines =
    payload.lang === 'bn'
      ? [
          `আসসালামু আলাইকুম, আমি Green Clean Service-এ বুকিং করেছি।`,
          `অর্ডার আইডি: #${payload.ref}`,
          `নাম: ${payload.name}`,
          `মোবাইল: ${payload.phone}`,
          `সার্ভিস: ${payload.service}`,
          payload.packageName ? `প্যাকেজ: ${payload.packageName} (সাইজ: ${payload.flatSize || '-'})` : '',
          `এলাকা: ${payload.area}`,
          `ঠিকানা: ${payload.address}`,
          `তারিখ ও সময়: ${payload.date} (${payload.slot})`,
          payload.frequency !== 'once' ? `প্ল্যান: ${payload.frequency}` : '',
          payload.promoCode ? `প্রোমো কোড: ${payload.promoCode}` : '',
          payload.estimatedTotal ? `আনুমানিক মূল্য: ৳${payload.estimatedTotal}` : '',
          payload.note ? `নোট: ${payload.note}` : '',
        ]
      : [
          `Hello Green Clean Service, I just submitted a booking.`,
          `Order ID: #${payload.ref}`,
          `Name: ${payload.name}`,
          `Phone: ${payload.phone}`,
          `Service: ${payload.service}`,
          payload.packageName ? `Package: ${payload.packageName} (Size: ${payload.flatSize || '-'})` : '',
          `Area: ${payload.area}`,
          `Address: ${payload.address}`,
          `Date & Time: ${payload.date} (${payload.slot})`,
          payload.frequency !== 'once' ? `Frequency: ${payload.frequency}` : '',
          payload.promoCode ? `Promo: ${payload.promoCode}` : '',
          payload.estimatedTotal ? `Estimated Total: ৳${payload.estimatedTotal}` : '',
          payload.note ? `Note: ${payload.note}` : '',
        ];
  const text = lines.filter(Boolean).join('\n');
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(text)}`;
}

export function buildInquiryWhatsappUrl(
  phoneDigits: string,
  payload: {
    ref: string;
    kind: string;
    name: string;
    phone: string;
    detail?: string;
    message?: string;
    lang: 'en' | 'bn';
  },
): string {
  const lines =
    payload.lang === 'bn'
      ? [
          `আসসালামু আলাইকুম, আমি ওয়েবসাইট থেকে একটি বার্তা পাঠিয়েছি (${payload.kind})।`,
          `রেফারেন্স: ${payload.ref}`,
          `নাম: ${payload.name}`,
          `মোবাইল: ${payload.phone}`,
          payload.detail ? `তথ্য: ${payload.detail}` : '',
          payload.message ? `বার্তা: ${payload.message}` : '',
        ]
      : [
          `Hello Green Clean Service, I sent an inquiry (${payload.kind}).`,
          `Reference: ${payload.ref}`,
          `Name: ${payload.name}`,
          `Phone: ${payload.phone}`,
          payload.detail ? `Details: ${payload.detail}` : '',
          payload.message ? `Message: ${payload.message}` : '',
        ];
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(lines.filter(Boolean).join('\n'))}`;
}

export async function parseRequestBody(request: Request): Promise<Record<string, unknown>> {
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const raw = await request.text();
    if (raw.length > 16_384) throw new Error('PAYLOAD_TOO_LARGE');
    return JSON.parse(raw) as Record<string, unknown>;
  }
  const form = await request.formData();
  const obj: Record<string, unknown> = {};
  for (const [k, v] of form.entries()) {
    obj[k] = typeof v === 'string' ? v : '';
  }
  return obj;
}
