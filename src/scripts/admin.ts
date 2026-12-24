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

const state = {
  tab: 'bookings' as 'bookings' | 'inquiries',
  bookings: [] as BookingRow[],
  inquiries: [] as InquiryRow[],
  stats: null as Stats | null,
};

const loadingEl = document.querySelector<HTMLElement>('#admin-loading');
const loginSection = document.querySelector<HTMLElement>('#admin-login-section');
const dashSection = document.querySelector<HTMLElement>('#admin-dashboard-section');
const loginForm = document.querySelector<HTMLFormElement>('#admin-login-form');
const loginError = document.querySelector<HTMLElement>('#admin-login-error');
const headerActions = document.querySelector<HTMLElement>('#admin-header-actions');
const tableBody = document.querySelector<HTMLElement>('#admin-table-wrap');
const searchInput = document.querySelector<HTMLInputElement>('#admin-search');
const statusFilter = document.querySelector<HTMLSelectElement>('#admin-status-filter');
const tabBookings = document.querySelector<HTMLButtonElement>('#tab-bookings');
const tabInquiries = document.querySelector<HTMLButtonElement>('#tab-inquiries');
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
  if (!yes && tableBody) tableBody.innerHTML = '';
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

function renderBookings() {
  if (!tableBody) return;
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
    tableBody.innerHTML = `<div class="admin-empty">No bookings match your current filter.</div>`;
    return;
  }

  const statuses = ['pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled'];
  tableBody.innerHTML = `
    <table class="admin-table">
      <thead>
        <tr>
          <th>Ref / Created</th>
          <th>Customer</th>
          <th>Service &amp; Address</th>
          <th>Schedule</th>
          <th>Estimate</th>
          <th>Status &amp; Note</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (b) => `
          <tr data-kind="booking" data-id="${b.id}">
            <td data-label="Booking Ref">
              <span class="cell-ref">${esc(b.reference_code)}</span>
              <span class="cell-muted">${esc(formatDate(b.created_at))}</span>
              <span class="cell-muted">${b.lang === 'bn' ? 'Bangla' : 'English'}</span>
            </td>
            <td data-label="Customer">
              <strong>${esc(b.name)}</strong>
              <span class="cell-muted">${esc(b.phone)}</span>
              <div class="cell-actions">
                <a class="chip-link" href="tel:${esc(b.phone)}">Call</a>
                <a class="chip-link wa" href="https://wa.me/${waPhone(b.phone)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
              </div>
            </td>
            <td data-label="Service & Address">
              <strong>${esc(b.service)}</strong>
              ${b.package_name ? `<span class="cell-muted">Pkg: ${esc(b.package_name)}${b.flat_size ? ` · Size ${esc(b.flat_size)}` : ''} · ${esc(b.frequency)}</span>` : `<span class="cell-muted">${esc(b.frequency)}</span>`}
              <span class="cell-muted"><strong>${esc(b.area)}</strong> — ${esc(b.address)}</span>
              ${b.note ? `<span class="cell-muted">Note: ${esc(b.note)}</span>` : ''}
            </td>
            <td data-label="Schedule" style="white-space:nowrap">
              <strong>${esc(b.visit_date)}</strong>
              <span class="cell-muted">${esc(b.time_slot)}</span>
            </td>
            <td data-label="Estimate" style="white-space:nowrap">
              <strong>${esc(bdt(b.estimated_total))}</strong>
              ${b.promo_code ? `<span class="cell-muted">${esc(b.promo_code)} (−${esc(bdt(b.discount_amount))})</span>` : ''}
            </td>
            <td data-label="Status & Note">
              <select class="status-select" data-action="status" aria-label="Status for ${esc(b.reference_code)}">
                ${statuses.map((s) => `<option value="${s}"${b.status === s ? ' selected' : ''}>${s.replace('_', ' ')}</option>`).join('')}
              </select>
              <input class="admin-note-input" data-action="note" placeholder="Internal note..." value="${esc(b.admin_note || '')}" />
              <div class="cell-actions">
                <button type="button" class="chip-link" data-action="save-note">Save note</button>
                <button type="button" class="chip-link del" data-action="delete">Delete</button>
              </div>
            </td>
          </tr>`,
          )
          .join('')}
      </tbody>
    </table>
  `;
}

function renderInquiries() {
  if (!tableBody) return;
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
    tableBody.innerHTML = `<div class="admin-empty">No inquiries match your current filter.</div>`;
    return;
  }

  const statuses = ['new', 'contacted', 'closed'];
  tableBody.innerHTML = `
    <table class="admin-table">
      <thead>
        <tr>
          <th>Ref / Type</th>
          <th>Sender</th>
          <th>Details &amp; Message</th>
          <th>Source</th>
          <th>Status &amp; Note</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (i) => `
          <tr data-kind="inquiry" data-id="${i.id}">
            <td data-label="Ref / Type">
              <span class="cell-ref">${esc(i.reference_code)}</span><br />
              <span class="kind-badge" data-kind="${esc(i.kind)}">${esc(i.kind)}</span>
              <span class="cell-muted">${esc(formatDate(i.created_at))}</span>
            </td>
            <td data-label="Sender">
              <strong>${esc(i.name)}</strong>
              <span class="cell-muted">${esc(i.phone)}</span>
              <div class="cell-actions">
                <a class="chip-link" href="tel:${esc(i.phone)}">Call</a>
                <a class="chip-link wa" href="https://wa.me/${waPhone(i.phone)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
              </div>
            </td>
            <td data-label="Details & Message">
              ${i.detail ? `<strong>${esc(i.detail)}</strong>` : ''}
              ${i.message ? `<span class="cell-muted" style="color:var(--ink)">${esc(i.message)}</span>` : '<span class="cell-muted">—</span>'}
            </td>
            <td data-label="Source">
              <span class="cell-muted">${esc(i.source_path || '/')}</span>
              <span class="cell-muted">${i.lang === 'bn' ? 'Bangla' : 'English'}</span>
            </td>
            <td data-label="Status & Note">
              <select class="status-select" data-action="status" aria-label="Status for ${esc(i.reference_code)}">
                ${statuses.map((s) => `<option value="${s}"${i.status === s ? ' selected' : ''}>${s}</option>`).join('')}
              </select>
              <input class="admin-note-input" data-action="note" placeholder="Internal note..." value="${esc(i.admin_note || '')}" />
              <div class="cell-actions">
                <button type="button" class="chip-link" data-action="save-note">Save note</button>
                <button type="button" class="chip-link del" data-action="delete">Delete</button>
              </div>
            </td>
          </tr>`,
          )
          .join('')}
      </tbody>
    </table>
  `;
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

// Table inline actions (status update, note save, delete)
tableBody?.addEventListener('change', async (e) => {
  const target = e.target as HTMLElement;
  if (!(target instanceof HTMLSelectElement) || target.dataset.action !== 'status') return;
  const tr = target.closest<HTMLTableRowElement>('tr[data-id]');
  if (!tr) return;
  const kind = tr.dataset.kind === 'inquiry' ? 'inquiries' : 'bookings';
  const id = tr.dataset.id;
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

tableBody?.addEventListener('click', async (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
  if (!btn) return;
  const tr = btn.closest<HTMLTableRowElement>('tr[data-id]');
  if (!tr) return;
  const kind = tr.dataset.kind === 'inquiry' ? 'inquiries' : 'bookings';
  const id = tr.dataset.id;

  if (btn.dataset.action === 'save-note') {
    const noteEl = tr.querySelector<HTMLInputElement>('input[data-action="note"]');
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
