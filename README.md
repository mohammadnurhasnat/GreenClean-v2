# Green Clean Service (Astro + Cloudflare Workers)

Bilingual (English & Bangla) production website and booking backend for **Green Clean Service** (Dhaka, Bangladesh), built on **Astro** + **Cloudflare Workers** + **D1 Database** + **Turnstile**.

## What’s Included
- **182 static prerendered pages** (full EN/BN parity including all 11 newly translated Bangla routes + `/booking-status` & `/bn/booking-status`)
- **Zero bloated inline SVGs**: text `GreenClean` wordmark, deduplicated local WOFF2 fonts (`Figtree Variable`, `Hind Siliguri`), and extracted WebP hero image
- **Cloudflare Workers API & D1** (`migrations/0001_init.sql`):
  - `POST /api/bookings` — Zod validation, honeypot, D1 rate limit, Turnstile verification, server-side flat package + `GC10` promo discount calculation, crypto reference code (`GC-XXXXXX`), and pre-filled WhatsApp confirmation URL
  - `POST /api/inquiries` — handles `contact`, `office`, `career`, and `sector` forms with D1 persistence + WhatsApp URL
  - `GET /api/booking-status` — masked PII booking lookup by reference code and/or mobile number
- **Configurable pricing & estimator**: edit `src/config/pricing.ts` for flat package rates, `GC10` promo rules, and the `/business` monthly office cleaning calculator
- **SEO**: canonical URLs, `hreflang` (`en-BD`, `bn-BD`, `x-default`), Open Graph tags, `sitemap-index.xml`, `robots.txt`, and Schema.org JSON-LD (`LocalBusiness`, `Service`, `FAQPage`)

## Local Development

1. Copy `.dev.vars.example` to `.dev.vars` (and optionally `.env.example` to `.env`):
   ```bash
   cp .dev.vars.example .dev.vars
   ```
2. Apply the D1 schema locally:
   ```bash
   npm run db:migrate:local
   ```
3. Run checks, build, and preview in Cloudflare's `workerd` runtime:
   ```bash
   npm run check
   npm run build
   npm run preview
   ```

## Launch Checklist (Before Deploying to Production)

1. **Create D1 database** and paste its `database_id` into `wrangler.jsonc`:
   ```bash
   npx wrangler d1 create green-clean-db
   npm run db:migrate:remote
   ```
2. **Replace placeholders** in `wrangler.jsonc` / `.env` / `public/robots.txt`:
   - `PUBLIC_SITE_URL` (your real domain, e.g. `https://greencleanbd.com`)
   - `PUBLIC_FACEBOOK_URL` and `PUBLIC_CONTACT_EMAIL`
3. **Configure Cloudflare Turnstile**:
   - Create a Turnstile widget for your production domain
   - Set `TURNSTILE_SITEKEY` and `PUBLIC_TURNSTILE_SITEKEY` to your real sitekey
   - Set `TURNSTILE_HOSTNAMES` to your real domain (never include `localhost` in production)
   - Set `TURNSTILE_MODE` to `"enforce"`
   - Store the secret safely: `npx wrangler secret put TURNSTILE_SECRET`
4. **Deploy**:
   ```bash
   npm run deploy
   ```

> **Note:** After changing any bindings in `wrangler.jsonc`, run `npm run types` to regenerate `worker-configuration.d.ts`.
