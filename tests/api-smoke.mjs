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

  // 2. Check custom 404
  const r404 = await fetch(`${BASE}/does-not-exist-check`);
  assert(r404.status === 404, `404 returned ${r404.status}`);
  console.log('✓ Missing route returned 404');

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

  // 4. Check GET /api/booking-status
  const sRes = await fetch(`${BASE}/api/booking-status?ref=${encodeURIComponent(bData.referenceCode)}`);
  const sData = await sRes.json();
  assert(sRes.status === 200 && sData.ok && sData.bookings.length === 1, `Status lookup failed: ${JSON.stringify(sData)}`);
  assert(sData.bookings[0].referenceCode === bData.referenceCode, 'Ref mismatch');
  assert(!sData.bookings[0].address, 'PII leak: address should not be returned');
  console.log(`✓ GET /api/booking-status passed (masked customer=${sData.bookings[0].customer})`);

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
  assert(unauthRes.status === 401, `Expected 401 unauth, got ${unauthRes.status}`);

  // 8. Admin login + overview + status update + delete (only when ADMIN_PASSWORD provided)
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
  const foundBooking = ovData.bookings.find((x) => x.reference_code === bData.referenceCode);
  assert(foundBooking, 'New booking missing from admin overview');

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
