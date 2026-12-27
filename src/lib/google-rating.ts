export const DEFAULT_GOOGLE_PROFILE_URL = 'https://share.google/quXsPQF2Cj1FjbaNI';
export const DEFAULT_GOOGLE_REVIEW_URL = 'https://g.page/r/CbAFab508NpnEBM/review';

export interface ManualGoogleRating {
  rating: number | null;
  count: number | null;
}

/** Read admin-saved Google Rating & Review Count from D1 `site_settings`. */
export async function readManualGoogleRating(db: D1Database | undefined): Promise<ManualGoogleRating> {
  if (!db) return { rating: null, count: null };
  try {
    const res = await db
      .prepare(`SELECT key, value FROM site_settings WHERE key IN ('google_rating', 'google_review_count')`)
      .all<{ key: string; value: string }>();
    const map = new Map((res.results || []).map((r) => [r.key, r.value]));
    const ratingStr = map.get('google_rating');
    const countStr = map.get('google_review_count');
    const ratingNum = ratingStr !== undefined ? Number(ratingStr) : NaN;
    if (!Number.isFinite(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return { rating: null, count: null };
    }
    const countNum =
      countStr !== undefined && countStr !== '' && Number.isFinite(Number(countStr))
        ? Math.max(0, Math.round(Number(countStr)))
        : null;
    return {
      rating: Math.round(ratingNum * 10) / 10,
      count: countNum,
    };
  } catch {
    return { rating: null, count: null };
  }
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
function toBnDigits(s: string): string {
  return s.replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

function escapeAttr(v: string): string {
  return v.replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[c] || c;
  });
}

/** Build the hero Google Rating badge HTML with live SSR state so there is zero flash on reload. */
export function renderHeroBadgeHtml(
  lang: 'en' | 'bn',
  profileUrl: string,
  rating: number | null,
  count: number | null,
): string {
  const safeHref = escapeAttr(profileUrl || DEFAULT_GOOGLE_PROFILE_URL);
  const hasRating = typeof rating === 'number' && Number.isFinite(rating) && rating >= 1 && rating <= 5;

  let scoreText = 'Google';
  let starsHtml = `<span class="gbp-stars" data-gbp-stars aria-hidden="true" hidden>★★★★★</span>`;
  let subText = lang === 'bn' ? 'আমাদের গুগল রিভিউ দেখুন →' : 'See our Google Reviews →';

  if (hasRating) {
    const formatted = rating.toFixed(1);
    scoreText = lang === 'bn' ? toBnDigits(formatted) : formatted;
    const pct = Math.max(0, Math.min(100, (rating / 5) * 100));
    starsHtml = `<span class="gbp-stars" data-gbp-stars aria-hidden="true" style="--gbp-fill:${pct}%">★★★★★</span>`;
    if (count !== null) {
      subText =
        lang === 'bn'
          ? `গুগল রেটিং · ${toBnDigits(String(count))}+ রিভিউ`
          : `Google Rating · ${count} reviews`;
    } else {
      subText = lang === 'bn' ? 'গুগল রেটিং' : 'Google Rating';
    }
  }

  return `<a class="gbp-badge" data-gbp-badge data-lang="${lang}" href="${safeHref}" target="_blank" rel="noopener noreferrer"><svg class="gbp-g" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.45a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.27-2.09 3.57-5.17 3.57-8.84Z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3.01c-1.08.72-2.45 1.15-4.05 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4.01-3.1Z"/><path fill="#EA4335" d="M12 4.76c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"/></svg><span class="gbp-meta"><span class="gbp-top"><strong class="gbp-score" data-gbp-score>${scoreText}</strong>${starsHtml}</span><span class="gbp-sub" data-gbp-sub>${subText}</span></span></a>`;
}
