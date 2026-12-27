import {
  FLAT_SIZES,
  PACKAGES,
  calculateBookingQuote,
  calculateOfficeEstimate,
  formatBdt,
  type FlatSize,
  type OfficeFreq,
  type PackageId,
} from '../config/pricing';
import { initTracker } from './tracker';
import { downloadInvoicePdf, type InvoiceData } from './invoice';

declare global {
  interface Window {
    __gcTrack?: (type: 'pageview' | 'click' | 'scroll' | 'exit' | 'form_start' | 'booking_submit' | 'track_search', label?: string) => void;
    turnstile?: {
      render: (
        container: HTMLElement | string,
        options: {
          sitekey: string;
          action?: string;
          theme?: 'light' | 'dark' | 'auto';
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      getResponse: (widgetId?: string) => string | undefined;
    };
  }
}

const lang: 'en' | 'bn' = document.body.dataset.lang === 'bn' ? 'bn' : 'en';
const sitekey = document.body.dataset.turnstileSitekey || '1x00000000000000000000AA';
initTracker();

// ===== 1. Mobile Animated Hamburger Menu =====
const menuBtn = document.querySelector<HTMLButtonElement>('#menu');
const menuCloseBtn = document.querySelector<HTMLButtonElement>('#menu-close');
const navEl = document.querySelector<HTMLElement>('#nav');
const menuRipple = document.querySelector<HTMLElement>('#menuRipple');
if (menuBtn && navEl) {
  let transitionTimer: number | undefined;
  const triggerRipple = (isOpen: boolean) => {
    if (!menuRipple) return;
    menuRipple.classList.remove('animate-open', 'animate-close');
    void menuRipple.offsetWidth;
    menuRipple.classList.add(isOpen ? 'animate-open' : 'animate-close');
  };
  const setMenuState = (isOpen: boolean) => {
    document.documentElement.classList.add('is-transitioning');
    window.clearTimeout(transitionTimer);
    triggerRipple(isOpen);
    navEl.classList.toggle('open', isOpen);
    menuBtn.setAttribute('aria-expanded', String(isOpen));
    document.documentElement.classList.toggle('menu-open', isOpen);
    transitionTimer = window.setTimeout(() => {
      document.documentElement.classList.remove('is-transitioning');
    }, 720);
  };
  menuBtn.addEventListener('click', () => setMenuState(true));
  menuCloseBtn?.addEventListener('click', () => {
    setMenuState(false);
    menuBtn.focus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && navEl.classList.contains('open')) {
      setMenuState(false);
      menuBtn.focus();
    }
  });
  navEl.querySelectorAll('a').forEach((a) =>
    a.addEventListener('click', () => setMenuState(false)),
  );
}

// ===== 2. Home Price Finder Chips =====
document.querySelectorAll<HTMLButtonElement>('[data-size]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const root = btn.closest('[data-finder]');
    if (!root) return;
    const size = btn.dataset.size;
    root.querySelectorAll<HTMLButtonElement>('[data-size]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b === btn));
    });
    root.querySelectorAll<HTMLElement>('[data-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== size;
    });
  });
});

// ===== 3. Service / Area Search Helper =====
document.addEventListener('input', (e) => {
  const q = e.target as HTMLInputElement | null;
  if (!q || q.id !== 'service-search') return;
  const sel = q.parentNode?.querySelector<HTMLSelectElement>('select');
  if (!sel) return;
  const t = q.value.trim().toLowerCase();
  let firstMatch: HTMLOptionElement | null = null;
  for (const opt of Array.from(sel.options)) {
    const hay = `${opt.dataset.k || ''} ${opt.textContent || ''}`.toLowerCase();
    const hit = !t || !opt.value || hay.includes(t);
    opt.hidden = !hit;
    if (hit && opt.value && !firstMatch) firstMatch = opt;
  }
  if (t && firstMatch) sel.value = firstMatch.value;
});

// ===== 4. 404 Replug Animation =====
const replug = document.querySelector<HTMLAnchorElement>('#replug');
const unplugSec = document.querySelector<HTMLElement>('.unplug');
if (replug && unplugSec) {
  replug.addEventListener('click', (e) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    unplugSec.classList.add('plugged');
    setTimeout(() => {
      location.href = replug.getAttribute('href') || '/';
    }, 520);
  });
}

// ===== 5. Explicit Cloudflare Turnstile Manager =====
const widgetIds = new WeakMap<HTMLFormElement, string>();

function mountTurnstile(form: HTMLFormElement, action: string) {
  const slot = form.querySelector<HTMLElement>('.turnstile-slot');
  if (!slot || widgetIds.has(form)) return;
  const tryRender = () => {
    if (!window.turnstile || widgetIds.has(form)) return false;
    const id = window.turnstile.render(slot, {
      sitekey,
      action,
      theme: 'light',
    });
    widgetIds.set(form, id);
    return true;
  };
  if (!tryRender()) {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts++;
      if (tryRender() || attempts >= 25) clearInterval(timer);
    }, 250);
  }
}

function getTurnstileToken(form: HTMLFormElement): string {
  const id = widgetIds.get(form);
  if (id && window.turnstile) {
    return window.turnstile.getResponse(id) || '';
  }
  const hidden = form.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]');
  return hidden?.value || '';
}

function resetTurnstile(form: HTMLFormElement) {
  const id = widgetIds.get(form);
  if (id && window.turnstile) {
    window.turnstile.reset(id);
  }
}

function showFormBanner(
  form: HTMLFormElement,
  kind: 'good' | 'bad',
  html: string,
) {
  let box = form.querySelector<HTMLElement>('.form-feedback');
  if (!box) {
    box = document.createElement('div');
    box.className = 'form-feedback note';
    form.appendChild(box);
  }
  box.className = `form-feedback note ${kind}`;
  box.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
  box.setAttribute('aria-live', kind === 'bad' ? 'assertive' : 'polite');
  box.innerHTML = html;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ===== 6. Booking Form (/book & /bn/book) =====
const bookingForm = document.querySelector<HTMLFormElement>('form#booking');
if (bookingForm) {
  mountTurnstile(bookingForm, 'booking');

  // Set dynamic min/max dates (Dhaka time UTC+6, today to +60 days)
  const dateInput = bookingForm.querySelector<HTMLInputElement>('input[name="date"]');
  if (dateInput) {
    const nowDhaka = new Date(Date.now() + 6 * 3600 * 1000);
    const minDate = nowDhaka.toISOString().slice(0, 10);
    const maxDate = new Date(nowDhaka.getTime() + 60 * 86400 * 1000).toISOString().slice(0, 10);
    dateInput.min = minDate;
    dateInput.max = maxDate;
    if (!dateInput.value || dateInput.value < minDate) dateInput.value = minDate;
  }

  const serviceSel = bookingForm.querySelector<HTMLSelectElement>('select[name="service"]');
  const areaSel = bookingForm.querySelector<HTMLSelectElement>('select[name="area"]');
  const sizeSel = bookingForm.querySelector<HTMLSelectElement>('select[name="size"]');
  const pkgSel = bookingForm.querySelector<HTMLSelectElement>('select[name="package"]');
  const freqSel = bookingForm.querySelector<HTMLSelectElement>('select[name="frequency"]');
  const freqHidden = bookingForm.querySelector<HTMLInputElement>('input[name="frequency"]');
  const promoInput = bookingForm.querySelector<HTMLInputElement>('input[name="promo"]');
  const quoteBox = bookingForm.querySelector<HTMLElement>('#quote-summary');

  const params = new URLSearchParams(location.search);
  const qService = params.get('service');
  const qArea = params.get('area');
  const qSize = params.get('size');
  const qPkg = params.get('package');
  const qPromo = params.get('promo');
  const qFreq = params.get('frequency');
  const qSqft = params.get('sqft');

  if (qArea && areaSel) areaSel.value = qArea;
  if (qSize && sizeSel && FLAT_SIZES[qSize as FlatSize]) sizeSel.value = qSize;
  if (qPkg && pkgSel && PACKAGES[qPkg as PackageId]) {
    pkgSel.value = qPkg;
    if (serviceSel && !qService) {
      serviceSel.value = PACKAGES[qPkg as PackageId].defaultService;
    }
  }
  if (qService && serviceSel) serviceSel.value = qService;
  if (qPromo && promoInput) promoInput.value = qPromo.toUpperCase();
  if (qFreq && (qFreq === 'once' || qFreq === 'weekly' || qFreq === 'monthly')) {
    if (freqSel) freqSel.value = qFreq;
    if (freqHidden) freqHidden.value = qFreq;
  }
  if (qSqft) {
    const sqftNum = Math.max(0, Math.round(Number(qSqft) || 0));
    const noteEl = bookingForm.querySelector<HTMLTextAreaElement>('textarea[name="note"]');
    if (sqftNum > 0 && noteEl && !noteEl.value.trim()) {
      const est = sqftNum * 4;
      noteEl.value = `Area: ${sqftNum.toLocaleString('en-IN')} sq ft (est. ৳${est.toLocaleString('en-IN')} @ ৳4/sq ft)`;
    }
  }

  const msCount = bookingForm.querySelector<HTMLElement>('[data-ms-count]');
  const msSelected = bookingForm.querySelector<HTMLElement>('[data-ms-selected]');
  const syncMultiServices = () => {
    const checked = Array.from(
      bookingForm.querySelectorAll<HTMLInputElement>('input[name="extra_services"]:checked'),
    );
    if (msCount) {
      msCount.textContent = String(checked.length);
      msCount.hidden = checked.length === 0;
    }
    if (msSelected) {
      msSelected.hidden = checked.length === 0;
      msSelected.innerHTML = checked
        .map((c) => {
          const lbl = (c.dataset.label || c.value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          const val = c.value.replace(/"/g, '&quot;');
          return `<span class="ms-pill">${lbl} <button type="button" data-ms-remove="${val}" aria-label="Remove">×</button></span>`;
        })
        .join('');
    }
  };
  bookingForm.addEventListener('change', (ev) => {
    const t = ev.target as HTMLInputElement | null;
    if (t?.name === 'extra_services') syncMultiServices();
  });
  msSelected?.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-ms-remove]');
    if (!btn) return;
    const val = btn.dataset.msRemove;
    const cb = bookingForm.querySelector<HTMLInputElement>(
      `input[name="extra_services"][value="${CSS.escape(val || '')}"]`,
    );
    if (cb) {
      cb.checked = false;
      syncMultiServices();
    }
  });
  bookingForm.addEventListener('reset', () => {
    window.setTimeout(syncMultiServices, 0);
  });

  const updateQuote = () => {
    if (!quoteBox) return;
    const freqVal = freqSel?.value || freqHidden?.value || 'once';
    const quote = calculateBookingQuote({
      service: serviceSel?.value,
      size: sizeSel?.value,
      pkg: pkgSel?.value,
      frequency: freqVal,
      promo: promoInput?.value,
    });

    if (quote.baseAmount === null && !promoInput?.value.trim()) {
      quoteBox.hidden = true;
      return;
    }

    const lines: string[] = [];
    if (quote.baseAmount !== null) {
      const hasPkg = Boolean(sizeSel?.value && pkgSel?.value);
      const label = hasPkg
        ? lang === 'bn'
          ? 'প্যাকেজ মূল্য'
          : 'Package price'
        : lang === 'bn'
          ? 'শুরুর মূল্য'
          : 'Starting price';
      lines.push(`<div class="q-line"><span>${label}</span><span>${formatBdt(quote.baseAmount, lang)}</span></div>`);
    }
    if (quote.frequencyDiscount > 0) {
      lines.push(
        `<div class="q-line q-disc"><span>${lang === 'bn' ? 'প্ল্যান ছাড়' : 'Plan discount'}</span><span>−${formatBdt(quote.frequencyDiscount, lang)}</span></div>`,
      );
    }
    if (quote.promoDiscount > 0 && quote.promoCode) {
      lines.push(
        `<div class="q-line q-disc"><span>${lang === 'bn' ? `প্রোমো (${quote.promoCode})` : `Promo (${quote.promoCode})`}</span><span>−${formatBdt(quote.promoDiscount, lang)}</span></div>`,
      );
    } else if (quote.promoError === 'INVALID_CODE') {
      lines.push(
        `<div class="q-line" style="color:#b3261e"><span>${lang === 'bn' ? 'অবৈধ প্রোমো কোড' : 'Invalid promo code'}</span><span>—</span></div>`,
      );
    } else if (quote.promoError === 'MIN_ORDER_NOT_MET') {
      lines.push(
        `<div class="q-line" style="color:#92400e"><span>${lang === 'bn' ? 'GC10 প্রযোজ্য ৳১,৫৯৯+ অর্ডারে' : 'GC10 requires ৳1,599+ order'}</span><span>—</span></div>`,
      );
    }
    if (quote.finalAmount !== null) {
      lines.push(
        `<div class="q-line q-total"><span>${lang === 'bn' ? 'আনুমানিক মোট' : 'Estimated total'}</span><span>${formatBdt(quote.finalAmount, lang)}</span></div>`,
      );
    }
    quoteBox.innerHTML = lines.join('');
    quoteBox.hidden = lines.length === 0;
  };

  [serviceSel, sizeSel, pkgSel, freqSel, promoInput].forEach((el) => {
    el?.addEventListener('change', updateQuote);
    el?.addEventListener('input', updateQuote);
  });
  updateQuote();

  bookingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!bookingForm.reportValidity()) return;

    const btn = bookingForm.querySelector<HTMLButtonElement>('button[type="submit"], button:not([type])');
    const originalText = btn?.textContent || '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = lang === 'bn' ? 'পাঠানো হচ্ছে...' : 'Sending...';
    }

    try {
      const fd = new FormData(bookingForm);
      const payload: Record<string, unknown> = { lang };
      fd.forEach((v, k) => {
        if (k === 'extra_services') return;
        if (typeof v === 'string') payload[k] = v;
      });
      const extraChecks = Array.from(
        bookingForm.querySelectorAll<HTMLInputElement>('input[name="extra_services"]:checked'),
      );
      const extraSlugs = extraChecks.map((c) => c.value).filter(Boolean);
      const extraLabels = extraChecks
        .map((c) => c.dataset.label || c.value)
        .filter(Boolean);
      payload.extraServices = extraSlugs;
      payload['cf-turnstile-response'] = getTurnstileToken(bookingForm);

      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok: boolean;
        referenceCode?: string;
        message?: string;
        whatsappUrl?: string;
        quote?: {
          baseAmount?: number | null;
          frequencyDiscount?: number;
          promoCode?: string | null;
          promoDiscount?: number;
          estimatedTotal?: number | null;
        };
      };

      if (!res.ok || !data.ok) {
        showFormBanner(
          bookingForm,
          'bad',
          data.message ||
            (lang === 'bn'
              ? 'বুকিং পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন বা +8801577464706-এ কল করুন।'
              : 'Could not submit booking. Please try again or call +8801577464706.'),
        );
        resetTurnstile(bookingForm);
        return;
      }

      const ref = data.referenceCode || '';
      const totalAmt =
        typeof data.quote?.estimatedTotal === 'number' && data.quote.estimatedTotal > 0
          ? data.quote.estimatedTotal
          : null;
      const hasPrice = totalAmt !== null;
      const est = hasPrice
        ? `<br>${lang === 'bn' ? 'মোট মূল্য' : 'Total'}: <strong>${formatBdt(totalAmt, lang)}</strong>`
        : '';

      // Hide the static "We will call you to confirm the price and time." line under the button to prevent duplicate text
      bookingForm
        .querySelectorAll<HTMLElement>('button[type="submit"] ~ p.muted')
        .forEach((p) => {
          p.hidden = true;
        });

      const followUpLine = hasPrice
        ? lang === 'bn'
          ? 'আমরা শীঘ্রই কল করে সময়সূচি নিশ্চিত করব।'
          : 'We will call you shortly to confirm your time.'
        : lang === 'bn'
          ? 'দাম ও সময় নিশ্চিত করতে আমরা শীঘ্রই কল করব।'
          : 'We will call you to confirm the price and time.';

      const submittedPhone = String(payload.phone || '').trim();
      const statusQuery = submittedPhone
        ? `phone=${encodeURIComponent(submittedPhone)}`
        : `ref=${encodeURIComponent(ref)}`;
      const statusLink =
        lang === 'bn' ? `/bn/booking-status?${statusQuery}` : `/booking-status?${statusQuery}`;

      // Build human-readable serial service list (1, 2, 3...) for the PDF invoice
      const selectedServiceLabel =
        serviceSel?.selectedOptions[0]?.textContent?.trim() || String(payload.service || 'Cleaning Service');
      const invoiceServices: Array<{ name: string }> = [{ name: selectedServiceLabel }];
      for (const lbl of extraLabels) {
        if (lbl && lbl !== selectedServiceLabel) {
          invoiceServices.push({ name: lbl });
        }
      }
      if (payload.package) {
        const pkgLabel = PACKAGES[String(payload.package) as PackageId]?.en || String(payload.package);
        const sizeLabel = payload.size
          ? FLAT_SIZES[String(payload.size) as FlatSize]?.en || `${String(payload.size)} bed`
          : '';
        invoiceServices.push({
          name: `Package: ${pkgLabel}${sizeLabel ? ` (${sizeLabel})` : ''}`,
        });
      }
      if (payload.frequency && payload.frequency !== 'once') {
        invoiceServices.push({
          name: `Plan: ${payload.frequency === 'weekly' ? 'Weekly (10% off)' : 'Monthly (5% off)'}`,
        });
      }
      if (typeof payload.note === 'string' && payload.note.trim()) {
        invoiceServices.push({ name: `Note: ${payload.note.trim().slice(0, 90)}` });
      }

      const todayDhaka = new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
      const totalDiscount =
        (data.quote?.frequencyDiscount || 0) + (data.quote?.promoDiscount || 0);
      const discountLabels = [
        data.quote?.frequencyDiscount
          ? payload.frequency === 'weekly'
            ? 'Weekly 10%'
            : 'Monthly 5%'
          : '',
        data.quote?.promoCode ? data.quote.promoCode : '',
      ].filter(Boolean);

      const invoiceData: InvoiceData = {
        invoiceNo: ref ? `GC-${ref}` : `GC-${todayDhaka.replace(/-/g, '')}`,
        bookingDate: todayDhaka,
        serviceDate: String(payload.date || todayDhaka),
        customerName: String(payload.name || '').trim(),
        customerPhone: submittedPhone,
        customerAddress: [String(payload.address || ''), String(payload.area || '')].filter(Boolean).join(', '),
        services: invoiceServices,
        subtotal: data.quote?.baseAmount ?? totalAmt,
        discount: totalDiscount,
        discountLabel: discountLabels.join(' + '),
        total: totalAmt,
      };

      const actionButtons = [
        data.whatsappUrl
          ? `<a class="btn" href="${data.whatsappUrl}" target="_blank" rel="noopener noreferrer">${lang === 'bn' ? 'WhatsApp-এ পাঠান' : 'Send to WhatsApp'}</a>`
          : '',
        `<button type="button" class="btn inv-btn" data-download-invoice>${lang === 'bn' ? 'ইনভয়েস ডাউনলোড (PDF)' : 'Download Invoice (PDF)'}</button>`,
        `<a class="btn ghost" href="${statusLink}">${lang === 'bn' ? 'অর্ডার ট্র্যাক করুন' : 'Track order'}</a>`,
      ]
        .filter(Boolean)
        .join('');

      const successIcon = `<span class="booking-success-icon" aria-hidden="true"><svg viewBox="0 0 52 52" width="44" height="44" fill="none"><circle class="bs-circle" cx="26" cy="26" r="23" stroke="currentColor" stroke-width="3.5"/><path class="bs-check" d="M15 27l7.5 7.5L37.5 18" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;

      showFormBanner(
        bookingForm,
        'good',
        lang === 'bn'
          ? `<div class="booking-success-head">${successIcon}<div><strong>বুকিং সফল হয়েছে!</strong><br>অর্ডার আইডি: <strong>#${ref}</strong>${est}<br>${followUpLine}</div></div><p class="row booking-success-actions">${actionButtons}</p>`
          : `<div class="booking-success-head">${successIcon}<div><strong>Booking Successful!</strong><br>Order ID: <strong>#${ref}</strong>${est}<br>${followUpLine}</div></div><p class="row booking-success-actions">${actionButtons}</p>`,
      );

      const dlBtn = bookingForm.querySelector<HTMLButtonElement>('[data-download-invoice]');
      dlBtn?.addEventListener('click', async () => {
        const prevText = dlBtn.textContent;
        dlBtn.disabled = true;
        dlBtn.textContent = lang === 'bn' ? 'তৈরি হচ্ছে...' : 'Generating PDF...';
        try {
          await downloadInvoicePdf(invoiceData);
        } finally {
          dlBtn.disabled = false;
          dlBtn.textContent = prevText;
        }
      });

      window.__gcTrack?.('booking_submit', `${payload.service || 'booking'} (#${ref})`);
      bookingForm.reset();
      resetTurnstile(bookingForm);
      if (quoteBox) quoteBox.hidden = true;
    } catch {
      showFormBanner(
        bookingForm,
        'bad',
        lang === 'bn'
          ? 'নেটওয়ার্ক সমস্যা হয়েছে। অনুগ্রহ করে +8801577464706-এ কল বা WhatsApp করুন।'
          : 'Network error. Please call or WhatsApp +8801577464706.',
      );
      resetTurnstile(bookingForm);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    }
  });
}

// ===== 7. Inquiry Forms (/contact, /business quote, /careers, /sectors/*) =====
document.querySelectorAll<HTMLFormElement>('form[method="post"]:not(#booking)').forEach((form) => {
  const kindInput = form.querySelector<HTMLInputElement>('input[name="kind"]');
  const kind = kindInput?.value || 'contact';
  mountTurnstile(form, `inquiry_${kind}`);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;

    const btn = form.querySelector<HTMLButtonElement>('button[type="submit"], button:not([type])');
    const originalText = btn?.textContent || '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = lang === 'bn' ? 'পাঠানো হচ্ছে...' : 'Sending...';
    }

    try {
      const fd = new FormData(form);
      const payload: Record<string, string> = {
        lang,
        source_path: location.pathname,
      };
      fd.forEach((v, k) => {
        if (typeof v === 'string') payload[k] = v;
      });
      payload['cf-turnstile-response'] = getTurnstileToken(form);

      const res = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok: boolean;
        referenceCode?: string;
        message?: string;
        whatsappUrl?: string;
      };

      if (!res.ok || !data.ok) {
        showFormBanner(
          form,
          'bad',
          data.message ||
            (lang === 'bn'
              ? 'পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Could not send message. Please try again.'),
        );
        resetTurnstile(form);
        return;
      }

      const ref = data.referenceCode || '';
      const waBtn = data.whatsappUrl
        ? `<p class="row" style="margin:.7rem 0 0"><a class="btn" href="${data.whatsappUrl}" target="_blank" rel="noopener noreferrer">${lang === 'bn' ? 'WhatsApp-এ বার্তা পাঠান' : 'Send on WhatsApp'}</a></p>`
        : '';

      showFormBanner(
        form,
        'good',
        lang === 'bn'
          ? `<strong>ধন্যবাদ! আপনার বার্তাটি জমা হয়েছে।</strong><br>রেফারেন্স: <strong>${ref}</strong>${waBtn}`
          : `<strong>Thank you! We received your request.</strong><br>Reference: <strong>${ref}</strong>${waBtn}`,
      );
      form.reset();
      resetTurnstile(form);
    } catch {
      showFormBanner(
        form,
        'bad',
        lang === 'bn'
          ? 'নেটওয়ার্ক সমস্যা হয়েছে। অনুগ্রহ করে +8801577464706-এ কল করুন।'
          : 'Network error. Please call +8801577464706.',
      );
      resetTurnstile(form);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    }
  });
});

// ===== 8. Office Cleaning Monthly Estimate Calculator (/business & /bn/business) =====
const officeForm = document.querySelector<HTMLFormElement>('form[method="get"][data-office-calc]');
if (officeForm) {
  const renderEstimate = (params: URLSearchParams) => {
    const sqft = Number(params.get('sqft') || 0);
    if (!sqft || sqft < 100) return;

    const freq = (params.get('freq') || 'daily') as OfficeFreq;
    const rooms = Number(params.get('rooms') || 0);
    const pantry = params.get('pantry') === 'on' || params.get('pantry') === 'true';
    const glass = params.get('glass') === 'on' || params.get('glass') === 'true';

    // Sync inputs
    const sqftEl = officeForm.querySelector<HTMLInputElement>('input[name="sqft"]');
    const freqEl = officeForm.querySelector<HTMLSelectElement>('select[name="freq"]');
    const roomsEl = officeForm.querySelector<HTMLInputElement>('input[name="rooms"]');
    const pantryEl = officeForm.querySelector<HTMLInputElement>('input[name="pantry"]');
    const glassEl = officeForm.querySelector<HTMLInputElement>('input[name="glass"]');
    if (sqftEl) sqftEl.value = String(sqft);
    if (freqEl) freqEl.value = freq;
    if (roomsEl) roomsEl.value = String(rooms);
    if (pantryEl) pantryEl.checked = pantry;
    if (glassEl) glassEl.checked = glass;

    const est = calculateOfficeEstimate({ sqft, freq, rooms, pantry, glass });

    let box = officeForm.parentElement?.querySelector<HTMLElement>('.estimate-box');
    if (!box) {
      box = document.createElement('div');
      box.className = 'estimate-box';
      box.setAttribute('aria-live', 'polite');
      officeForm.after(box);
    }

    const title = lang === 'bn' ? 'আনুমানিক মাসিক খরচ' : 'Estimated monthly cost';
    const note =
      lang === 'bn'
        ? 'চূড়ান্ত মূল্য ফ্রি সাইট ভিজিটের পর ঠিক করা হবে।'
        : 'Final price is confirmed after a free site visit.';
    const freqLabels: Record<OfficeFreq, string> =
      lang === 'bn'
        ? { daily: 'প্রতিদিন', three: 'সপ্তাহে ৩ দিন', weekly: 'সপ্তাহে ১ দিন' }
        : { daily: 'Daily', three: '3 times a week', weekly: 'Weekly' };

    const items = [
      `<li>${lang === 'bn' ? 'ফ্লোর ক্লিনিং' : 'Floor cleaning'} (${sqft} sq ft, ${freqLabels[freq]}): ${formatBdt(est.breakdown.floorCost, lang)}</li>`,
    ];
    if (rooms > 0) {
      items.push(
        `<li>${lang === 'bn' ? 'ওয়াশরুম' : 'Washrooms'} (${rooms}): ${formatBdt(est.breakdown.washroomCost, lang)}</li>`,
      );
    }
    if (pantry) {
      items.push(
        `<li>${lang === 'bn' ? 'প্যান্ট্রি / কিচেনেট' : 'Pantry / kitchenette'}: ${formatBdt(est.breakdown.pantryCost, lang)}</li>`,
      );
    }
    if (glass) {
      items.push(
        `<li>${lang === 'bn' ? 'মাসিক গ্লাস ও ফ্যাসাড' : 'Monthly glass & facade'}: ${formatBdt(est.breakdown.glassCost, lang)}</li>`,
      );
    }

    box.innerHTML = `
      <strong>${title}</strong>
      <div class="est-price">${formatBdt(est.lowMonthly, lang)} – ${formatBdt(est.highMonthly, lang)}</div>
      <p class="muted" style="margin:0">${note}</p>
      <ul>${items.join('')}</ul>
    `;

    // Pre-fill adjacent quote form's detail input
    const detailInput = document.querySelector<HTMLInputElement>('form input[name="detail"]');
    if (detailInput && !detailInput.value) {
      detailInput.value = `${sqft} sq ft, ${freqLabels[freq]}, ${rooms} washrooms${pantry ? ', pantry' : ''}${glass ? ', glass' : ''}`;
    }
  };

  officeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!officeForm.reportValidity()) return;
    const fd = new FormData(officeForm);
    const params = new URLSearchParams();
    fd.forEach((v, k) => {
      if (typeof v === 'string' && v) params.set(k, v);
    });
    history.replaceState(null, '', `${location.pathname}?${params.toString()}`);
    renderEstimate(params);
  });

  if (location.search) {
    renderEstimate(new URLSearchParams(location.search));
  }
}

// ===== 9. Live Order Tracking ([data-live-tracker] on /, /bn, /booking-status, /bn/booking-status) =====
document.querySelectorAll<HTMLElement>('[data-live-tracker]').forEach((root) => {
  const form = root.querySelector<HTMLFormElement>('[data-lt-form]');
  const input = root.querySelector<HTMLInputElement>('[data-lt-input]');
  const spinner = root.querySelector<HTMLElement>('[data-lt-spinner]');
  const clearBtn = root.querySelector<HTMLButtonElement>('[data-lt-clear]');
  const resultsEl = root.querySelector<HTMLElement>('[data-lt-results]');
  if (!form || !input || !resultsEl) return;

  const trackerLang: 'en' | 'bn' = root.dataset.lang === 'bn' ? 'bn' : lang;
  const syncUrl = root.dataset.syncUrl === 'true';

  const statusLabels: Record<string, { en: string; bn: string }> = {
    pending: { en: 'Pending confirmation', bn: 'নিশ্চিতকরণের অপেক্ষায়' },
    confirmed: { en: 'Confirmed', bn: 'নিশ্চিত' },
    assigned: { en: 'Crew assigned', bn: 'টিম নির্ধারিত' },
    in_progress: { en: 'In progress', bn: 'কাজ চলছে' },
    on_hold: { en: 'On hold', bn: 'হোল্ড করা' },
    completed: { en: 'Completed', bn: 'সম্পন্ন' },
    cancelled: { en: 'Cancelled', bn: 'বাতিল' },
  };

  const toBnNum = (n: number | string) =>
    trackerLang === 'bn' ? String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]) : String(n);

  const esc = (s: string) =>
    s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c);

  const stepOrder = ['pending', 'confirmed', 'assigned', 'in_progress', 'completed'];
  const stepLabels = [
    { key: 'pending', en: 'Received', bn: 'গৃহীত' },
    { key: 'confirmed', en: 'Confirmed', bn: 'নিশ্চিত' },
    { key: 'assigned', en: 'Assigned', bn: 'টিম রেডি' },
    { key: 'in_progress', en: 'Working', bn: 'চলমান' },
  ];

  const renderProgress = (status: string) => {
    const idx = stepOrder.indexOf(status);
    if (idx < 0 || status === 'cancelled') return '';
    return `<div class="track-steps" aria-label="${trackerLang === 'bn' ? 'অর্ডারের অগ্রগতি' : 'Order progress'}">${stepLabels
      .map((s, i) => {
        const cls = i < idx ? 'done' : i === idx ? 'current' : '';
        return `<span class="track-step ${cls}">${s[trackerLang]}</span>`;
      })
      .join('')}</div>`;
  };

  interface TrackBooking {
    referenceCode: string;
    status: string;
    isActive?: boolean;
    customer: string;
    service: string;
    area: string;
    visitDate: string;
    timeSlot: string;
    packageName: string | null;
    flatSize?: string | null;
    promoCode: string | null;
    estimatedTotal: number | null;
    createdAt?: string;
  }

  const renderOrderCard = (b: TrackBooking, serial: number, isActive: boolean) => {
    const stLabel = statusLabels[b.status]?.[trackerLang] || b.status;
    const bookHref = `${trackerLang === 'bn' ? '/bn/book' : '/book'}?service=${encodeURIComponent(b.service)}&area=${encodeURIComponent(b.area)}${b.packageName ? `&package=${encodeURIComponent(b.packageName)}` : ''}${b.flatSize ? `&size=${encodeURIComponent(b.flatSize)}` : ''}`;
    const totalLine = b.estimatedTotal
      ? `<p><strong>${trackerLang === 'bn' ? 'আনুমানিক মূল্য:' : 'Estimate:'}</strong> ${formatBdt(b.estimatedTotal, trackerLang)}${b.promoCode ? ` (${esc(b.promoCode)})` : ''}</p>`
      : '';
    const pkgText = b.packageName ? ` (${esc(b.packageName)})` : '';
    const createdStr = b.createdAt
      ? new Date(b.createdAt).toLocaleDateString(trackerLang === 'bn' ? 'bn-BD' : 'en-GB', {
          timeZone: 'Asia/Dhaka',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : '';

    return `
      <article class="track-order-card${isActive ? ' is-active' : ''}">
        <div class="track-order-head">
          <div class="track-order-id">
            <span class="track-serial">#${toBnNum(serial)}</span>
            <strong>${/^\d+$/.test(b.referenceCode) ? (trackerLang === 'bn' ? `অর্ডার #${esc(b.referenceCode)}` : `Order #${esc(b.referenceCode)}`) : esc(b.referenceCode)}</strong>
          </div>
          <span class="status-badge" data-status="${esc(b.status)}">${esc(stLabel)}</span>
        </div>
        <div class="track-order-meta">
          <p><strong>${trackerLang === 'bn' ? 'সার্ভিস:' : 'Service:'}</strong> ${esc(b.service)}${pkgText}</p>
          <p><strong>${trackerLang === 'bn' ? 'এলাকা:' : 'Area:'}</strong> ${esc(b.area)}</p>
          <p><strong>${trackerLang === 'bn' ? 'তারিখ ও সময়:' : 'Schedule:'}</strong> ${esc(b.visitDate)} · ${esc(b.timeSlot)}</p>
          ${totalLine}
          <p><strong>${trackerLang === 'bn' ? 'গ্রাহক:' : 'Customer:'}</strong> ${esc(b.customer)}</p>
        </div>
        ${isActive ? renderProgress(b.status) : ''}
        <div class="track-order-foot">
          <span class="muted">${createdStr ? (trackerLang === 'bn' ? `বুকিং: ${esc(createdStr)}` : `Booked: ${esc(createdStr)}`) : ''}</span>
          <div class="row" style="gap:0.45rem">
            ${b.status === 'completed' ? `<a class="btn review-btn" href="https://g.page/r/CbAFab508NpnEBM/review" target="_blank" rel="noopener noreferrer">★ ${trackerLang === 'bn' ? 'গুগলে রিভিউ দিন' : 'Rate us on Google'}</a>` : ''}
            ${!isActive ? `<a class="btn ghost" href="${bookHref}">${trackerLang === 'bn' ? 'আবার বুক করুন' : 'Book again'}</a>` : ''}
          </div>
        </div>
      </article>`;
  };

  /** Determine whether a single smart input looks like a BD phone number or Order ID (+ last 4 phone digits). */
  const classifyQuery = (raw: string): { ref: string; phone: string; last4: string; needsLast4?: boolean } | null => {
    const cleaned = raw.trim();
    if (!cleaned) return null;
    const stripped = cleaned.replace(/^#/, '').trim();
    const digits = stripped.replace(/\D+/g, '');

    // Order ID + last 4 digits (e.g. 1000-4706 or 1000 4706)
    const pairMatch = stripped.match(/^(\d{4,7}|GC-[A-Z0-9]{4,})[\s-]+(\d{4})$/i);
    if (pairMatch) {
      return { phone: '', ref: pairMatch[1].toUpperCase(), last4: pairMatch[2] };
    }
    // Bangladeshi phone number (10+ digits starting with 01/1/880)
    if (digits.length >= 10 && /^(880|01|1)/.test(digits)) {
      return { phone: digits, ref: '', last4: '' };
    }
    // Bare 4-to-7 digit Order ID -> prompt for last 4 digits for privacy
    if (/^\d{4,7}$/.test(stripped)) {
      return { phone: '', ref: stripped, last4: '', needsLast4: true };
    }
    if (/^GC-[A-Z0-9]{4,}$/i.test(stripped)) {
      return { phone: '', ref: stripped.toUpperCase(), last4: '', needsLast4: true };
    }
    return null;
  };

  let debounceTimer: number | undefined;
  let activeController: AbortController | null = null;
  let lastQueryKey = '';

  const setLoading = (yes: boolean) => {
    if (spinner) spinner.hidden = !yes;
  };

  const runLiveLookup = async (rawValue: string, force = false) => {
    const trimmed = rawValue.trim();
    if (clearBtn) clearBtn.hidden = trimmed.length === 0;

    if (!trimmed) {
      activeController?.abort();
      setLoading(false);
      lastQueryKey = '';
      resultsEl.innerHTML = '';
      if (syncUrl && location.search) {
        history.replaceState(null, '', location.pathname);
      }
      return;
    }

    const q = classifyQuery(trimmed);
    if (!q) {
      activeController?.abort();
      setLoading(false);
      lastQueryKey = '';
      if (force) {
        resultsEl.innerHTML = `<div class="note" role="status">${
          trackerLang === 'bn'
            ? 'সঠিক মোবাইল নম্বর (যেমন 017XXXXXXXX) অথবা অর্ডার আইডি-শেষ ৪ সংখ্যা (যেমন 1000-4706) লিখুন।'
            : 'Please type a valid mobile number (e.g. 017XXXXXXXX) or Order ID + last 4 digits (e.g. 1000-4706).'
        }</div>`;
      } else {
        resultsEl.innerHTML = '';
      }
      return;
    }

    if (q.needsLast4) {
      activeController?.abort();
      setLoading(false);
      lastQueryKey = '';
      resultsEl.innerHTML = `<div class="note" role="status">${
        trackerLang === 'bn'
          ? `নিরাপত্তার জন্য অর্ডার আইডির সাথে ফোনের শেষ ৪ সংখ্যা লিখুন — যেমন <strong>${esc(q.ref)}-4706</strong>, অথবা পুরো মোবাইল নম্বর লিখুন।`
          : `For privacy, please add the last 4 digits of your phone — e.g. <strong>${esc(q.ref)}-4706</strong>, or type your full mobile number.`
      }</div>`;
      return;
    }

    const queryKey = q.phone
      ? `phone=${q.phone}`
      : `ref=${encodeURIComponent(q.ref)}&last4=${q.last4}`;
    if (!force && queryKey === lastQueryKey) return;
    lastQueryKey = queryKey;

    if (syncUrl) {
      history.replaceState(null, '', `${location.pathname}?${queryKey}`);
    }

    activeController?.abort();
    const controller = new AbortController();
    activeController = controller;
    setLoading(true);
    window.__gcTrack?.('track_search', q.phone ? 'phone' : 'order_id');

    try {
      const res = await fetch(`/api/booking-status?${queryKey}`, {
        signal: controller.signal,
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        bookings?: TrackBooking[];
      };
      if (controller.signal.aborted) return;

      if (!res.ok || !data.ok) {
        resultsEl.innerHTML = `<div class="note bad" role="alert">${esc(data.message || (trackerLang === 'bn' ? 'খুঁজে পাওয়া যায়নি।' : 'Lookup failed.'))}</div>`;
        return;
      }

      const rows = data.bookings || [];
      if (rows.length === 0) {
        resultsEl.innerHTML = `<div class="note" role="status">${
          trackerLang === 'bn'
            ? 'এই মোবাইল নম্বর বা অর্ডার আইডিতে কোনো বুকিং পাওয়া যায়নি। সাহায্যের জন্য +8801577464706-এ কল করুন।'
            : 'No bookings found for that mobile number or Order ID. Call +8801577464706 for help.'
        }</div>`;
        return;
      }

      const activeStatuses = new Set(['pending', 'confirmed', 'assigned', 'in_progress', 'on_hold']);
      const activeRows = rows.filter((b) => b.isActive ?? activeStatuses.has(b.status));
      const pastRows = rows.filter((b) => !(b.isActive ?? activeStatuses.has(b.status)));

      const parts: string[] = [
        `<div class="track-summary-bar">
          <span class="track-pill">${trackerLang === 'bn' ? `মোট অর্ডার: ${toBnNum(rows.length)}` : `Total orders: ${rows.length}`}</span>
          ${activeRows.length > 0 ? `<span class="track-pill active">${trackerLang === 'bn' ? `রানিং: ${toBnNum(activeRows.length)}` : `Running: ${activeRows.length}`}</span>` : ''}
          ${pastRows.length > 0 ? `<span class="track-pill">${trackerLang === 'bn' ? `পূর্ববর্তী: ${toBnNum(pastRows.length)}` : `Previous: ${pastRows.length}`}</span>` : ''}
        </div>`,
      ];

      if (activeRows.length > 0) {
        parts.push(
          `<h3 class="track-group-head running">${trackerLang === 'bn' ? `চলমান / রানিং বুকিং (${toBnNum(activeRows.length)})` : `Running bookings (${activeRows.length})`}</h3>`,
        );
        parts.push(`<div class="track-order-list">${activeRows.map((b, i) => renderOrderCard(b, i + 1, true)).join('')}</div>`);
      }

      if (pastRows.length > 0) {
        parts.push(
          `<h3 class="track-group-head">${trackerLang === 'bn' ? `পূর্ববর্তী বুকিংসমূহ (${toBnNum(pastRows.length)})` : `Previous orders (${pastRows.length})`}</h3>`,
        );
        parts.push(`<div class="track-order-list">${pastRows.map((b, i) => renderOrderCard(b, i + 1, false)).join('')}</div>`);
      }

      resultsEl.innerHTML = parts.join('');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      resultsEl.innerHTML = `<div class="note bad" role="alert">${
        trackerLang === 'bn'
          ? 'স্ট্যাটাস চেক করা যাচ্ছে না। অনুগ্রহ করে +8801577464706-এ কল করুন।'
          : 'Unable to check status right now. Please call +8801577464706.'
      }</div>`;
    } finally {
      if (activeController === controller) {
        activeController = null;
        setLoading(false);
      }
    }
  };

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    if (clearBtn) clearBtn.hidden = input.value.trim().length === 0;
    debounceTimer = window.setTimeout(() => {
      runLiveLookup(input.value, false);
    }, 300);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(debounceTimer);
    runLiveLookup(input.value, true);
  });

  clearBtn?.addEventListener('click', () => {
    clearTimeout(debounceTimer);
    input.value = '';
    runLiveLookup('', false);
    input.focus();
  });

  // Auto-populate if URL already has ?phone=, ?ref=, or ?q=
  if (syncUrl && location.search) {
    const qp = new URLSearchParams(location.search);
    const initial = qp.get('q') || qp.get('phone') || qp.get('ref') || '';
    if (initial) {
      input.value = initial;
      runLiveLookup(initial, true);
    }
  }
});

// ===== 10. Hero Headline Smooth Slide-up Rotate =====
(() => {
  const accent = document.querySelector<HTMLElement>('.bt-head .bt-accent');
  if (!accent) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const isBn = document.body.dataset.lang === 'bn';
  const primaryText = accent.textContent?.trim() || (isBn ? 'বাসা ও অফিস' : 'HOME AND OFFICE');
  const phrases = isBn
    ? [
        primaryText,
        'ফ্ল্যাট ও ডুপ্লেক্স',
        'দোকান ও ক্যাফে',
        'ক্লিনিক ও স্কুল',
      ]
    : [
        primaryText,
        'FLATS AND DUPLEXES',
        'SHOPS AND CAFES',
        'CLINICS AND SCHOOLS',
      ];

  // Deduplicate in case SSR text matches a later phrase
  const uniquePhrases = Array.from(new Set(phrases));
  if (uniquePhrases.length < 2) return;

  accent.classList.add('is-rotating');
  accent.textContent = '';

  const sr = document.createElement('span');
  sr.className = 'bt-sr';
  sr.textContent = primaryText;
  accent.appendChild(sr);

  const nodes = uniquePhrases.map((text, idx) => {
    const span = document.createElement('span');
    span.className = `bt-rot-phrase ${idx === 0 ? 'is-active' : 'is-enter'}`;
    span.setAttribute('aria-hidden', 'true');
    span.textContent = text;
    accent.appendChild(span);
    return span;
  });

  let current = 0;
  let timer: number | undefined;

  const step = () => {
    const prev = nodes[current];
    const nextIdx = (current + 1) % nodes.length;
    const next = nodes[nextIdx];
    const slideDown = Math.random() < 0.4;

    // Randomly slide upward (from below) or downward (from above)
    next.className = slideDown ? 'bt-rot-phrase is-enter-down' : 'bt-rot-phrase is-enter';
    void next.offsetWidth;
    prev.className = slideDown ? 'bt-rot-phrase is-exit-down' : 'bt-rot-phrase is-exit';
    next.className = 'bt-rot-phrase is-active';
    current = nextIdx;
  };

  const start = () => {
    if (timer !== undefined) return;
    timer = window.setInterval(step, 2800);
  };
  const stop = () => {
    if (timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') stop();
    else start();
  });

  start();
})();

// ===== 11. Service Catalog Live Search & Category Filter Tabs =====
document.querySelectorAll<HTMLElement>('[data-service-catalog]').forEach((catalog) => {
  const tabs = Array.from(catalog.querySelectorAll<HTMLButtonElement>('[data-cat-filter]'));
  const groups = Array.from(catalog.querySelectorAll<HTMLElement>('[data-cat-group]'));
  const searchInput = catalog.querySelector<HTMLInputElement>('[data-svc-search]');
  const clearBtn = catalog.querySelector<HTMLButtonElement>('[data-svc-clear]');
  const statusEl = catalog.querySelector<HTMLElement>('[data-svc-status]');
  const emptyEl = catalog.querySelector<HTMLElement>('[data-svc-empty]');
  const resetBtn = catalog.querySelector<HTMLButtonElement>('[data-svc-reset]');
  if (!tabs.length || !groups.length) return;

  const isBn = catalog.dataset.lang === 'bn';
  const totalCount = Number(catalog.dataset.total || 0);
  const bnNum = (n: number) =>
    isBn ? String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]) : String(n);

  let activeCat = 'all';

  const applyFilters = () => {
    const query = (searchInput?.value || '').trim().toLowerCase();
    const tokens = query ? query.split(/\s+/).filter(Boolean) : [];
    const searching = tokens.length > 0;

    if (clearBtn) clearBtn.hidden = !searching;

    let visibleTotal = 0;
    for (const grp of groups) {
      const catId = grp.dataset.catGroup || '';
      const cards = Array.from(grp.querySelectorAll<HTMLElement>('[data-svc-card]'));
      const countEl = grp.querySelector<HTMLElement>('[data-cat-count]');

      if (!searching) {
        const showGroup = activeCat === 'all' || catId === activeCat;
        grp.hidden = !showGroup;
        for (const card of cards) card.hidden = false;
        if (countEl) countEl.textContent = bnNum(cards.length);
        if (showGroup) visibleTotal += cards.length;
        continue;
      }

      let groupMatches = 0;
      for (const card of cards) {
        const hay = card.dataset.search || '';
        const matched = tokens.every((t) => hay.includes(t));
        card.hidden = !matched;
        if (matched) groupMatches++;
      }
      grp.hidden = groupMatches === 0;
      if (countEl) countEl.textContent = bnNum(groupMatches);
      visibleTotal += groupMatches;
    }

    for (const tab of tabs) {
      const selected = !searching && tab.dataset.catFilter === activeCat;
      tab.setAttribute('aria-selected', String(selected));
    }

    if (statusEl) {
      if (searching) {
        statusEl.hidden = false;
        statusEl.textContent = isBn
          ? `${bnNum(totalCount)}টির মধ্যে ${bnNum(visibleTotal)}টি সার্ভিস পাওয়া গেছে`
          : `Showing ${visibleTotal} of ${totalCount} services`;
      } else {
        statusEl.hidden = true;
        statusEl.textContent = '';
      }
    }

    if (emptyEl) emptyEl.hidden = !(searching && visibleTotal === 0);
  };

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      activeCat = tab.dataset.catFilter || 'all';
      if (searchInput && searchInput.value) searchInput.value = '';
      applyFilters();
      tab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    });
  }

  searchInput?.addEventListener('input', applyFilters);

  const clearSearch = () => {
    if (searchInput) {
      searchInput.value = '';
      searchInput.focus();
    }
    applyFilters();
  };
  clearBtn?.addEventListener('click', clearSearch);
  resetBtn?.addEventListener('click', () => {
    activeCat = 'all';
    clearSearch();
  });

  // Optional ?cat=<id> deep-link support
  const paramCat = new URLSearchParams(location.search).get('cat');
  if (paramCat) {
    const match = tabs.find((t) => t.dataset.catFilter === paramCat);
    if (match) {
      activeCat = paramCat;
      applyFilters();
      match.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }
});

// ===== 12. Custom Branded Select Popup Sheet (replaces dark native mobile select dialogs) =====
const customSelectForm = document.querySelector<HTMLFormElement>('form#booking');
if (customSelectForm) {
  const escHtml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const sheet = document.createElement('div');
  sheet.className = 'gc-sel-backdrop';
  sheet.hidden = true;
  sheet.innerHTML = `
    <div class="gc-sel-dialog" role="dialog" aria-modal="true" aria-labelledby="gc-sel-title">
      <div class="gc-sel-head">
        <h3 id="gc-sel-title"></h3>
        <button type="button" class="gc-sel-x" data-gc-close aria-label="${lang === 'bn' ? 'বন্ধ করুন' : 'Close'}">&times;</button>
      </div>
      <div class="gc-sel-search-wrap" data-gc-search-wrap hidden>
        <input type="search" class="gc-sel-search" data-gc-search placeholder="${lang === 'bn' ? 'খুঁজুন...' : 'Search options...'}" autocomplete="off" spellcheck="false" />
      </div>
      <div class="gc-sel-list" data-gc-list role="listbox"></div>
    </div>`;
  document.body.appendChild(sheet);

  const titleEl = sheet.querySelector<HTMLElement>('#gc-sel-title')!;
  const searchWrap = sheet.querySelector<HTMLElement>('[data-gc-search-wrap]')!;
  const searchInput = sheet.querySelector<HTMLInputElement>('[data-gc-search]')!;
  const listEl = sheet.querySelector<HTMLElement>('[data-gc-list]')!;

  let activeSelect: HTMLSelectElement | null = null;
  let activeTrigger: HTMLButtonElement | null = null;
  const triggerSyncs: Array<() => void> = [];

  const closeSheet = () => {
    sheet.classList.remove('is-open');
    document.documentElement.classList.remove('gc-sel-open');
    window.setTimeout(() => {
      if (!sheet.classList.contains('is-open')) sheet.hidden = true;
    }, 200);
    activeTrigger?.focus();
    activeSelect = null;
    activeTrigger = null;
  };

  const renderOptions = (sel: HTMLSelectElement, query = '') => {
    const q = query.trim().toLowerCase();
    const parts: string[] = [];
    let count = 0;

    const addOpt = (opt: HTMLOptionElement) => {
      const txt = opt.textContent?.trim() || '';
      if (q && !txt.toLowerCase().includes(q)) return;
      const selected = opt.value === sel.value;
      const isPlaceholder = opt.value === '' && sel.required;
      count++;
      parts.push(
        `<button type="button" role="option" aria-selected="${selected}" class="gc-sel-opt${selected ? ' is-selected' : ''}${isPlaceholder ? ' is-placeholder' : ''}" data-gc-val="${escHtml(opt.value)}">
          <span>${escHtml(txt)}</span>
          <span class="gc-sel-check" aria-hidden="true">${selected ? '✓' : ''}</span>
        </button>`,
      );
    };

    for (const child of Array.from(sel.children)) {
      if (child.tagName === 'OPTGROUP') {
        const grp = child as HTMLOptGroupElement;
        const matched = Array.from(grp.children).filter(
          (c) => c.tagName === 'OPTION' && (!q || (c.textContent || '').toLowerCase().includes(q)),
        ) as HTMLOptionElement[];
        if (matched.length > 0) {
          parts.push(`<div class="gc-sel-group">${escHtml(grp.label)}</div>`);
          matched.forEach(addOpt);
        }
      } else if (child.tagName === 'OPTION') {
        addOpt(child as HTMLOptionElement);
      }
    }

    listEl.innerHTML =
      count > 0
        ? parts.join('')
        : `<p class="gc-sel-empty">${lang === 'bn' ? 'কোনো অপশন পাওয়া যায়নি' : 'No matching options'}</p>`;
  };

  const openSheet = (sel: HTMLSelectElement, trigger: HTMLButtonElement, headingText: string) => {
    activeSelect = sel;
    activeTrigger = trigger;
    titleEl.textContent = headingText;
    searchInput.value = '';
    searchWrap.hidden = sel.options.length <= 8;
    renderOptions(sel);
    sheet.hidden = false;
    void sheet.offsetWidth;
    sheet.classList.add('is-open');
    document.documentElement.classList.add('gc-sel-open');
    window.setTimeout(() => {
      const current = listEl.querySelector<HTMLElement>('.gc-sel-opt.is-selected');
      current?.scrollIntoView({ block: 'center' });
    }, 30);
  };

  sheet.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (target === sheet || target.closest('[data-gc-close]')) {
      closeSheet();
      return;
    }
    const optBtn = target.closest<HTMLButtonElement>('[data-gc-val]');
    if (!optBtn || !activeSelect) return;
    activeSelect.value = optBtn.dataset.gcVal ?? '';
    activeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    activeTrigger?.classList.remove('is-invalid');
    triggerSyncs.forEach((fn) => fn());
    closeSheet();
  });

  searchInput.addEventListener('input', () => {
    if (activeSelect) renderOptions(activeSelect, searchInput.value);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheet.classList.contains('is-open')) {
      closeSheet();
    }
  });

  customSelectForm.querySelectorAll<HTMLSelectElement>('select').forEach((sel) => {
    const labelEl = sel.closest('label');
    const labelText =
      labelEl?.childNodes[0]?.textContent?.trim() ||
      (lang === 'bn' ? 'অপশন বেছে নিন' : 'Choose an option');

    sel.classList.add('gc-native-sel');
    sel.tabIndex = -1;
    sel.setAttribute('aria-hidden', 'true');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gc-sel-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.innerHTML = `<span class="gc-sel-btn-text"></span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
    const textSpan = btn.querySelector<HTMLElement>('.gc-sel-btn-text')!;

    const syncLabel = () => {
      const opt = sel.selectedOptions[0];
      const txt = opt?.textContent?.trim() || '';
      textSpan.textContent = txt;
      btn.classList.toggle('is-placeholder', sel.value === '' && Boolean(sel.required));
    };

    sel.parentNode?.insertBefore(btn, sel.nextSibling);
    syncLabel();
    triggerSyncs.push(syncLabel);

    sel.addEventListener('change', syncLabel);
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      openSheet(sel, btn, labelText);
    });
    sel.addEventListener('invalid', (e) => {
      e.preventDefault();
      btn.classList.add('is-invalid');
      btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      openSheet(sel, btn, labelText);
    });
  });

  customSelectForm.addEventListener('reset', () => {
    window.setTimeout(() => triggerSyncs.forEach((fn) => fn()), 0);
  });
}

// ===== 13. Live Google Business Profile Rating Badge Sync =====
document.querySelectorAll<HTMLAnchorElement>('[data-gbp-badge]').forEach((badge) => {
  const bLang = badge.dataset.lang === 'bn' ? 'bn' : 'en';
  const scoreEl = badge.querySelector<HTMLElement>('[data-gbp-score]');
  const starsEl = badge.querySelector<HTMLElement>('[data-gbp-stars]');
  const subEl = badge.querySelector<HTMLElement>('[data-gbp-sub]');
  const toBnDigits = (s: string) => s.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

  fetch('/api/google-rating', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((data: { configured?: boolean; rating?: number | null; count?: number | null; profileUrl?: string } | null) => {
      if (!data) return;
      if (data.profileUrl) badge.href = data.profileUrl;
      if (!data.configured || typeof data.rating !== 'number') return;

      const scoreText = data.rating.toFixed(1);
      if (scoreEl) scoreEl.textContent = bLang === 'bn' ? toBnDigits(scoreText) : scoreText;
      if (starsEl) {
        const pct = Math.max(0, Math.min(100, (data.rating / 5) * 100));
        starsEl.style.setProperty('--gbp-fill', `${pct}%`);
        starsEl.hidden = false;
      }
      if (subEl) {
        const countNum = typeof data.count === 'number' ? data.count : null;
        subEl.textContent =
          countNum !== null
            ? bLang === 'bn'
              ? `গুগল রেটিং · ${toBnDigits(String(countNum))}+ রিভিউ`
              : `Google Rating · ${countNum} reviews`
            : bLang === 'bn'
              ? 'গুগল রেটিং'
              : 'Google Rating';
      }
    })
    .catch(() => {
      // Keep clean profile link fallback silently
    });
});

// ===== 14. Homepage Package & Sq Ft Calculator Widget =====
document.querySelectorAll<HTMLElement>('[data-pkg-calc]').forEach((root) => {
  const isBn = root.dataset.lang === 'bn';
  const bookBase = root.dataset.bookBase || (isBn ? '/bn/book' : '/book');
  const sqftRate = Math.max(1, Number(root.dataset.sqftRate) || 4);
  const pricesMap = JSON.parse(root.dataset.prices || '{}') as Record<string, Record<string, number>>;
  const descsMap = JSON.parse(root.dataset.descs || '{}') as Record<string, string>;

  const toBn = (s: string | number) => String(s).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
  const fmt = (n: number) => {
    const s = Math.round(n).toLocaleString('en-IN');
    return isBn ? toBn(s) : s;
  };

  let mode: 'flat' | 'sqft' = 'flat';
  let flatSize = '2';
  let selectedPkg = 'complete';
  let sqftVal = 1200;

  const totalEl = root.querySelector<HTMLElement>('[data-pc-total]');
  const descEl = root.querySelector<HTMLElement>('[data-pc-desc]');
  const ctaEl = root.querySelector<HTMLAnchorElement>('[data-pc-cta]');
  const sqftInput = root.querySelector<HTMLInputElement>('[data-pc-sqft-input]');
  const flatControls = root.querySelector<HTMLElement>('[data-pc-controls="flat"]');
  const sqftControls = root.querySelector<HTMLElement>('[data-pc-controls="sqft"]');

  const calcTotal = (pkgId: string) => {
    if (mode === 'sqft') {
      return Math.max(0, Math.round(sqftVal * sqftRate));
    }
    return pricesMap[flatSize]?.[pkgId] ?? 0;
  };

  const sync = () => {
    // Tabs
    root.querySelectorAll<HTMLButtonElement>('[data-pc-tab]').forEach((btn) => {
      const active = btn.dataset.pcTab === mode;
      btn.setAttribute('aria-selected', String(active));
      btn.classList.toggle('is-active', active);
    });
    if (flatControls) flatControls.hidden = mode !== 'flat';
    if (sqftControls) sqftControls.hidden = mode !== 'sqft';

    // Flat size chips
    root.querySelectorAll<HTMLButtonElement>('[data-pc-size]').forEach((btn) => {
      const active = btn.dataset.pcSize === flatSize;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('is-active', active);
    });

    // Sq ft presets
    root.querySelectorAll<HTMLButtonElement>('[data-pc-sqft-preset]').forEach((btn) => {
      const active = Number(btn.dataset.pcSqftPreset) === sqftVal;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('is-active', active);
    });

    // 3 stacked cards
    root.querySelectorAll<HTMLButtonElement>('[data-pc-pkg]').forEach((card) => {
      const pkgId = card.dataset.pcPkg || '';
      const active = pkgId === selectedPkg;
      card.setAttribute('aria-checked', String(active));
      card.classList.toggle('is-selected', active);
      const priceEl = card.querySelector<HTMLElement>('[data-pc-card-price]');
      if (priceEl) priceEl.textContent = `৳${fmt(calcTotal(pkgId))}`;
    });

    // Summary
    const finalTotal = calcTotal(selectedPkg);
    if (totalEl) totalEl.textContent = `৳${fmt(finalTotal)}`;
    if (descEl) {
      const baseDesc = descsMap[selectedPkg] || '';
      if (mode === 'sqft') {
        const calcLine = isBn
          ? `${fmt(sqftVal)} স্কয়ার ফিট × ৳${toBn(sqftRate)} / স্ক. ফিট`
          : `${fmt(sqftVal)} sq ft × ৳${sqftRate} / sq ft`;
        descEl.textContent = `${calcLine} · ${baseDesc}`;
      } else {
        descEl.textContent = baseDesc;
      }
    }
    if (ctaEl) {
      ctaEl.href =
        mode === 'sqft'
          ? `${bookBase}?package=${encodeURIComponent(selectedPkg)}&sqft=${encodeURIComponent(String(sqftVal))}`
          : `${bookBase}?size=${encodeURIComponent(flatSize)}&package=${encodeURIComponent(selectedPkg)}`;
    }
  };

  root.querySelectorAll<HTMLButtonElement>('[data-pc-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.pcTab === 'sqft' ? 'sqft' : 'flat';
      sync();
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-pc-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      flatSize = btn.dataset.pcSize || '2';
      sync();
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-pc-sqft-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sqftVal = Math.max(0, Number(btn.dataset.pcSqftPreset) || 0);
      if (sqftInput) sqftInput.value = String(sqftVal);
      sync();
    });
  });
  sqftInput?.addEventListener('input', () => {
    sqftVal = Math.max(0, Number(sqftInput.value) || 0);
    sync();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-pc-pkg]').forEach((card) => {
    card.addEventListener('click', () => {
      selectedPkg = card.dataset.pcPkg || 'complete';
      sync();
    });
  });

  sync();
});



