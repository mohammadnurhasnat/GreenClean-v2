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

interface Stats {
  totalBookings: number;
  pendingBookings: number;
  activeBookings: number;
  completedBookings: number;
  estimatedRevenue: number;
  totalInquiries: number;
  newInquiries: number;
}

const ACTIVE_BOOKING_STATUSES = new Set(['pending', 'confirmed', 'assigned', 'in_progress']);

const state = {
  tab: 'bookings' as 'bookings' | 'inquiries',
  bookings: [] as BookingRow[],
  inquiries: [] as InquiryRow[],
  stats: null as Stats | null,
  openKeys: new Set<string>(),
};

const loadingEl = document.querySelector<HTMLElement>('#admin-loading');
const loginSection = document.querySelector<HTMLElement>('#admin-login-section');
const dashSection = document.querySelector<HTMLElement>('#admin-dashboard-section');
const loginForm = document.querySelector<HTMLFormElement>('#admin-login-form');
const loginError = document.querySelector<HTMLElement>('#admin-login-error');
const headerActions = document.querySelector<HTMLElement>('#admin-header-actions');
const listWrap = document.querySelector<HTMLElement>('#admin-table-wrap');
const searchInput = document.querySelector<HTMLInputElement>('#admin-search');
const statusFilter = document.querySelector<HTMLSelectElement>('#admin-status-filter');
const tabBookings = document.querySelector<HTMLButtonElement>('#tab-bookings');
const tabInquiries = document.querySelector<HTMLButtonElement>('#tab-inquiries');
const toastEl = document.querySelector<HTMLElement>('#admin-toast');

const CHEVRON_SVG = `<svg class="order-chevron" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`;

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
  if (!yes && listWrap) listWrap.innerHTML = '';
}

function populateStatusFilter() {
  if (!statusFilter) return;
  const opts =
    state.tab === 'bookings'
      ? [
          ['', 'All statuses'],
          ['pending', 'Pending'],
          ['confirmed', 'Confirmed'],
          ['assigned', 'Assigned'],
          ['in_progress', 'In progress'],
          ['completed', 'Completed'],
          ['cancelled', 'Cancelled'],
        ]
      : [
          ['', 'All statuses'],
          ['new', 'New'],
          ['contacted', 'Contacted'],
          ['closed', 'Closed'],
        ];
  statusFilter.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
}

function renderStats() {
  if (!state.stats) return;
  const map: Record<string, string> = {
    'kpi-total': String(state.stats.totalBookings),
    'kpi-pending': String(state.stats.pendingBookings),
    'kpi-active': String(state.stats.activeBookings),
    'kpi-completed': String(state.stats.completedBookings),
    'kpi-revenue': bdt(state.stats.estimatedRevenue),
    'kpi-inquiries': String(state.stats.newInquiries),
  };
  for (const [id, val] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }
  if (tabBookings) tabBookings.textContent = `Bookings (${state.stats.totalBookings})`;
  if (tabInquiries) tabInquiries.textContent = `Inquiries (${state.stats.totalInquiries})`;
}

function renderBookingItem(b: BookingRow, serial: number, isRunning: boolean): string {
  const key = `booking:${b.id}`;
  const isOpen = state.openKeys.has(key);
  const statuses = ['pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled'];
  const pkgBits = [
    b.package_name ? `Pkg: ${esc(b.package_name)}` : '',
    b.flat_size ? `Size ${esc(b.flat_size)}` : '',
    esc(b.frequency),
  ]
    .filter(Boolean)
    .join(' · ');

  return `
    <details class="order-item${isRunning ? ' is-running' : ''}" data-kind="booking" data-id="${b.id}" data-key="${key}"${isOpen ? ' open' : ''}>
      <summary>
        <span class="order-serial">#${serial}</span>
        <div class="order-summary-main">
          <div class="order-summary-top">
            <span class="order-ref">${/^\d+$/.test(b.reference_code) ? `Order #${esc(b.reference_code)}` : esc(b.reference_code)}</span>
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
            <button type="button" class="chip-link del" data-action="delete">Delete</button>
          </div>
        </div>
      </div>
    </details>`;
}

function renderBookings() {
  if (!listWrap) return;
  const q = (searchInput?.value || '').trim().toLowerCase();
  const st = statusFilter?.value || '';

  const rows = state.bookings.filter((b) => {
    if (st && b.status !== st) return false;
    if (!q) return true;
    return [b.reference_code, b.name, b.phone, b.service, b.area, b.address]
      .filter(Boolean)
      .some((x) => String(x).toLowerCase().includes(q));
  });

  if (rows.length === 0) {
    listWrap.innerHTML = `<div class="admin-empty">No bookings match your current filter.</div>`;
    return;
  }

  const running = rows.filter((b) => ACTIVE_BOOKING_STATUSES.has(b.status));
  const finished = rows.filter((b) => !ACTIVE_BOOKING_STATUSES.has(b.status));

  const sections: string[] = [];
  if (running.length > 0) {
    sections.push(`<h2 class="order-group-head running"><span>Running Orders</span><span>${running.length}</span></h2>`);
    sections.push(`<div class="order-list">${running.map((b, i) => renderBookingItem(b, i + 1, true)).join('')}</div>`);
  }
  if (finished.length > 0) {
    sections.push(`<h2 class="order-group-head"><span>Completed / Cancelled</span><span>${finished.length}</span></h2>`);
    sections.push(`<div class="order-list">${finished.map((b, i) => renderBookingItem(b, i + 1, false)).join('')}</div>`);
  }
  listWrap.innerHTML = sections.join('');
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

function renderInquiries() {
  if (!listWrap) return;
  const q = (searchInput?.value || '').trim().toLowerCase();
  const st = statusFilter?.value || '';

  const rows = state.inquiries.filter((i) => {
    if (st && i.status !== st) return false;
    if (!q) return true;
    return [i.reference_code, i.kind, i.name, i.phone, i.detail, i.message]
      .filter(Boolean)
      .some((x) => String(x).toLowerCase().includes(q));
  });

  if (rows.length === 0) {
    listWrap.innerHTML = `<div class="admin-empty">No inquiries match your current filter.</div>`;
    return;
  }

  const fresh = rows.filter((i) => i.status === 'new');
  const handled = rows.filter((i) => i.status !== 'new');

  const sections: string[] = [];
  if (fresh.length > 0) {
    sections.push(`<h2 class="order-group-head running"><span>New Inquiries</span><span>${fresh.length}</span></h2>`);
    sections.push(`<div class="order-list">${fresh.map((i, idx) => renderInquiryItem(i, idx + 1, true)).join('')}</div>`);
  }
  if (handled.length > 0) {
    sections.push(`<h2 class="order-group-head"><span>Contacted / Closed</span><span>${handled.length}</span></h2>`);
    sections.push(`<div class="order-list">${handled.map((i, idx) => renderInquiryItem(i, idx + 1, false)).join('')}</div>`);
  }
  listWrap.innerHTML = sections.join('');
}

function renderActiveTab() {
  if (state.tab === 'bookings') renderBookings();
  else renderInquiries();
}

async function loadOverview() {
  try {
    const res = await fetch('/api/admin/overview', { credentials: 'same-origin' });
    if (res.status === 401) {
      setLoggedIn(false);
      return;
    }
    const data = (await res.json()) as {
      ok: boolean;
      error?: string;
      stats: Stats;
      bookings: BookingRow[];
      inquiries: InquiryRow[];
    };
    if (!res.ok || !data.ok) {
      if (res.status === 503 && loginError) {
        loginError.hidden = false;
        loginError.textContent = 'Admin password is not configured on the server yet.';
      }
      setLoggedIn(false);
      return;
    }
    state.stats = data.stats;
    state.bookings = data.bookings;
    state.inquiries = data.inquiries;
    setLoggedIn(true);
    renderStats();
    populateStatusFilter();
    renderActiveTab();
  } catch {
    toast('Failed to load dashboard data.', true);
  }
}

// Track open/closed accordion items across re-renders
listWrap?.addEventListener(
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

// Login handler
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
    await loadOverview();
  } catch {
    if (loginError) {
      loginError.hidden = false;
      loginError.textContent = 'Network error. Please try again.';
    }
  } finally {
    if (btn) btn.disabled = false;
  }
});

// Logout handler
document.querySelector('#admin-logout')?.addEventListener('click', async () => {
  await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin' });
  state.openKeys.clear();
  setLoggedIn(false);
  toast('Signed out.');
});

// Refresh handler
document.querySelector('#admin-refresh')?.addEventListener('click', async () => {
  await loadOverview();
  toast('Refreshed.');
});

// Tabs
tabBookings?.addEventListener('click', () => {
  state.tab = 'bookings';
  tabBookings.setAttribute('aria-selected', 'true');
  tabInquiries?.setAttribute('aria-selected', 'false');
  populateStatusFilter();
  renderActiveTab();
});

tabInquiries?.addEventListener('click', () => {
  state.tab = 'inquiries';
  tabInquiries.setAttribute('aria-selected', 'true');
  tabBookings?.setAttribute('aria-selected', 'false');
  populateStatusFilter();
  renderActiveTab();
});

searchInput?.addEventListener('input', renderActiveTab);
statusFilter?.addEventListener('change', renderActiveTab);

// Inline status update
listWrap?.addEventListener('change', async (e) => {
  const target = e.target as HTMLElement;
  if (!(target instanceof HTMLSelectElement) || target.dataset.action !== 'status') return;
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
});

// Inline save note & delete
listWrap?.addEventListener('click', async (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
  if (!btn) return;
  const item = btn.closest<HTMLElement>('details.order-item[data-id]');
  if (!item) return;
  const kind = item.dataset.kind === 'inquiry' ? 'inquiries' : 'bookings';
  const id = item.dataset.id;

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

// Safe CSV export (prevents spreadsheet formula injection)
function csvCell(val: unknown): string {
  let s = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

document.querySelector('#admin-export')?.addEventListener('click', () => {
  const isBookings = state.tab === 'bookings';
  const headers = isBookings
    ? ['Reference', 'Status', 'Name', 'Phone', 'Service', 'Package', 'Size', 'Frequency', 'Area', 'Address', 'Date', 'Slot', 'Promo', 'EstimatedTotal', 'CustomerNote', 'AdminNote', 'CreatedAt']
    : ['Reference', 'Kind', 'Status', 'Name', 'Phone', 'Detail', 'Message', 'SourcePath', 'AdminNote', 'CreatedAt'];
  const lines = [headers.join(',')];
  if (isBookings) {
    for (const b of state.bookings) {
      lines.push(
        [b.reference_code, b.status, b.name, b.phone, b.service, b.package_name, b.flat_size, b.frequency, b.area, b.address, b.visit_date, b.time_slot, b.promo_code, b.estimated_total, b.note, b.admin_note, b.created_at]
          .map(csvCell)
          .join(','),
      );
    }
  } else {
    for (const i of state.inquiries) {
      lines.push(
        [i.reference_code, i.kind, i.status, i.name, i.phone, i.detail, i.message, i.source_path, i.admin_note, i.created_at]
          .map(csvCell)
          .join(','),
      );
    }
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `greenclean-${state.tab}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast(`Exported ${state.tab} CSV.`);
});

// Boot
loadOverview();
