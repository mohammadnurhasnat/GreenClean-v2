type EventType =
  | 'pageview'
  | 'click'
  | 'scroll'
  | 'exit'
  | 'form_start'
  | 'booking_submit'
  | 'track_search';

interface TrackEventPayload {
  type: EventType;
  path: string;
  label?: string;
  scroll?: number;
}

const SESSION_KEY = 'gc_sid';
const VISITOR_KEY = 'gc_vid';

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 24);
  }
  const arr = new Uint8Array(12);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getOrCreateId(storage: Storage, key: string): string {
  try {
    let val = storage.getItem(key);
    if (!val || val.length < 8) {
      val = randomId();
      storage.setItem(key, val);
    }
    return val;
  } catch {
    return randomId();
  }
}

function getDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  const w = window.innerWidth || 0;
  if (w <= 767) return 'mobile';
  if (w <= 1024) return 'tablet';
  return 'desktop';
}

function getCleanPath(): string {
  const p = location.pathname || '/';
  return p.length > 1 ? p.replace(/\/$/, '') : '/';
}

function sanitizeLabel(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function initTracker(): void {
  const path = getCleanPath();
  if (path.startsWith('/admin') || path.startsWith('/api/')) return;

  const sessionId = getOrCreateId(sessionStorage, SESSION_KEY);
  const visitorId = getOrCreateId(localStorage, VISITOR_KEY);
  const lang: 'en' | 'bn' = document.body.dataset.lang === 'bn' ? 'bn' : 'en';
  const device = getDeviceType();
  const referrer =
    document.referrer && !document.referrer.startsWith(location.origin)
      ? document.referrer.slice(0, 180)
      : '';

  const queue: TrackEventPayload[] = [];
  let flushTimer: number | undefined;
  let maxScroll = 0;
  let exitSent = false;
  const hitMilestones = new Set<number>();
  const startedForms = new Set<string>();

  const sendBatch = (useBeacon = false) => {
    if (queue.length === 0) return;
    const batch = queue.splice(0, 15);
    const body = JSON.stringify({
      sessionId,
      visitorId,
      lang,
      device,
      referrer,
      events: batch,
    });
    if (useBeacon && navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/api/analytics', blob);
      return;
    }
    fetch('/api/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  };

  const track = (ev: TrackEventPayload, immediate = false) => {
    queue.push(ev);
    if (immediate || queue.length >= 8) {
      clearTimeout(flushTimer);
      flushTimer = undefined;
      sendBatch(immediate);
      return;
    }
    if (!flushTimer) {
      flushTimer = window.setTimeout(() => {
        flushTimer = undefined;
        sendBatch(false);
      }, 1500);
    }
  };

  // Expose helper so booking/tracking handlers can emit conversion events
  (window as unknown as { __gcTrack?: (type: EventType, label?: string) => void }).__gcTrack = (
    type: EventType,
    label?: string,
  ) => {
    track({ type, path: getCleanPath(), label: label ? sanitizeLabel(label) : undefined }, type === 'booking_submit');
  };

  // 1. Pageview
  track({ type: 'pageview', path, label: sanitizeLabel(document.title.split('|')[0] || path) });

  // 2. Scroll depth milestones (25, 50, 75, 100%)
  const checkScroll = () => {
    const doc = document.documentElement;
    const total = Math.max(1, doc.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.round(((window.scrollY || 0) / total) * 100));
    if (pct > maxScroll) maxScroll = pct;
    for (const mark of [25, 50, 75, 100]) {
      if (pct >= mark && !hitMilestones.has(mark)) {
        hitMilestones.add(mark);
        track({ type: 'scroll', path, scroll: mark, label: `${mark}%` });
      }
    }
  };
  let scrollTicking = false;
  window.addEventListener(
    'scroll',
    () => {
      if (scrollTicking) return;
      scrollTicking = true;
      requestAnimationFrame(() => {
        scrollTicking = false;
        checkScroll();
      });
    },
    { passive: true },
  );

  // 3. Meaningful click tracking
  document.addEventListener(
    'click',
    (e) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(
        'a, button, summary, [data-size]',
      );
      if (!target) return;
      // Ignore admin or empty clicks
      if (target.closest('.turnstile-slot')) return;
      const href = target instanceof HTMLAnchorElement ? target.getAttribute('href') || '' : '';
      const rawText = target.getAttribute('aria-label') || target.textContent || href || target.tagName;
      const label = sanitizeLabel(
        href.startsWith('tel:')
          ? `Call (${href.slice(4)})`
          : href.includes('wa.me')
            ? 'WhatsApp Click'
            : `${rawText}${href && href.startsWith('/') ? ` → ${href.split('?')[0]}` : ''}`,
      );
      if (label) {
        track({ type: 'click', path, label });
      }
    },
    { passive: true },
  );

  // 4. Form start tracking (shows who began filling a form and dropped off!)
  document.addEventListener(
    'focusin',
    (e) => {
      const el = e.target as HTMLElement | null;
      const form = el?.closest<HTMLFormElement>('form');
      if (!form) return;
      const formId = form.id || form.getAttribute('data-form-name') || form.action || 'form';
      if (startedForms.has(formId)) return;
      startedForms.add(formId);
      track({ type: 'form_start', path, label: sanitizeLabel(formId) });
    },
    { passive: true },
  );

  // 5. Exit / drop-off page tracking
  const emitExit = () => {
    if (exitSent) return;
    exitSent = true;
    checkScroll();
    track({ type: 'exit', path, scroll: maxScroll, label: `${maxScroll}%` }, true);
  };
  window.addEventListener('pagehide', emitExit);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') emitExit();
  });
}
