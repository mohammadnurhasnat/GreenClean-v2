import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { jsonResponse } from '../../lib/security';

export const prerender = false;

interface PlaceApiResponse {
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
}

const DEFAULT_PROFILE_URL = 'https://share.google/quXsPQF2Cj1FjbaNI';
const DEFAULT_REVIEW_URL = 'https://g.page/r/CbAFab508NpnEBM/review';

export const GET: APIRoute = async () => {
  const cfEnv = env as unknown as Record<string, string | undefined>;
  const apiKey = (cfEnv.GOOGLE_PLACES_API_KEY || '').trim();
  const placeId = (cfEnv.GOOGLE_PLACE_ID || '').trim();
  const profileUrl = (cfEnv.GOOGLE_PROFILE_URL || DEFAULT_PROFILE_URL).trim();
  const reviewUrl = (cfEnv.GOOGLE_REVIEW_URL || DEFAULT_REVIEW_URL).trim();

  if (!apiKey || !placeId) {
    return new Response(
      JSON.stringify({
        ok: true,
        configured: false,
        rating: null,
        count: null,
        profileUrl,
        reviewUrl,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300, s-maxage=300',
        },
      },
    );
  }

  try {
    const apiUrl = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?fields=rating,userRatingCount,googleMapsUri`;
    const res = await fetch(apiUrl, {
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'rating,userRatingCount,googleMapsUri',
      },
    });

    if (!res.ok) {
      return jsonResponse(
        {
          ok: true,
          configured: false,
          rating: null,
          count: null,
          profileUrl,
          reviewUrl,
        },
        200,
      );
    }

    const data = (await res.json()) as PlaceApiResponse;
    const rating = typeof data.rating === 'number' ? data.rating : null;
    const count = typeof data.userRatingCount === 'number' ? data.userRatingCount : null;

    return new Response(
      JSON.stringify({
        ok: true,
        configured: rating !== null,
        rating,
        count,
        profileUrl: data.googleMapsUri || profileUrl,
        reviewUrl,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          // Cache 6h in browser, 12h on Cloudflare edge to stay well inside free quota
          'Cache-Control': 'public, max-age=21600, s-maxage=43200',
        },
      },
    );
  } catch {
    return jsonResponse(
      {
        ok: true,
        configured: false,
        rating: null,
        count: null,
        profileUrl,
        reviewUrl,
      },
      200,
    );
  }
};
