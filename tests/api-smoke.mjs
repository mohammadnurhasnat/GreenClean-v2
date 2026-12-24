const BASE = process.env.BASE_URL || 'http://127.0.0.1:4321';

function assert(cond, msg) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
}

const todayDhaka = new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);

async function run() {
  console.log(`Testing against ${BASE} ...`);

  // 1. Check HTML pages
  for (const path of ['/', '/bn', '/services', '/bn/services', '/pricing', '/business', '/bn/business', '/sectors', '/bn/sectors', '/careers', '/bn/careers', '/privacy', '/bn/privacy', '/terms', '/bn/terms', '/cancellation', '/bn/cancellation', '/booking-status', '/bn/booking-status']) {
    const res = await fetch(`${BASE}${path}`);
    assert(res.status === 200, `${path} returned ${res.status}`);
  }
  console.log('✓ Key EN & BN pages returned 200');

  // 1b. Verify Live Order Tracker sits below Services and before How-a-booking-goes on EN & BN homepages
  const enHome = await (await fetch(`${BASE}/`)).text();
  const enSvcIdx = enHome.indexOf('Our Services');
  const enTrackIdx = enHome.indexOf('data-live-tracker');
  const enStepsIdx = enHome.indexOf('How a booking goes');
  assert(enSvcIdx > -1 && enTrackIdx > enSvcIdx && enStepsIdx > enTrackIdx, `EN homepage live tracker out of order: svc=${enSvcIdx} track=${enTrackIdx} steps=${enStepsIdx}`);

  const bnHome = await (await fetch(`${BASE}/bn`)).text();
  const bnSvcIdx = bnHome.indexOf('আমাদের সার্ভিসসমূহ');
  const bnTrackIdx = bnHome.indexOf('data-live-tracker');
  const bnStepsIdx = bnHome.indexOf('বুকিং যেভাবে হয়');
  assert(bnSvcIdx > -1 && bnTrackIdx > bnSvcIdx && bnStepsIdx > bnTrackIdx, `BN homepage live tracker out of order: svc=${bnSvcIdx} track=${bnTrackIdx} steps=${bnStepsIdx}`);
  console.log('✓ EN & BN homepage live tracker positioned below Services and before steps');

  // 2. Check custom 404
  const r404 = await fetch(`${BASE}/does-not-exist-check`);
  assert(r404.status === 404, `404 returned ${r404.status}`);
  console.log('✓ Missing route returned 404');

  // 2b. Check POST /api/analytics ingest
  const testSid = `smoke_sid_${Date.now()}`;
  const testVid = `smoke_vid_${Date.now()}`;
  const aRes = await fetch(`${BASE}/api/analytics`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile Safari/537.36',
    },
    body: JSON.stringify({
      sessionId: testSid,
      visitorId: testVid,
      lang: 'bn',
      device: 'mobile',
      referrer: 'https://www.google.com/',
      events: [
        { type: 'pageview', path: '/bn', scroll: 0 },
        { type: 'scroll', path: '/bn', scroll: 50 },
        { type: 'click', path: '/bn', label: 'Book Now' },
        { type: 'pageview', path: '/bn/book', scroll: 0 },
        { type: 'form_start', path: '/bn/book', label: 'booking-form' },
        { type: 'exit', path: '/bn/book', scroll: 75 },
      ],
    }),
  });
  const aData = await aRes.json();
  assert(aRes.status === 202 && aData.ok, `POST /api/analytics failed: ${aRes.status} ${JSON.stringify(aData)}`);
  console.log('✓ POST /api/analytics ingested visitor journey (202)');

  // 3. Check POST /api/bookings with 2 bed complete (৳4,500) + GC10 (cap ৳350 => ৳4,150)
  const bRes = await fetch(`${BASE}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lang: 'bn',
      name: 'Rahim Uddin',
      phone: '01712345678',
      service: 'house-cleaning',
      area: 'mirpur',
      address: 'House 12, Road 4, Mirpur 1',
      date: todayDhaka,
      slot: 'Morning',
      frequency: 'once',
      size: '2',
      package: 'complete',
      promo: 'GC10',
      'cf-turnstile-response': 'XXXX.DUMMY.TOKEN.XXXX',
    }),
  });
  const bData = await bRes.json();
  assert(bRes.status === 201 && bData.ok, `POST /api/bookings failed: ${JSON.stringify(bData)}`);
  assert(/^\d{4,}$/.test(bData.referenceCode) && Number(bData.referenceCode) >= 1000, `Expected numeric Order ID >= 1000, got ${bData.referenceCode}`);
  assert(bData.quote.baseAmount === 4500, `Expected base 4500, got ${bData.quote.baseAmount}`);
  assert(bData.quote.promoDiscount === 350, `Expected promo cap 350, got ${bData.quote.promoDiscount}`);
  assert(bData.quote.estimatedTotal === 4150, `Expected total 4150, got ${bData.quote.estimatedTotal}`);
  assert(bData.whatsappUrl?.includes('wa.me/8801577464706'), 'Missing WhatsApp URL');
  console.log(`✓ POST /api/bookings passed (ref=${bData.referenceCode}, total=৳${bData.quote.estimatedTotal})`);

  // 4. Check GET /api/booking-status (by ref and by phone)
  const sRes = await fetch(`${BASE}/api/booking-status?ref=${encodeURIComponent(bData.referenceCode)}`);
  const sData = await sRes.json();
  assert(sRes.status === 200 && sData.ok && sData.bookings.length === 1, `Status lookup failed: ${JSON.stringify(sData)}`);
  assert(sData.bookings[0].referenceCode === bData.referenceCode, 'Ref mismatch');
  assert(!sData.bookings[0].address, 'PII leak: address should not be returned');

  const pRes = await fetch(`${BASE}/api/booking-status?phone=01712345678`);
  const pData = await pRes.json();
  assert(pRes.status === 200 && pData.ok && pData.bookings.some((b) => b.referenceCode === bData.referenceCode), 'Phone lookup missing new booking');
  console.log(`✓ GET /api/booking-status passed (ref & phone, masked customer=${sData.bookings[0].customer})`);

  // 5. Check POST /api/inquiries
  const iRes = await fetch(`${BASE}/api/inquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lang: 'en',
      kind: 'office',
      name: 'Karim Ahmed',
      phone: '01812345678',
      detail: 'Acme Ltd, Banani, 2500 sq ft',
      message: 'Need daily office cleaning quote',
      'cf-turnstile-response': 'XXXX.DUMMY.TOKEN.XXXX',
    }),
  });
  const iData = await iRes.json();
  assert(iRes.status === 201 && iData.ok, `POST /api/inquiries failed: ${JSON.stringify(iData)}`);
  console.log(`✓ POST /api/inquiries passed (ref=${iData.referenceCode})`);

  // 6. Check validation rejection
  const badRes = await fetch(`${BASE}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'A', phone: '123' }),
  });
  assert(badRes.status === 400, `Expected 400 on bad payload, got ${badRes.status}`);
  console.log('✓ Invalid booking payload rejected with 400');

  // 7. Check /admin page and unauthorized API access
  const adminPage = await fetch(`${BASE}/admin`);
  assert(adminPage.status === 200, `/admin returned ${adminPage.status}`);
  const unauthRes = await fetch(`${BASE}/api/admin/overview`);
  assert(unauthRes.status === 401, `Expected 401 unauth overview, got ${unauthRes.status}`);
  const unauthAnalytics = await fetch(`${BASE}/api/admin/analytics`);
  assert(unauthAnalytics.status === 401, `Expected 401 unauth analytics, got ${unauthAnalytics.status}`);

  // 8. Admin login + CRM overview + analytics + status update + delete
  const adminPassword = process.env.ADMIN_PASSWORD || 'change-me-local-only';
  const loginRes = await fetch(`${BASE}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: adminPassword }),
  });
  assert(loginRes.status === 200, `Admin login failed: ${loginRes.status}`);
  const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] || '';
  assert(cookie.startsWith('gc_admin_session='), 'Missing session cookie');

  const ovRes = await fetch(`${BASE}/api/admin/overview`, { headers: { Cookie: cookie } });
  const ovData = await ovRes.json();
  assert(ovRes.status === 200 && ovData.ok, `Admin overview failed: ${ovRes.status}`);
  assert(ovData.periods?.daily && ovData.periods?.weekly && ovData.periods?.monthly && ovData.periods?.yearly && ovData.periods?.all, 'Missing CRM periods in overview');
  assert(Array.isArray(ovData.dailySeries) && ovData.dailySeries.length === 14, 'Expected 14-day dailySeries');
  assert(Array.isArray(ovData.customers) && ovData.customers.length >= 1, 'Missing CRM customers array');
  assert(ovData.periods.daily.totalOrderValue >= 4150, `Expected daily totalOrderValue >= 4150, got ${ovData.periods.daily.totalOrderValue}`);
  const foundBooking = ovData.bookings.find((x) => x.reference_code === bData.referenceCode);
  assert(foundBooking, 'New booking missing from admin overview');
  console.log(`✓ Admin CRM overview passed (daily=৳${ovData.periods.daily.totalOrderValue}, monthly=৳${ovData.periods.monthly.totalOrderValue}, customers=${ovData.customers.length})`);

  const anRes = await fetch(`${BASE}/api/admin/analytics?range=30d`, { headers: { Cookie: cookie } });
  const anData = await anRes.json();
  assert(anRes.status === 200 && anData.ok, `Admin analytics failed: ${anRes.status}`);
  assert(Array.isArray(anData.funnel) && anData.funnel.length === 5, 'Expected 5-step funnel');
  assert(Array.isArray(anData.topPages) && Array.isArray(anData.topExits) && Array.isArray(anData.topClicks), 'Missing analytics breakdowns');
  const foundJourney = (anData.journeys || []).find((j) => j.session_id === testSid);
  assert(foundJourney && foundJourney.stoppedAt === '/bn/book', `Smoke journey missing or wrong stoppedAt: ${JSON.stringify(foundJourney?.stoppedAt)}`);
  assert(foundJourney.events.length === 6, `Expected 6 journey events, got ${foundJourney.events.length}`);
  console.log(`✓ Admin analytics passed (sessions=${anData.summary.sessions}, journey stoppedAt=${foundJourney.stoppedAt}, clicks=${anData.topClicks.length})`);

  const patchRes = await fetch(`${BASE}/api/admin/bookings/${foundBooking.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ status: 'confirmed', admin_note: 'Confirmed via smoke test' }),
  });
  assert(patchRes.status === 200, `Admin PATCH booking failed: ${patchRes.status}`);

  const delBooking = await fetch(`${BASE}/api/admin/bookings/${foundBooking.id}`, {
    method: 'DELETE',
    headers: { Cookie: cookie },
  });
  assert(delBooking.status === 200, `Admin DELETE booking failed: ${delBooking.status}`);

  const foundInq = ovData.inquiries.find((x) => x.reference_code === iData.referenceCode);
  if (foundInq) {
    await fetch(`${BASE}/api/admin/inquiries/${foundInq.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie },
    });
  }
  console.log('✓ Admin login, overview, PATCH status, and DELETE cleanup passed');

  console.log('All smoke tests PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
