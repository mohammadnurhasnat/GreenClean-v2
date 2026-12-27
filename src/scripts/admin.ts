import { downloadInvoicePdf } from './invoice';

interface BookingRow {
  id: number;
  reference_code: string;
  status: string;
  lang: string;
  name: string;
  phone: string;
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
}

interface InquiryRow {
  id: number;
  reference_code: string;
  kind: string;
  status: string;
  lang: string;
  name: string;
  phone: string;
  detail: string | null;
  message: string | null;
  source_path: string | null;
  admin_note: string | null;
  created_at: string;
}

interface CustomerRow {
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

interface PeriodTotals {
  orderCount: number;
  completedCount: number;
  cancelledCount: number;
  totalOrderValue: number;
  completedIncome: number;
  pendingValue: number;
}

interface OverviewData {
  ok: boolean;
  today: string;
  stats: {
    totalBookings: number;
    pendingBookings: number;
    activeBookings: number;
    completedBookings: number;
    estimatedRevenue: number;
    completedIncome: number;
    totalCustomers: number;
    repeatCustomers: number;
    totalInquiries: number;
    newInquiries: number;
  };
  periods: {
    daily: PeriodTotals;
    weekly: PeriodTotals;
    monthly: PeriodTotals;
    yearly: PeriodTotals;
    all: PeriodTotals;
  };
  dailySeries: Array<{ date: string; orders: number; value: number; income: number }>;
  topServices: Array<{ service: string; count: number; value: number }>;
  customers: CustomerRow[];
  bookings: BookingRow[];
  inquiries: InquiryRow[];
}

interface AnalyticsEvent {
  event_type: string;
  path: string;
  label: string | null;
  scroll_depth: number | null;
  created_at: string;
}

interface JourneyRow {
  session_id: string;
  visitor_id: string;
  lang: string;
  device: string;
  referrer: string | null;
  entry_path: string;
  last_path: string;
  stoppedAt: string;
  max_scroll: number;
  pageviews: number;
  clicks: number;
  converted: number;
  started_at: string;
  last_seen_at: string;
  events: AnalyticsEvent[];
}

interface AnalyticsData {
  ok: boolean;
  range: string;
  summary: {
    sessions: number;
    uniqueVisitors: number;
    pageviews: number;
    clicks: number;
    avgScroll: number;
    conversions: number;
    conversionRate: number;
  };
  devices: Array<{ device: string; count: number }>;
  funnel: Array<{ key: string; label: string; count: number }>;
  topPages: Array<{ path: string; views: number; sessions: number; exits: number; exitRate: number; avgScroll: number }>;
  topExits: Array<{ path: string; exits: number; avgScroll: number }>;
  topClicks: Array<{ label: string; path: string; clicks: number }>;
  journeys: JourneyRow[];
}

type ViewId = 'overview' | 'orders' | 'inquiries' | 'customers' | 'analytics' | 'journeys';
type PeriodKey = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'all';

const ACTIVE_BOOKING_STATUSES = new Set(['pending', 'confirmed', 'assigned', 'in_progress', 'on_hold']);
const CHEVRON_SVG = `<svg class="order-chevron" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`;

const state = {
  view: 'overview' as ViewId,
  period: 'monthly' as PeriodKey,
  analyticsRange: '30d',
  orderSearch: '',
  orderStatus: '',
  inquirySearch: '',
  inquiryStatus: '',
  customerSearch: '',
  journeyFilter: 'all' as 'all' | 'converted' | 'dropped',
  openKeys: new Set<string>(),
  overview: null as OverviewData | null,
  analytics: null as AnalyticsData | null,
  analyticsLoading: false,
  gbpRating: null as number | null,
  gbpCount: null as number | null,
};

const loadingEl = document.querySelector<HTMLElement>('#admin-loading');
const loginSection = document.querySelector<HTMLElement>('#admin-login-section');
const dashSection = document.querySelector<HTMLElement>('#admin-dashboard-section');
const loginForm = document.querySelector<HTMLFormElement>('#admin-login-form');
const loginError = document.querySelector<HTMLElement>('#admin-login-error');
const headerActions = document.querySelector<HTMLElement>('#admin-header-actions');
const viewRoot = document.querySelector<HTMLElement>('#crm-view-root');
const toastEl = document.querySelector<HTMLElement>('#admin-toast');

function esc(v: unknown): string {
  return String(v ?? '').replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[c] || c;
  });
}

function waPhone(phone: string): string {
  const digits = phone.replace(/\D+/g, '');
  if (digits.startsWith('880')) return digits;
  if (digits.startsWith('0')) return '88' + digits;
  return '880' + digits;
}

function bdt(amount: number | null | undefined): string {
  if (typeof amount !== 'number') return '—';
  return '৳' + amount.toLocaleString('en-IN');
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-GB', {
      timeZone: 'Asia/Dhaka',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatShortDay(yyyyMmDd: string): string {
  const parts = yyyyMmDd.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : yyyyMmDd;
}

function fmtOrderRef(ref: string): string {
  return /^\d+$/.test(ref) ? `Order #${esc(ref)}` : esc(ref);
}

let toastTimer: number | undefined;
function toast(msg: string, isBad = false) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.className = `admin-toast${isBad ? ' bad' : ''}`;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, 3000);
}

function setLoggedIn(yes: boolean) {
  if (loadingEl) loadingEl.hidden = true;
  if (loginSection) loginSection.hidden = yes;
  if (dashSection) dashSection.hidden = !yes;
  if (headerActions) headerActions.hidden = !yes;
  if (!yes && viewRoot) viewRoot.innerHTML = '';
}

function updateNavBadges() {
  const s = state.overview?.stats;
  if (s) {
    const running = s.pendingBookings + s.activeBookings;
    const bo = document.getElementById('nav-badge-orders');
    const bi = document.getElementById('nav-badge-inquiries');
    const bc = document.getElementById('nav-badge-customers');
    if (bo) {
      bo.textContent = String(running > 0 ? running : s.totalBookings);
      bo.className = `crm-nav-badge${running > 0 ? ' hot' : ''}`;
    }
    if (bi) {
      bi.textContent = String(s.newInquiries > 0 ? s.newInquiries : s.totalInquiries);
      bi.className = `crm-nav-badge${s.newInquiries > 0 ? ' hot' : ''}`;
    }
    if (bc) bc.textContent = String(s.totalCustomers);
    const tbo = document.getElementById('tab-badge-orders');
    if (tbo) {
      tbo.textContent = String(running);
      tbo.hidden = running <= 0;
    }
  }
  document.querySelectorAll<HTMLButtonElement>('.crm-nav-btn').forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.view === state.view));
  });
  document.querySelectorAll<HTMLButtonElement>('.crm-tab-btn').forEach((btn) => {
    const v = btn.dataset.view;
    const active = v === state.view || (v === 'orders' && state.view === 'inquiries');
    btn.setAttribute('aria-selected', String(active));
  });
}

function renderBookingItem(b: BookingRow, serial: number, isRunning: boolean): string {
  const key = `booking:${b.id}`;
  const isOpen = state.openKeys.has(key);
  const statuses = ['pending', 'confirmed', 'assigned', 'in_progress', 'on_hold', 'completed', 'cancelled'];
  const pkgBits = [
    b.package_name ? `Pkg: ${esc(b.package_name)}` : '',
    b.flat_size ? `Size ${esc(b.flat_size)}` : '',
    esc(b.frequency),
  ]
    .filter(Boolean)
    .join(' · ');

  const canHold = b.status !== 'completed' && b.status !== 'cancelled' && b.status !== 'on_hold';
  const canResume = b.status === 'on_hold';
  const canCancel = b.status !== 'cancelled' && b.status !== 'completed';

  return `
    <details class="order-item${isRunning ? ' is-running' : ''}${b.status === 'on_hold' ? ' is-hold' : ''}" data-kind="booking" data-id="${b.id}" data-key="${key}"${isOpen ? ' open' : ''}>
      <summary>
        <span class="order-serial">#${serial}</span>
        <div class="order-summary-main">
          <div class="order-summary-top">
            <span class="order-ref">${fmtOrderRef(b.reference_code)}</span>
            <span class="order-name">${esc(b.name)}</span>
          </div>
          <span class="order-sub">${esc(b.service)} · ${esc(b.area)} · ${esc(b.visit_date)} (${esc(b.time_slot)})</span>
        </div>
        <div class="order-summary-right">
          <span class="order-price">${esc(bdt(b.estimated_total))}</span>
          <span class="status-badge" data-status="${esc(b.status)}">${esc(b.status.replace('_', ' '))}</span>
        </div>
        ${CHEVRON_SVG}
      </summary>
      <div class="order-detail">
        <div class="order-detail-grid">
          <div class="detail-block">
            <span class="detail-label">Customer</span>
            <span class="detail-value"><strong>${esc(b.name)}</strong></span>
            <span class="detail-value">${esc(b.phone)}</span>
            <div class="cell-actions">
              <a class="chip-link" href="tel:${esc(b.phone)}">Call</a>
              <a class="chip-link wa" href="https://wa.me/${waPhone(b.phone)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
            </div>
          </div>
          <div class="detail-block">
            <span class="detail-label">Service &amp; Package</span>
            <span class="detail-value"><strong>${esc(b.service)}</strong></span>
            <span class="detail-value cell-muted">${pkgBits}</span>
            ${b.promo_code ? `<span class="detail-value cell-muted">Promo: ${esc(b.promo_code)} (−${esc(bdt(b.discount_amount))})</span>` : ''}
          </div>
          <div class="detail-block">
            <span class="detail-label">Address</span>
            <span class="detail-value"><strong>${esc(b.area)}</strong> — ${esc(b.address)}</span>
            ${b.note ? `<span class="detail-value cell-muted">Customer note: ${esc(b.note)}</span>` : ''}
          </div>
          <div class="detail-block">
            <span class="detail-label">Schedule &amp; Meta</span>
            <span class="detail-value"><strong>${esc(b.visit_date)}</strong> · ${esc(b.time_slot)}</span>
            <span class="detail-value cell-muted">Booked: ${esc(formatDate(b.created_at))} (${b.lang === 'bn' ? 'Bangla' : 'English'})</span>
            <span class="detail-value cell-muted">Estimate: <strong>${esc(bdt(b.estimated_total))}</strong></span>
          </div>
        </div>
        <div class="order-controls">
          <label>
            Order status
            <select class="status-select" data-action="status" aria-label="Status for ${esc(b.reference_code)}">
              ${statuses.map((s) => `<option value="${s}"${b.status === s ? ' selected' : ''}>${s.replace('_', ' ')}</option>`).join('')}
            </select>
          </label>
          <label>
            Internal note
            <input class="admin-note-input" data-action="note" placeholder="Add follow-up note..." value="${esc(b.admin_note || '')}" />
          </label>
          <div class="order-control-btns">
            <button type="button" class="chip-link save" data-action="save-note">Save note</button>
          </div>
        </div>
        <div class="order-quick-actions">
          <button type="button" class="chip-link edit" data-action="edit">Customize / Edit</button>
          <button type="button" class="chip-link inv" data-action="invoice">Invoice PDF</button>
          ${b.status === 'completed' ? `<a class="chip-link rev" href="https://wa.me/${waPhone(b.phone)}?text=${encodeURIComponent(`Assalamu Alaikum ${b.name}, thank you for choosing Green Clean Service! Could you please take 20 seconds to share your feedback on Google? ${'https://g.page/r/CbAFab508NpnEBM/review'}`)}" target="_blank" rel="noopener noreferrer">★ Review on WhatsApp</a>` : ''}
          ${canHold ? `<button type="button" class="chip-link hold" data-action="hold">Hold</button>` : ''}
          ${canResume ? `<button type="button" class="chip-link resume" data-action="resume">Resume</button>` : ''}
          ${canCancel ? `<button type="button" class="chip-link cancel" data-action="cancel">Cancel</button>` : ''}
          <button type="button" class="chip-link del" data-action="delete">Delete</button>
        </div>
      </div>
    </details>`;
}

function renderOverview(): string {
  const ov = state.overview;
  if (!ov) return `<div class="admin-empty">No data loaded yet.</div>`;

  const pLabels: Record<PeriodKey, string> = {
    daily: 'Today',
    weekly: 'Last 7 Days',
    monthly: 'This Month',
    yearly: 'This Year',
    all: 'All Time',
  };
  const p = ov.periods[state.period];
  const maxVal = Math.max(1000, ...ov.dailySeries.map((d) => d.value));
  const maxSvc = Math.max(1, ...ov.topServices.map((s) => s.value));
  const runningOrders = ov.bookings.filter((b) => ACTIVE_BOOKING_STATUSES.has(b.status)).slice(0, 5);

  return `
    <div class="crm-view-head">
      <div>
        <h1>Business Overview</h1>
        <p>Dhaka time revenue, orders, and pipeline — <strong>${pLabels[state.period]}</strong></p>
      </div>
      <div class="pill-group" role="group" aria-label="Revenue period">
        {PERIOD_PILLS}
      </div>
    </div>

    <div class="crm-mobile-hero" aria-label="Selected period revenue summary">
      <div class="mh-top">
        <span class="mh-label">${pLabels[state.period]} · Order Value</span>
        <span class="mh-chip">${p.orderCount} ${p.orderCount === 1 ? 'order' : 'orders'}</span>
      </div>
      <div class="mh-total">${bdt(p.totalOrderValue)}</div>
      <div class="mh-row">
        <div>
          <small>Completed Income</small>
          <strong>${bdt(p.completedIncome)}</strong>
        </div>
        <div>
          <small>Pending Pipeline</small>
          <strong>${bdt(p.pendingValue)}</strong>
        </div>
      </div>
    </div>

    <div class="crm-mobile-stats">
      <div class="ms-tile">
        <strong>${ov.stats.pendingBookings + ov.stats.activeBookings}</strong>
        <span>Running</span>
      </div>
      <div class="ms-tile">
        <strong>${p.completedCount}</strong>
        <span>Completed</span>
      </div>
      <div class="ms-tile">
        <strong>${ov.stats.totalCustomers}</strong>
        <span>Clients</span>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card ok">
        <span>Completed Income (${pLabels[state.period]})</span>
        <strong>${bdt(p.completedIncome)}</strong>
        <small>${p.completedCount} completed ${p.completedCount === 1 ? 'order' : 'orders'}</small>
      </div>
      <div class="kpi-card">
        <span>Total Order Value</span>
        <strong>${bdt(p.totalOrderValue)}</strong>
        <small>${p.orderCount} ${p.orderCount === 1 ? 'order' : 'orders'} (${p.cancelledCount} cancelled)</small>
      </div>
      <div class="kpi-card accent">
        <span>Pending Pipeline</span>
        <strong>${bdt(p.pendingValue)}</strong>
        <small>${ov.stats.pendingBookings + ov.stats.activeBookings} active orders right now</small>
      </div>
      <div class="kpi-card">
        <span>CRM Customers</span>
        <strong>${ov.stats.totalCustomers}</strong>
        <small>${ov.stats.repeatCustomers} repeat · ${ov.stats.newInquiries} new inquiries</small>
      </div>
    </div>

    <div class="period-strip">
      ${(['daily', 'weekly', 'monthly', 'yearly'] as PeriodKey[])
        .map((k) => {
          const item = ov.periods[k];
          return `
            <div class="period-tile">
              <h3>${pLabels[k]}</h3>
              <div class="pt-val">${bdt(item.totalOrderValue)}</div>
              <div class="pt-meta">Income: <b>${bdt(item.completedIncome)}</b> · ${item.orderCount} orders</div>
            </div>`;
        })
        .join('')}
    </div>

    <div class="crm-grid-2">
      <div class="crm-panel">
        <h2>14-Day Order Value &amp; Income <small>Asia/Dhaka</small></h2>
        <div class="bar-chart" role="img" aria-label="14 day revenue bar chart">
          ${ov.dailySeries
            .map((d) => {
              const totalH = Math.round((d.value / maxVal) * 100);
              const incomeH = d.value > 0 ? Math.round((d.income / d.value) * 100) : 0;
              return `
                <div class="bar-col" title="${d.date}: ${d.orders} orders, Total ${bdt(d.value)}, Earned ${bdt(d.income)}">
                  ${d.value > 0 ? `<span class="bar-val">${d.orders}</span>` : ''}
                  <div class="bar-stack" style="height:${Math.max(d.value > 0 ? 8 : 2, totalH)}%">
                    ${d.income > 0 ? `<div class="bar-fill-income" style="height:${incomeH}%"></div>` : ''}
                  </div>
                  <span class="bar-lbl">${formatShortDay(d.date)}</span>
                </div>`;
            })
            .join('')}
        </div>
        <div class="chart-legend">
          <span><i style="background:#00d69f"></i>Completed Income</span>
          <span><i style="background:#ff8f7f"></i>Total Order Value</span>
        </div>
      </div>

      <div class="crm-panel">
        <h2>Top Services <small>By order value</small></h2>
        ${
          ov.topServices.length === 0
            ? `<p class="muted">No service data yet.</p>`
            : `<div class="h-list">${ov.topServices
                .map((s) => {
                  const pct = Math.round((s.value / maxSvc) * 100);
                  return `
                    <div class="h-row">
                      <div class="h-row-top">
                        <span>${esc(s.service)} (${s.count})</span>
                        <span>${bdt(s.value)}</span>
                      </div>
                      <div class="h-track"><div class="h-fill" style="width:${Math.max(4, pct)}%"></div></div>
                    </div>`;
                })
                .join('')}</div>`
        }
      </div>
    </div>

    <div class="crm-panel">
      <h2>
        Running Orders
        <button type="button" class="chip-link" data-jump-view="orders">View all (${ov.bookings.length})</button>
      </h2>
      ${
        runningOrders.length === 0
          ? `<p class="muted" style="margin:0">No running orders right now.</p>`
          : `<div class="order-list">${runningOrders.map((b, i) => renderBookingItem(b, i + 1, true)).join('')}</div>`
      }
    </div>

    <div class="crm-panel" id="gbp-settings-panel">
      <h2>
        Google Rating (Homepage Badge)
        <small>Manual · Free, instant update</small>
      </h2>
      <form class="gbp-admin-form" id="gbp-rating-form">
        <label>
          Rating (1.0 – 5.0)
          <input type="number" name="rating" id="gbp-in-rating" min="1" max="5" step="0.1" placeholder="e.g. 4.9" value="${state.gbpRating ?? ''}" required />
        </label>
        <label>
          Review Count
          <input type="number" name="count" id="gbp-in-count" min="0" step="1" placeholder="e.g. 52" value="${state.gbpCount ?? ''}" />
        </label>
        <div class="gbp-admin-actions">
          <button type="submit" class="chip-link save" id="gbp-save-btn">Save Rating</button>
          <button type="button" class="chip-link del" data-gbp-clear>Clear</button>
        </div>
      </form>
      <p class="muted gbp-admin-hint" id="gbp-admin-status">
        ${state.gbpRating ? `Live on homepage: <strong>★ ${state.gbpRating.toFixed(1)}</strong>${state.gbpCount !== null ? ` · <strong>${state.gbpCount}</strong> reviews` : ''}` : 'Not set yet. Enter your real Google rating & review count above.'}
      </p>
    </div>
  `.replace(
    '{PERIOD_PILLS}',
    (['daily', 'weekly', 'monthly', 'yearly', 'all'] as PeriodKey[])
      .map(
        (k) =>
          `<button type="button" data-period="${k}" aria-pressed="${state.period === k}">${pLabels[k]}</button>`,
      )
      .join(''),
  );
}

function renderOrdersView(): string {
  const ov = state.overview;
  if (!ov) return '';
  const q = state.orderSearch.trim().toLowerCase();
  const st = state.orderStatus;

  const rows = ov.bookings.filter((b) => {
    if (st && b.status !== st) return false;
    if (!q) return true;
    return [b.reference_code, b.name, b.phone, b.service, b.area, b.address]
      .filter(Boolean)
      .some((x) => String(x).toLowerCase().includes(q));
  });

  const running = rows.filter((b) => ACTIVE_BOOKING_STATUSES.has(b.status));
  const finished = rows.filter((b) => !ACTIVE_BOOKING_STATUSES.has(b.status));
  const statuses = ['', 'pending', 'confirmed', 'assigned', 'in_progress', 'on_hold', 'completed', 'cancelled'];

  return `
    <div class="crm-seg-switch" role="tablist" aria-label="Orders or Inquiries">
      <button type="button" data-jump-view="orders" aria-pressed="true">Orders (${ov.bookings.length})</button>
      <button type="button" data-jump-view="inquiries" aria-pressed="false">Inquiries (${ov.inquiries.length})</button>
    </div>
    <div class="crm-view-head">
      <div>
        <h1>Orders (${rows.length})</h1>
        <p>Create, edit, hold, cancel, or delete orders anytime.</p>
      </div>
      <button type="button" class="btn crm-new-order-btn" data-open-new-order>+ New Order</button>
    </div>
    <div class="admin-toolbar">
      <div class="admin-filters">
        <input type="search" id="crm-order-search" placeholder="Search Order ID (1000), name, phone, area..." value="${esc(state.orderSearch)}" />
        <select id="crm-order-status" aria-label="Filter order status">
          ${statuses.map((s) => `<option value="${s}"${state.orderStatus === s ? ' selected' : ''}>${s ? s.replace('_', ' ') : 'All statuses'}</option>`).join('')}
        </select>
      </div>
    </div>
    ${
      rows.length === 0
        ? `<div class="admin-empty">No orders match your current filter.</div>`
        : `${running.length > 0 ? `<h2 class="order-group-head running"><span>Running Orders</span><span>${running.length}</span></h2><div class="order-list">${running.map((b, i) => renderBookingItem(b, i + 1, true)).join('')}</div>` : ''}
           ${finished.length > 0 ? `<h2 class="order-group-head"><span>Completed / Cancelled</span><span>${finished.length}</span></h2><div class="order-list">${finished.map((b, i) => renderBookingItem(b, i + 1, false)).join('')}</div>` : ''}`
    }
  `;
}

function renderInquiryItem(i: InquiryRow, serial: number, isNew: boolean): string {
  const key = `inquiry:${i.id}`;
  const isOpen = state.openKeys.has(key);
  const statuses = ['new', 'contacted', 'closed'];
  return `
    <details class="order-item${isNew ? ' is-running' : ''}" data-kind="inquiry" data-id="${i.id}" data-key="${key}"${isOpen ? ' open' : ''}>
      <summary>
        <span class="order-serial">#${serial}</span>
        <div class="order-summary-main">
          <div class="order-summary-top">
            <span class="order-ref">${esc(i.reference_code)}</span>
            <span class="order-name">${esc(i.name)}</span>
          </div>
          <span class="order-sub">${esc(i.kind)} · ${esc(formatDate(i.created_at))}${i.detail ? ` · ${esc(i.detail)}` : ''}</span>
        </div>
        <div class="order-summary-right">
          <span class="kind-badge" data-kind="${esc(i.kind)}">${esc(i.kind)}</span>
          <span class="status-badge" data-status="${esc(i.status)}">${esc(i.status)}</span>
        </div>
        ${CHEVRON_SVG}
      </summary>
      <div class="order-detail">
        <div class="order-detail-grid">
          <div class="detail-block">
            <span class="detail-label">Sender</span>
            <span class="detail-value"><strong>${esc(i.name)}</strong></span>
            <span class="detail-value">${esc(i.phone)}</span>
            <div class="cell-actions">
              <a class="chip-link" href="tel:${esc(i.phone)}">Call</a>
              <a class="chip-link wa" href="https://wa.me/${waPhone(i.phone)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
            </div>
          </div>
          <div class="detail-block">
            <span class="detail-label">Details &amp; Message</span>
            ${i.detail ? `<span class="detail-value"><strong>${esc(i.detail)}</strong></span>` : ''}
            <span class="detail-value">${i.message ? esc(i.message) : '—'}</span>
          </div>
          <div class="detail-block">
            <span class="detail-label">Source</span>
            <span class="detail-value">${esc(i.source_path || '/')} (${i.lang === 'bn' ? 'Bangla' : 'English'})</span>
            <span class="detail-value cell-muted">${esc(formatDate(i.created_at))}</span>
          </div>
        </div>
        <div class="order-controls">
          <label>
            Status
            <select class="status-select" data-action="status" aria-label="Status for ${esc(i.reference_code)}">
              ${statuses.map((s) => `<option value="${s}"${i.status === s ? ' selected' : ''}>${s}</option>`).join('')}
            </select>
          </label>
          <label>
            Internal note
            <input class="admin-note-input" data-action="note" placeholder="Add follow-up note..." value="${esc(i.admin_note || '')}" />
          </label>
          <div class="order-control-btns">
            <button type="button" class="chip-link save" data-action="save-note">Save note</button>
            <button type="button" class="chip-link del" data-action="delete">Delete</button>
          </div>
        </div>
      </div>
    </details>`;
}

function renderInquiriesView(): string {
  const ov = state.overview;
  if (!ov) return '';
  const q = state.inquirySearch.trim().toLowerCase();
  const st = state.inquiryStatus;

  const rows = ov.inquiries.filter((i) => {
    if (st && i.status !== st) return false;
    if (!q) return true;
    return [i.reference_code, i.kind, i.name, i.phone, i.detail, i.message]
      .filter(Boolean)
      .some((x) => String(x).toLowerCase().includes(q));
  });

  const fresh = rows.filter((i) => i.status === 'new');
  const handled = rows.filter((i) => i.status !== 'new');

  return `
    <div class="crm-seg-switch" role="tablist" aria-label="Orders or Inquiries">
      <button type="button" data-jump-view="orders" aria-pressed="false">Orders (${ov.bookings.length})</button>
      <button type="button" data-jump-view="inquiries" aria-pressed="true">Inquiries (${ov.inquiries.length})</button>
    </div>
    <div class="crm-view-head">
      <div>
        <h1>Inquiries (${rows.length})</h1>
        <p>Contact messages, office quote requests, sector leads, and job applications.</p>
      </div>
    </div>
    <div class="admin-toolbar">
      <div class="admin-filters">
        <input type="search" id="crm-inq-search" placeholder="Search name, phone, office, message..." value="${esc(state.inquirySearch)}" />
        <select id="crm-inq-status" aria-label="Filter inquiry status">
          ${['', 'new', 'contacted', 'closed'].map((s) => `<option value="${s}"${state.inquiryStatus === s ? ' selected' : ''}>${s || 'All statuses'}</option>`).join('')}
        </select>
      </div>
    </div>
    ${
      rows.length === 0
        ? `<div class="admin-empty">No inquiries match your current filter.</div>`
        : `${fresh.length > 0 ? `<h2 class="order-group-head running"><span>New Inquiries</span><span>${fresh.length}</span></h2><div class="order-list">${fresh.map((i, idx) => renderInquiryItem(i, idx + 1, true)).join('')}</div>` : ''}
           ${handled.length > 0 ? `<h2 class="order-group-head"><span>Contacted / Closed</span><span>${handled.length}</span></h2><div class="order-list">${handled.map((i, idx) => renderInquiryItem(i, idx + 1, false)).join('')}</div>` : ''}`
    }
  `;
}

function renderCustomersView(): string {
  const ov = state.overview;
  if (!ov) return '';
  const q = state.customerSearch.trim().toLowerCase();
  const rows = ov.customers.filter((c) => {
    if (!q) return true;
    return [c.name, c.phone, c.area].some((x) => String(x).toLowerCase().includes(q));
  });

  return `
    <div class="crm-view-head">
      <div>
        <h1>Customers (${rows.length})</h1>
        <p>${ov.stats.repeatCustomers} repeat customers grouped by mobile number.</p>
      </div>
    </div>
    <div class="admin-toolbar">
      <div class="admin-filters">
        <input type="search" id="crm-cust-search" placeholder="Search customer name, phone, area..." value="${esc(state.customerSearch)}" />
      </div>
    </div>
    ${
      rows.length === 0
        ? `<div class="admin-empty">No customers found.</div>`
        : `<div class="order-list">${rows
            .map(
              (c, idx) => `
          <details class="order-item${c.activeOrders > 0 ? ' is-running' : ''}" data-key="cust:${esc(c.phone)}"${state.openKeys.has(`cust:${c.phone}`) ? ' open' : ''}>
            <summary>
              <span class="order-serial">#${idx + 1}</span>
              <div class="order-summary-main">
                <div class="order-summary-top">
                  <span class="order-ref">${esc(c.name)}</span>
                  <span class="order-sub">${esc(c.phone)}</span>
                </div>
                <span class="order-sub">${esc(c.area)} · ${c.totalOrders} orders (${c.completedOrders} completed${c.activeOrders > 0 ? `, ${c.activeOrders} running` : ''})</span>
              </div>
              <div class="order-summary-right">
                <span class="order-price">${bdt(c.lifetimeValue)}</span>
                ${c.totalOrders > 1 ? `<span class="kind-badge" data-kind="booked">Repeat</span>` : ''}
              </div>
              ${CHEVRON_SVG}
            </summary>
            <div class="order-detail">
              <div class="order-detail-grid">
                <div class="detail-block">
                  <span class="detail-label">Lifetime Value</span>
                  <span class="detail-value"><strong>${bdt(c.lifetimeValue)}</strong> (Earned: ${bdt(c.completedValue)})</span>
                </div>
                <div class="detail-block">
                  <span class="detail-label">Last Booking</span>
                  <span class="detail-value">${fmtOrderRef(c.lastRef)} · ${esc(formatDate(c.lastOrderDate))}</span>
                </div>
              </div>
              <div class="cell-actions">
                <a class="chip-link" href="tel:${esc(c.phone)}">Call</a>
                <a class="chip-link wa" href="https://wa.me/${waPhone(c.phone)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
                <button type="button" class="chip-link save" data-filter-phone="${esc(c.phone)}">View all orders</button>
              </div>
            </div>
          </details>`,
            )
            .join('')}</div>`
    }
  `;
}

function renderAnalyticsView(): string {
  const ranges = [
    ['1d', '24h'],
    ['7d', '7 Days'],
    ['30d', '30 Days'],
    ['365d', '1 Year'],
  ];
  const header = `
    <div class="crm-view-head">
      <div>
        <h1>Visitor &amp; Funnel Analytics</h1>
        <p>First-party pageviews, scroll depth, clicks, and drop-off pages.</p>
      </div>
      <div class="pill-group" role="group" aria-label="Analytics range">
        ${ranges.map(([v, l]) => `<button type="button" data-range="${v}" aria-pressed="${state.analyticsRange === v}">${l}</button>`).join('')}
      </div>
    </div>
  `;

  if (state.analyticsLoading && !state.analytics) {
    return `${header}<div class="admin-empty">Loading analytics...</div>`;
  }
  const a = state.analytics;
  if (!a) return `${header}<div class="admin-empty">No analytics data yet.</div>`;

  const maxFunnel = Math.max(1, a.funnel[0]?.count || 1);
  const totalDevices = Math.max(1, a.devices.reduce((acc, d) => acc + d.count, 0));

  return `
    ${header}
    <div class="kpi-grid">
      <div class="kpi-card"><span>Unique Visitors</span><strong>${a.summary.uniqueVisitors}</strong><small>${a.summary.sessions} sessions</small></div>
      <div class="kpi-card"><span>Pageviews</span><strong>${a.summary.pageviews}</strong><small>${a.summary.clicks} tracked clicks</small></div>
      <div class="kpi-card accent"><span>Avg Scroll Depth</span><strong>${a.summary.avgScroll}%</strong><small>How far visitors scroll</small></div>
      <div class="kpi-card ok"><span>Conversion Rate</span><strong>${a.summary.conversionRate}%</strong><small>${a.summary.conversions} booked sessions</small></div>
    </div>

    <div class="crm-grid-2">
      <div class="crm-panel">
        <h2>Booking Funnel <small>Where visitors stop</small></h2>
        <div class="h-list">
          ${a.funnel
            .map((step) => {
              const pct = Math.round((step.count / maxFunnel) * 100);
              return `
                <div class="h-row">
                  <div class="h-row-top">
                    <span>${esc(step.label)}</span>
                    <span>${step.count} (${pct}%)</span>
                  </div>
                  <div class="h-track"><div class="h-fill${step.key === 'booked' ? ' green' : step.key === 'form_start' ? ' orange' : ''}" style="width:${step.count > 0 ? Math.max(4, pct) : 0}%"></div></div>
                </div>`;
            })
            .join('')}
        </div>
      </div>

      <div class="crm-panel">
        <h2>Devices <small>Session share</small></h2>
        ${
          a.devices.length === 0
            ? `<p class="muted">No device data yet.</p>`
            : `<div class="h-list">${a.devices
                .map((d) => {
                  const pct = Math.round((d.count / totalDevices) * 100);
                  return `
                    <div class="h-row">
                      <div class="h-row-top">
                        <span style="text-transform:capitalize">${esc(d.device)}</span>
                        <span>${d.count} (${pct}%)</span>
                      </div>
                      <div class="h-track"><div class="h-fill orange" style="width:${Math.max(4, pct)}%"></div></div>
                    </div>`;
                })
                .join('')}</div>`
        }
      </div>
    </div>

    <div class="crm-grid-2">
      <div class="crm-panel">
        <h2>Top Pages &amp; Drop-Offs <small>Views · Scroll · Exit %</small></h2>
        ${
          a.topPages.length === 0
            ? `<p class="muted">No pageviews recorded yet.</p>`
            : `<div class="stat-list">${a.topPages
                .map(
                  (p) => `
                <div class="stat-row">
                  <div>
                    <strong>${esc(p.path)}</strong>
                    <small>${p.sessions} sessions · avg scroll ${p.avgScroll}%</small>
                  </div>
                  <div class="stat-metrics">
                    <span>${p.views} views</span>
                    <span class="exit-pill">${p.exitRate}% exit</span>
                  </div>
                </div>`,
                )
                .join('')}</div>`
        }
      </div>

      <div class="crm-panel">
        <h2>Most Clicked Elements <small>Buttons &amp; links</small></h2>
        ${
          a.topClicks.length === 0
            ? `<p class="muted">No clicks recorded yet.</p>`
            : `<div class="stat-list">${a.topClicks
                .map(
                  (c) => `
                <div class="stat-row">
                  <div>
                    <strong>${esc(c.label)}</strong>
                    <small>on ${esc(c.path)}</small>
                  </div>
                  <div class="stat-metrics">
                    <span>${c.clicks} clicks</span>
                  </div>
                </div>`,
                )
                .join('')}</div>`
        }
      </div>
    </div>
  `;
}

function renderJourneysView(): string {
  const a = state.analytics;
  const header = `
    <div class="crm-view-head">
      <div>
        <h1>Visitor Journeys</h1>
        <p>See every visitor's path, clicks, scroll depth, and exact page where they stopped.</p>
      </div>
      <div class="pill-group" role="group" aria-label="Journey filter">
        <button type="button" data-jfilter="all" aria-pressed="${state.journeyFilter === 'all'}">All</button>
        <button type="button" data-jfilter="dropped" aria-pressed="${state.journeyFilter === 'dropped'}">Dropped off</button>
        <button type="button" data-jfilter="converted" aria-pressed="${state.journeyFilter === 'converted'}">Booked</button>
      </div>
    </div>
  `;

  if (state.analyticsLoading && !a) return `${header}<div class="admin-empty">Loading journeys...</div>`;
  if (!a || a.journeys.length === 0) {
    return `${header}<div class="admin-empty">No visitor sessions recorded yet. Browse the live site to see journeys appear here!</div>`;
  }

  const rows = a.journeys.filter((j) => {
    if (state.journeyFilter === 'converted') return j.converted === 1;
    if (state.journeyFilter === 'dropped') return j.converted === 0;
    return true;
  });

  if (rows.length === 0) return `${header}<div class="admin-empty">No journeys match this filter.</div>`;

  return `
    ${header}
    <div class="order-list">
      ${rows
        .map((j, idx) => {
          const key = `journey:${j.session_id}`;
          const isOpen = state.openKeys.has(key);
          return `
            <details class="order-item${j.converted ? '' : ' is-running'}" data-key="${key}"${isOpen ? ' open' : ''}>
              <summary>
                <span class="order-serial">#${idx + 1}</span>
                <div class="order-summary-main">
                  <div class="order-summary-top">
                    <span class="order-ref">${esc(j.entry_path)} → ${esc(j.stoppedAt)}</span>
                    ${j.converted ? `<span class="kind-badge" data-kind="booked">Booked</span>` : `<span class="exit-pill">Stopped: ${esc(j.stoppedAt)}</span>`}
                  </div>
                  <span class="order-sub">${esc(j.device)} · ${j.lang.toUpperCase()} · ${j.pageviews} pages · ${j.clicks} clicks · ${j.max_scroll}% scroll · ${esc(formatDate(j.last_seen_at))}</span>
                </div>
                <div class="order-summary-right">
                  <span class="order-price">${j.max_scroll}%</span>
                </div>
                ${CHEVRON_SVG}
              </summary>
              <div class="order-detail">
                ${j.referrer ? `<p class="muted" style="margin:0;font-size:.82rem">Referrer: ${esc(j.referrer)}</p>` : ''}
                <div class="journey-timeline">
                  ${j.events
                    .map(
                      (ev) => `
                    <div class="j-step ev-${esc(ev.event_type)}">
                      <span class="j-tag">${esc(ev.event_type.replace('_', ' '))}</span>
                      <strong>${esc(ev.path)}</strong>
                      ${ev.label ? `<span class="muted">${esc(ev.label)}</span>` : ''}
                      <span class="cell-muted" style="margin:0">${esc(formatDate(ev.created_at))}</span>
                    </div>`,
                    )
                    .join('')}
                </div>
              </div>
            </details>`;
        })
        .join('')}
    </div>
  `;
}

function render() {
  updateNavBadges();
  if (!viewRoot) return;
  if (state.view === 'overview') viewRoot.innerHTML = renderOverview();
  else if (state.view === 'orders') viewRoot.innerHTML = renderOrdersView();
  else if (state.view === 'inquiries') viewRoot.innerHTML = renderInquiriesView();
  else if (state.view === 'customers') viewRoot.innerHTML = renderCustomersView();
  else if (state.view === 'analytics') viewRoot.innerHTML = renderAnalyticsView();
  else if (state.view === 'journeys') viewRoot.innerHTML = renderJourneysView();
}

async function loadAnalytics(force = false) {
  if (state.analyticsLoading && !force) return;
  state.analyticsLoading = true;
  if (state.view === 'analytics' || state.view === 'journeys') render();
  try {
    const res = await fetch(`/api/admin/analytics?range=${encodeURIComponent(state.analyticsRange)}`, {
      credentials: 'same-origin',
    });
    if (res.status === 401) {
      setLoggedIn(false);
      return;
    }
    const data = (await res.json()) as AnalyticsData;
    if (res.ok && data.ok) state.analytics = data;
  } catch {
    toast('Could not load analytics.', true);
  } finally {
    state.analyticsLoading = false;
    if (state.view === 'analytics' || state.view === 'journeys') render();
  }
}

async function loadGbpRating() {
  try {
    const res = await fetch('/api/admin/google-rating', { credentials: 'same-origin' });
    if (!res.ok) return;
    const data = (await res.json()) as { ok?: boolean; rating?: number | null; count?: number | null };
    if (!data.ok) return;
    state.gbpRating = typeof data.rating === 'number' ? data.rating : null;
    state.gbpCount = typeof data.count === 'number' ? data.count : null;
    if (state.view === 'overview') render();
  } catch {
    // Non-blocking: overview still renders without the rating badge value.
  }
}

async function loadOverview(alsoAnalytics = false) {
  try {
    const res = await fetch('/api/admin/overview', { credentials: 'same-origin' });
    if (res.status === 401) {
      setLoggedIn(false);
      return;
    }
    const data = (await res.json()) as OverviewData & { error?: string };
    if (!res.ok || !data.ok) {
      if (res.status === 503 && loginError) {
        loginError.hidden = false;
        loginError.textContent = 'Admin password is not configured on the server yet.';
      }
      setLoggedIn(false);
      return;
    }
    state.overview = data;
    setLoggedIn(true);
    render();
    void loadGbpRating();
    if (alsoAnalytics || state.view === 'analytics' || state.view === 'journeys') {
      await loadAnalytics(true);
    }
  } catch {
    toast('Failed to load CRM data.', true);
  }
}

// Sidebar & mobile bottom tab navigation
document.querySelectorAll<HTMLButtonElement>('.crm-nav-btn, .crm-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const view = btn.dataset.view as ViewId;
    if (!view) return;
    state.view = view;
    render();
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    if ((view === 'analytics' || view === 'journeys') && !state.analytics) {
      loadAnalytics();
    }
  });
});

// Delegated events inside CRM view root
viewRoot?.addEventListener(
  'toggle',
  (e) => {
    const el = e.target as HTMLElement;
    if (el instanceof HTMLDetailsElement && el.dataset.key) {
      if (el.open) state.openKeys.add(el.dataset.key);
      else state.openKeys.delete(el.dataset.key);
    }
  },
  true,
);

viewRoot?.addEventListener('input', (e) => {
  const target = e.target as HTMLInputElement;
  if (target.id === 'crm-order-search') {
    state.orderSearch = target.value;
    const pos = target.selectionStart;
    render();
    const next = document.getElementById('crm-order-search') as HTMLInputElement | null;
    if (next) {
      next.focus();
      if (pos !== null) next.setSelectionRange(pos, pos);
    }
  } else if (target.id === 'crm-inq-search') {
    state.inquirySearch = target.value;
    const pos = target.selectionStart;
    render();
    const next = document.getElementById('crm-inq-search') as HTMLInputElement | null;
    if (next) {
      next.focus();
      if (pos !== null) next.setSelectionRange(pos, pos);
    }
  } else if (target.id === 'crm-cust-search') {
    state.customerSearch = target.value;
    const pos = target.selectionStart;
    render();
    const next = document.getElementById('crm-cust-search') as HTMLInputElement | null;
    if (next) {
      next.focus();
      if (pos !== null) next.setSelectionRange(pos, pos);
    }
  }
});

viewRoot?.addEventListener('change', async (e) => {
  const target = e.target as HTMLElement;
  if (!(target instanceof HTMLSelectElement)) return;

  if (target.id === 'crm-order-status') {
    state.orderStatus = target.value;
    render();
    return;
  }
  if (target.id === 'crm-inq-status') {
    state.inquiryStatus = target.value;
    render();
    return;
  }
  if (target.dataset.action === 'status') {
    const item = target.closest<HTMLElement>('details.order-item[data-id]');
    if (!item) return;
    const kind = item.dataset.kind === 'inquiry' ? 'inquiries' : 'bookings';
    const id = item.dataset.id;
    if (item.dataset.key) state.openKeys.add(item.dataset.key);

    const res = await fetch(`/api/admin/${kind}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ status: target.value }),
    });
    if (res.ok) {
      toast(`Status updated to ${target.value.replace('_', ' ')}.`);
      await loadOverview();
    } else {
      toast('Could not update status.', true);
    }
  }
});

viewRoot?.addEventListener('click', async (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!btn) return;

  if (btn.dataset.period) {
    state.period = btn.dataset.period as PeriodKey;
    render();
    return;
  }
  if (btn.dataset.range) {
    state.analyticsRange = btn.dataset.range;
    await loadAnalytics(true);
    return;
  }
  if (btn.dataset.jfilter) {
    state.journeyFilter = btn.dataset.jfilter as 'all' | 'converted' | 'dropped';
    render();
    return;
  }
  if (btn.dataset.jumpView) {
    state.view = btn.dataset.jumpView as ViewId;
    render();
    return;
  }
  if (btn.dataset.filterPhone) {
    state.orderSearch = btn.dataset.filterPhone;
    state.orderStatus = '';
    state.view = 'orders';
    render();
    return;
  }

  if (btn.hasAttribute('data-open-new-order')) {
    openOrderModal(null);
    return;
  }

  if (btn.hasAttribute('data-gbp-clear')) {
    if (!confirm('Clear the manual Google Rating from the homepage?')) return;
    try {
      const res = await fetch('/api/admin/google-rating', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ clear: true }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !data.ok) {
        toast(data.message || 'Could not clear Google Rating.', true);
        return;
      }
      state.gbpRating = null;
      state.gbpCount = null;
      render();
      toast('Google Rating cleared.');
    } catch {
      toast('Could not clear Google Rating.', true);
    }
    return;
  }

  const item = btn.closest<HTMLElement>('details.order-item[data-id]');
  if (!item) return;
  const kind = item.dataset.kind === 'inquiry' ? 'inquiries' : 'bookings';
  const id = item.dataset.id;

  if (btn.dataset.action === 'edit' && kind === 'bookings') {
    const row = state.overview?.bookings.find((b) => String(b.id) === String(id));
    if (row) openOrderModal(row);
    return;
  }

  if (btn.dataset.action === 'invoice' && kind === 'bookings') {
    const row = state.overview?.bookings.find((b) => String(b.id) === String(id));
    if (!row) return;
    const services: Array<{ name: string }> = row.service
      .split(' + ')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name) => ({ name }));
    if (services.length === 0) services.push({ name: 'Cleaning Service' });
    if (row.package_name) {
      services.push({
        name: `Package: ${row.package_name}${row.flat_size ? ` (${row.flat_size} bed)` : ''}`,
      });
    }
    if (row.frequency && row.frequency !== 'once') {
      services.push({ name: `Plan: ${row.frequency}` });
    }
    if (row.note?.trim()) {
      services.push({ name: `Note: ${row.note.trim().slice(0, 90)}` });
    }
    const bDate = (row.created_at || '').slice(0, 10) || todayDhakaStr();
    const total = typeof row.estimated_total === 'number' && row.estimated_total > 0 ? row.estimated_total : null;
    await downloadInvoicePdf({
      invoiceNo: `GC-${row.reference_code}`,
      bookingDate: bDate,
      serviceDate: row.visit_date || bDate,
      customerName: row.name,
      customerPhone: row.phone,
      customerAddress: [row.address, row.area].filter(Boolean).join(', '),
      services,
      subtotal: row.base_amount ?? total,
      discount: row.discount_amount || 0,
      discountLabel: row.promo_code || '',
      total,
    });
    toast(`Invoice PDF downloaded for ${fmtOrderRef(row.reference_code)}.`);
    return;
  }

  if (btn.dataset.action === 'hold' && kind === 'bookings') {
    if (item.dataset.key) state.openKeys.add(item.dataset.key);
    const res = await fetch(`/api/admin/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ status: 'on_hold' }),
    });
    if (res.ok) {
      toast('Order placed on hold.');
      await loadOverview();
    } else {
      toast('Could not hold order.', true);
    }
    return;
  }

  if (btn.dataset.action === 'resume' && kind === 'bookings') {
    if (item.dataset.key) state.openKeys.add(item.dataset.key);
    const res = await fetch(`/api/admin/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ status: 'confirmed' }),
    });
    if (res.ok) {
      toast('Order resumed (confirmed).');
      await loadOverview();
    } else {
      toast('Could not resume order.', true);
    }
    return;
  }

  if (btn.dataset.action === 'cancel' && kind === 'bookings') {
    if (!confirm('Cancel this order?')) return;
    if (item.dataset.key) state.openKeys.add(item.dataset.key);
    const res = await fetch(`/api/admin/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ status: 'cancelled' }),
    });
    if (res.ok) {
      toast('Order cancelled.');
      await loadOverview();
    } else {
      toast('Could not cancel order.', true);
    }
    return;
  }

  if (btn.dataset.action === 'save-note') {
    const noteEl = item.querySelector<HTMLInputElement>('input[data-action="note"]');
    const res = await fetch(`/api/admin/${kind}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ admin_note: noteEl?.value || '' }),
    });
    if (res.ok) toast('Note saved.');
    else toast('Could not save note.', true);
  } else if (btn.dataset.action === 'delete') {
    if (!confirm('Delete this record permanently?')) return;
    if (item.dataset.key) state.openKeys.delete(item.dataset.key);
    const res = await fetch(`/api/admin/${kind}/${id}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    });
    if (res.ok) {
      toast('Record deleted.');
      await loadOverview();
    } else {
      toast('Could not delete record.', true);
    }
  }
});

viewRoot?.addEventListener('submit', async (e) => {
  const form = e.target as HTMLFormElement;
  if (!form || form.id !== 'gbp-rating-form') return;
  e.preventDefault();
  const ratingEl = form.querySelector<HTMLInputElement>('#gbp-in-rating');
  const countEl = form.querySelector<HTMLInputElement>('#gbp-in-count');
  const saveBtn = form.querySelector<HTMLButtonElement>('#gbp-save-btn');
  const rating = Number(ratingEl?.value);
  const countRaw = countEl?.value.trim() ?? '';
  const count = countRaw === '' ? null : Math.max(0, Math.round(Number(countRaw)));

  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    toast('Rating must be between 1.0 and 5.0.', true);
    return;
  }
  if (count !== null && !Number.isFinite(count)) {
    toast('Please enter a valid review count.', true);
    return;
  }

  if (saveBtn) saveBtn.disabled = true;
  try {
    const res = await fetch('/api/admin/google-rating', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ rating, count }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      rating?: number | null;
      count?: number | null;
      message?: string;
    };
    if (!res.ok || !data.ok) {
      toast(data.message || 'Could not save Google Rating.', true);
      return;
    }
    state.gbpRating = typeof data.rating === 'number' ? data.rating : null;
    state.gbpCount = typeof data.count === 'number' ? data.count : null;
    render();
    toast('Google Rating updated on homepage!');
  } catch {
    toast('Could not save Google Rating.', true);
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
});

// ===== Create / Edit Order Modal =====
const orderModal = document.getElementById('order-modal') as HTMLDialogElement | null;
const orderModalForm = document.getElementById('order-modal-form') as HTMLFormElement | null;
const omTitle = document.getElementById('order-modal-title');
const omSub = document.getElementById('order-modal-sub');
const omSave = document.getElementById('order-modal-save') as HTMLButtonElement | null;
const omError = document.getElementById('om-error');

function todayDhakaStr(): string {
  return new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
}

function setField(id: string, val: string) {
  const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
  if (el) el.value = val;
}

function ensureSelectOption(id: string, value: string) {
  const sel = document.getElementById(id) as HTMLSelectElement | null;
  if (!sel || !value) return;
  const exists = Array.from(sel.options).some((opt) => opt.value === value);
  if (!exists) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = value;
    sel.appendChild(opt);
  }
  sel.value = value;
}

function openOrderModal(booking: BookingRow | null) {
  if (!orderModal || !orderModalForm) return;
  if (omError) omError.hidden = true;
  orderModalForm.reset();

  if (booking) {
    if (omTitle) omTitle.textContent = `Edit ${fmtOrderRef(booking.reference_code)}`;
    if (omSub) omSub.textContent = 'Customize any order detail and save changes.';
    if (omSave) omSave.textContent = 'Save Changes';
    setField('om-id', String(booking.id));
    setField('om-name', booking.name);
    setField('om-phone', booking.phone);
    ensureSelectOption('om-service', booking.service);
    setField('om-area', booking.area);
    setField('om-status', booking.status);
    setField('om-address', booking.address);
    setField('om-date', booking.visit_date);
    ensureSelectOption('om-slot', booking.time_slot);
    setField('om-frequency', booking.frequency || 'once');
    setField('om-size', booking.flat_size || '');
    setField('om-package', booking.package_name || '');
    setField('om-total', booking.estimated_total !== null && booking.estimated_total !== undefined ? String(booking.estimated_total) : '');
    setField('om-promo', booking.promo_code || '');
    setField('om-lang', booking.lang || 'bn');
    setField('om-note', booking.note || '');
    setField('om-admin-note', booking.admin_note || '');
  } else {
    if (omTitle) omTitle.textContent = 'Create New Order';
    if (omSub) omSub.textContent = 'Add a booking on behalf of a customer.';
    if (omSave) omSave.textContent = 'Create Order';
    setField('om-id', '');
    setField('om-status', 'confirmed');
    setField('om-date', state.overview?.today || todayDhakaStr());
    setField('om-slot', 'Morning');
    setField('om-frequency', 'once');
    setField('om-lang', 'bn');
  }
  orderModal.showModal();
}

function closeOrderModal() {
  orderModal?.close();
}

document.getElementById('order-modal-close')?.addEventListener('click', closeOrderModal);
document.getElementById('order-modal-cancel')?.addEventListener('click', closeOrderModal);
orderModal?.addEventListener('click', (e) => {
  if (e.target === orderModal) closeOrderModal();
});

orderModalForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (omError) omError.hidden = true;
  const fd = new FormData(orderModalForm);
  const editId = String(fd.get('id') || '').trim();
  const rawTotal = String(fd.get('estimated_total') || '').trim();

  const payload = {
    name: String(fd.get('name') || '').trim(),
    phone: String(fd.get('phone') || '').trim(),
    service: String(fd.get('service') || '').trim(),
    area: String(fd.get('area') || '').trim(),
    status: String(fd.get('status') || 'confirmed'),
    address: String(fd.get('address') || '').trim(),
    visit_date: String(fd.get('visit_date') || '').trim(),
    time_slot: String(fd.get('time_slot') || 'Morning'),
    frequency: String(fd.get('frequency') || 'once'),
    flat_size: String(fd.get('flat_size') || ''),
    package_name: String(fd.get('package_name') || ''),
    estimated_total: rawTotal === '' ? null : Number(rawTotal),
    promo_code: String(fd.get('promo_code') || '').trim(),
    lang: String(fd.get('lang') || 'bn'),
    note: String(fd.get('note') || '').trim(),
    admin_note: String(fd.get('admin_note') || '').trim(),
  };

  if (payload.name.length < 2 || !payload.phone || !payload.service || !payload.area || payload.address.length < 3 || !payload.visit_date) {
    if (omError) {
      omError.hidden = false;
      omError.textContent = 'Please fill in Customer Name, Mobile, Service, Area, Address, and Visit Date.';
    }
    return;
  }

  if (omSave) omSave.disabled = true;
  try {
    const url = editId ? `/api/admin/bookings/${editId}` : '/api/admin/bookings';
    const method = editId ? 'PATCH' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { ok: boolean; message?: string; referenceCode?: string };
    if (!res.ok || !data.ok) {
      if (omError) {
        omError.hidden = false;
        omError.textContent = data.message || 'Could not save order. Please check all fields.';
      }
      return;
    }
    closeOrderModal();
    if (editId) {
      state.openKeys.add(`booking:${editId}`);
      toast('Order updated successfully.');
    } else {
      toast(`New Order #${data.referenceCode || ''} created!`);
      state.view = 'orders';
    }
    await loadOverview();
  } catch {
    if (omError) {
      omError.hidden = false;
      omError.textContent = 'Network error. Please try again.';
    }
  } finally {
    if (omSave) omSave.disabled = false;
  }
});

// Auth handlers
loginForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const pwEl = loginForm.querySelector<HTMLInputElement>('input[name="password"]');
  const btn = loginForm.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (loginError) loginError.hidden = true;
  if (btn) btn.disabled = true;

  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ password: pwEl?.value || '' }),
    });
    const data = (await res.json()) as { ok: boolean; message?: string };
    if (!res.ok || !data.ok) {
      if (loginError) {
        loginError.hidden = false;
        loginError.textContent = data.message || 'Incorrect password.';
      }
      return;
    }
    if (pwEl) pwEl.value = '';
    await loadOverview(true);
  } catch {
    if (loginError) {
      loginError.hidden = false;
      loginError.textContent = 'Network error. Please try again.';
    }
  } finally {
    if (btn) btn.disabled = false;
  }
});

document.querySelector('#admin-logout')?.addEventListener('click', async () => {
  await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin' });
  state.openKeys.clear();
  state.overview = null;
  state.analytics = null;
  setLoggedIn(false);
  toast('Signed out.');
});

document.querySelector('#admin-refresh')?.addEventListener('click', async () => {
  await loadOverview(true);
  toast('Refreshed.');
});

// Safe CSV export (prevents spreadsheet formula injection)
function csvCell(val: unknown): string {
  let s = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

document.querySelector('#admin-export')?.addEventListener('click', () => {
  const ov = state.overview;
  if (!ov) return;
  const exportKind = state.view === 'inquiries' ? 'inquiries' : state.view === 'customers' ? 'customers' : 'bookings';
  let lines: string[] = [];
  if (exportKind === 'bookings') {
    lines.push(['OrderID', 'Status', 'Name', 'Phone', 'Service', 'Package', 'Size', 'Frequency', 'Area', 'Address', 'Date', 'Slot', 'Promo', 'EstimatedTotal', 'CustomerNote', 'AdminNote', 'CreatedAt'].join(','));
    for (const b of ov.bookings) {
      lines.push([b.reference_code, b.status, b.name, b.phone, b.service, b.package_name, b.flat_size, b.frequency, b.area, b.address, b.visit_date, b.time_slot, b.promo_code, b.estimated_total, b.note, b.admin_note, b.created_at].map(csvCell).join(','));
    }
  } else if (exportKind === 'inquiries') {
    lines.push(['Ref', 'Kind', 'Status', 'Name', 'Phone', 'Detail', 'Message', 'SourcePath', 'AdminNote', 'CreatedAt'].join(','));
    for (const i of ov.inquiries) {
      lines.push([i.reference_code, i.kind, i.status, i.name, i.phone, i.detail, i.message, i.source_path, i.admin_note, i.created_at].map(csvCell).join(','));
    }
  } else {
    lines.push(['Name', 'Phone', 'Area', 'TotalOrders', 'ActiveOrders', 'CompletedOrders', 'LifetimeValue', 'CompletedValue', 'LastOrder'].join(','));
    for (const c of ov.customers) {
      lines.push([c.name, c.phone, c.area, c.totalOrders, c.activeOrders, c.completedOrders, c.lifetimeValue, c.completedValue, c.lastOrderDate].map(csvCell).join(','));
    }
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `greenclean-${exportKind}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast(`Exported ${exportKind} CSV.`);
});

// Mobile compact header & overflow menu
const moreBtn = document.getElementById('admin-more-btn') as HTMLButtonElement | null;
const moreMenu = document.getElementById('admin-more-menu');
const closeMoreMenu = () => {
  if (!moreBtn || !moreMenu) return;
  moreMenu.hidden = true;
  moreBtn.setAttribute('aria-expanded', 'false');
};
moreBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!moreMenu) return;
  const open = moreMenu.hidden;
  moreMenu.hidden = !open;
  moreBtn.setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (e) => {
  if (!moreMenu || moreMenu.hidden) return;
  if (!(e.target as HTMLElement).closest('.admin-more-wrap')) closeMoreMenu();
});
document.getElementById('admin-refresh-m')?.addEventListener('click', async () => {
  await loadOverview(true);
  toast('Refreshed.');
});
document.getElementById('admin-export-m')?.addEventListener('click', () => {
  closeMoreMenu();
  document.getElementById('admin-export')?.click();
});
document.getElementById('admin-logout-m')?.addEventListener('click', () => {
  closeMoreMenu();
  document.getElementById('admin-logout')?.click();
});

// Boot
loadOverview(false);
