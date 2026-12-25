import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { isAdminAuthenticated, isAdminConfigured } from '../../../lib/admin-auth';
import { jsonResponse } from '../../../lib/security';

export const prerender = false;

interface BookingRow {
  id: number;
  reference_code: string;
  status: string;
  lang: string;
  name: string;
  phone: string;
  phone_normalized: string;
  service: string;
  area: string;
  address: string;
  visit_date: string;
  time_slot: string;
  frequency: string;
  flat_size: string | null;
  package_name: string | null;
  promo_code: string | null;
  base_amount: number | null;
  discount_amount: number;
  estimated_total: number | null;
  note: string | null;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
}

interface PeriodTotals {
  orderCount: number;
  completedCount: number;
  cancelledCount: number;
  totalOrderValue: number;
  completedIncome: number;
  pendingValue: number;
}

function emptyPeriod(): PeriodTotals {
  return {
    orderCount: 0,
    completedCount: 0,
    cancelledCount: 0,
    totalOrderValue: 0,
    completedIncome: 0,
    pendingValue: 0,
  };
}

function toDhakaDateStr(isoOrMs: string | number): string {
  const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  if (Number.isNaN(ms)) return '';
  return new Date(ms + 6 * 3600 * 1000).toISOString().slice(0, 10);
}

function addBookingToPeriod(p: PeriodTotals, b: BookingRow) {
  const val = typeof b.estimated_total === 'number' ? b.estimated_total : 0;
  p.orderCount++;
  if (b.status === 'cancelled') {
    p.cancelledCount++;
    return;
  }
  p.totalOrderValue += val;
  if (b.status === 'completed') {
    p.completedCount++;
    p.completedIncome += val;
  } else {
    p.pendingValue += val;
  }
}

export const GET: APIRoute = async ({ request }) => {
  try {
    if (!isAdminConfigured()) {
      return jsonResponse({ ok: false, error: 'not_configured' }, 503);
    }
    const authed = await isAdminAuthenticated(request);
    if (!authed) {
      return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
    }

    const db = env.DB;
    const [bookingsRes, inquiriesRes] = await Promise.all([
      db
        .prepare(
          `SELECT id, reference_code, status, lang, name, phone, phone_normalized,
                  service, area, address, visit_date, time_slot, frequency,
                  flat_size, package_name, promo_code, base_amount, discount_amount,
                  estimated_total, note, admin_note, created_at, updated_at
           FROM bookings
           ORDER BY created_at DESC
           LIMIT 500`,
        )
        .all<BookingRow>(),
      db
        .prepare(
          `SELECT id, reference_code, kind, status, lang, name, phone, detail, message,
                  source_path, admin_note, created_at
           FROM inquiries
           ORDER BY created_at DESC
           LIMIT 250`,
        )
        .all<Record<string, unknown>>(),
    ]);

    const bookings = bookingsRes.results || [];
    const inquiries = inquiriesRes.results || [];

    // Compute Dhaka (UTC+6) date boundaries
    const nowDhakaMs = Date.now() + 6 * 3600 * 1000;
    const nowDhaka = new Date(nowDhakaMs);
    const todayStr = nowDhaka.toISOString().slice(0, 10);
    const monthPrefix = todayStr.slice(0, 7); // YYYY-MM
    const yearPrefix = todayStr.slice(0, 4); // YYYY

    // Start of last 7 days (inclusive of today)
    const weekStartStr = new Date(nowDhakaMs - 6 * 86400 * 1000).toISOString().slice(0, 10);

    const periods = {
      daily: emptyPeriod(),
      weekly: emptyPeriod(),
      monthly: emptyPeriod(),
      yearly: emptyPeriod(),
      all: emptyPeriod(),
    };

    // 14-day chart series (Dhaka dates)
    const dailyMap = new Map<string, { date: string; orders: number; value: number; income: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(nowDhakaMs - i * 86400 * 1000).toISOString().slice(0, 10);
      dailyMap.set(d, { date: d, orders: 0, value: 0, income: 0 });
    }

    // Service & area breakdown
    const serviceMap = new Map<string, { service: string; count: number; value: number }>();
    const customerMap = new Map<
      string,
      {
        phone: string;
        name: string;
        area: string;
        totalOrders: number;
        activeOrders: number;
        completedOrders: number;
        cancelledOrders: number;
        lifetimeValue: number;
        completedValue: number;
        lastOrderDate: string;
        lastRef: string;
      }
    >();

    let pendingCount = 0;
    let activeCount = 0;
    let completedCount = 0;
    const activeStatuses = new Set(['pending', 'confirmed', 'assigned', 'in_progress', 'on_hold']);

    for (const b of bookings) {
      const val = typeof b.estimated_total === 'number' ? b.estimated_total : 0;
      const bDate = toDhakaDateStr(b.created_at);

      if (b.status === 'pending') pendingCount++;
      if (b.status === 'confirmed' || b.status === 'assigned' || b.status === 'in_progress' || b.status === 'on_hold') activeCount++;
      if (b.status === 'completed') completedCount++;

      // Period aggregation (based on created_at in Dhaka time)
      addBookingToPeriod(periods.all, b);
      if (bDate === todayStr) addBookingToPeriod(periods.daily, b);
      if (bDate >= weekStartStr && bDate <= todayStr) addBookingToPeriod(periods.weekly, b);
      if (bDate.startsWith(monthPrefix)) addBookingToPeriod(periods.monthly, b);
      if (bDate.startsWith(yearPrefix)) addBookingToPeriod(periods.yearly, b);

      // 14-day chart
      const dayEntry = dailyMap.get(bDate);
      if (dayEntry && b.status !== 'cancelled') {
        dayEntry.orders++;
        dayEntry.value += val;
        if (b.status === 'completed') dayEntry.income += val;
      }

      // Service breakdown
      if (b.status !== 'cancelled') {
        const s = serviceMap.get(b.service) || { service: b.service, count: 0, value: 0 };
        s.count++;
        s.value += val;
        serviceMap.set(b.service, s);
      }

      // Customer CRM aggregation
      const phoneKey = b.phone_normalized || b.phone;
      const existing = customerMap.get(phoneKey);
      if (!existing) {
        customerMap.set(phoneKey, {
          phone: b.phone,
          name: b.name,
          area: b.area,
          totalOrders: 1,
          activeOrders: activeStatuses.has(b.status) ? 1 : 0,
          completedOrders: b.status === 'completed' ? 1 : 0,
          cancelledOrders: b.status === 'cancelled' ? 1 : 0,
          lifetimeValue: b.status !== 'cancelled' ? val : 0,
          completedValue: b.status === 'completed' ? val : 0,
          lastOrderDate: b.created_at,
          lastRef: b.reference_code,
        });
      } else {
        existing.totalOrders++;
        if (activeStatuses.has(b.status)) existing.activeOrders++;
        if (b.status === 'completed') {
          existing.completedOrders++;
          existing.completedValue += val;
        }
        if (b.status === 'cancelled') existing.cancelledOrders++;
        else existing.lifetimeValue += val;
      }
    }

    const customers = Array.from(customerMap.values()).sort(
      (a, b) => b.lifetimeValue - a.lifetimeValue || b.totalOrders - a.totalOrders,
    );
    const topServices = Array.from(serviceMap.values())
      .sort((a, b) => b.value - a.value || b.count - a.count)
      .slice(0, 8);
    const newInquiries = inquiries.filter((i) => i.status === 'new').length;

    return jsonResponse({
      ok: true,
      today: todayStr,
      stats: {
        totalBookings: bookings.length,
        pendingBookings: pendingCount,
        activeBookings: activeCount,
        completedBookings: completedCount,
        estimatedRevenue: periods.all.totalOrderValue,
        completedIncome: periods.all.completedIncome,
        totalCustomers: customers.length,
        repeatCustomers: customers.filter((c) => c.totalOrders > 1).length,
        totalInquiries: inquiries.length,
        newInquiries,
      },
      periods,
      dailySeries: Array.from(dailyMap.values()),
      topServices,
      customers,
      bookings,
      inquiries,
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'admin_overview_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse({ ok: false, error: 'server_error' }, 500);
  }
};
