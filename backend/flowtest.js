// End-to-end flow test vs LOCAL backend — mirrors every app screen.
const B = 'http://localhost:5000/api';
const fs = require('fs');
const path = require('path');

// tiny 1px png for uploads
const img = path.join(__dirname, 't.png');
if (!fs.existsSync(img)) {
  fs.writeFileSync(img, Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'));
}
const readImg = () => fs.readFileSync(img);

let pass = 0, fail = 0;
async function step(name, fn) {
  try {
    const extra = await fn();
    pass++;
    console.log('PASS ' + name + (extra ? ' — ' + extra : ''));
  } catch (e) {
    fail++;
    console.log('FAIL ' + name + ' — ' + e.message);
  }
}
async function api(method, p, token, body, files) {
  const h = {};
  if (token) h['Authorization'] = 'Bearer ' + token;
  let b;
  if (files) {
    const f = new FormData();
    for (const [k, v] of Object.entries(body || {})) {
      f.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    }
    for (const [k, v] of Object.entries(files)) {
      if (Array.isArray(v)) v.forEach(x => f.append(k, new Blob([readImg()], { type: 'image/png' }), x));
      else f.append(k, new Blob([readImg()], { type: 'image/png' }), v);
    }
    b = f;
  } else if (body) {
    h['Content-Type'] = 'application/json';
    b = JSON.stringify(body);
  }
  const r = await fetch(B + p, { method, headers: h, body: b });
  const txt = await r.text();
  const j = JSON.parse(txt || '{}');
  if (!r.ok || j.success === false) throw new Error(`HTTP ${r.status}: ${txt.slice(0, 500)}`);
  return j.data;
}

(async () => {
  let C, P, A,PU, svc, prov, req, conv;
  await step('login customer', async () => {
    const d = await api('POST', '/auth/login', null, { phone: '01011112222', password: '123456' });
    C = d.token; return 'token ok';
  });
  await step('login provider', async () => {
    const d = await api('POST', '/auth/login', null, { phone: '01033334444', password: '123456' });
    P = d.token; PU = d.user; return 'token ok';
  });
  await step('login admin', async () => {
    const d = await api('POST', '/auth/login', null, { phone: '01000000001', password: 'admin123' });
    A = d.token; return 'token ok';
  });
  await step('GET /services', async () => {
    const d = await api('GET', '/services', C);
    svc = d[0]; if (!Array.isArray(d) || !d.length) throw new Error('empty');
    return d.length + ' services';
  });
  await step('GET /providers', async () => {
    const d = await api('GET', '/providers?limit=20', C);
    prov = d.providers.find(x => x._id === PU._id) || d.providers[0];
    // service the provider actually offers (test + app must match these)
    svc = prov.services[0];
    if (!svc || !(svc._id || svc)) throw new Error('provider has no services');
    return 'total=' + d.pagination.total + ' picked=' + prov.name;
  });
  await step('GET /providers/:id', async () => {
    const d = await api('GET', '/providers/' + prov._id, C);
    if (!d.name) throw new Error('no name'); return d.name;
  });
  await step('GET /providers/:id/reviews', async () => {
    const d = await api('GET', '/providers/' + prov._id + '/reviews', C);
    return 'ok';
  });
  await step('POST /requests (create wallet)', async () => {
    const d = await api('POST', '/requests', C, {
      providerId: prov._id, serviceId: svc._id || svc,
      description: 'تيست ابلكيشن — تسريب',
      address: { governorate: 'القاهرة', city: 'مدينة نصر', area: 'عاشر', street: '5', building: '12' },
      preferredTime: { date: new Date(Date.now() + 864e5).toISOString(), timeFrom: '14:00', timeTo: '16:00' },
      paymentMethod: 'wallet',
    }, {});
    req = d; return 'id=' + String(d._id).slice(-6);
  });
  await step('customer inspection receipt upload', async () => {
    await api('POST', `/requests/${req._id}/inspection-pay`, C, {}, { receipt: 'r.png' });
    return 'awaiting_confirm';
  });
  await step('admin confirm inspection', async () => {
    await api('PATCH', `/requests/${req._id}/inspection/confirm`, A, {});
    return 'held';
  });
  await step('provider check-in selfie', async () => {
    try {
      await api('POST', '/providers/me/attendance', P, {}, { selfie: 's.png' });
      return 'checked in';
    } catch (e) {
      if (String(e.message).includes('خلاص')) return 'already checked in';
      throw e;
    }
  });
  await step('provider accept', async () => {
    await api('POST', `/requests/${req._id}/accept`, P, {});
    return 'ACCEPTED';
  });
  await step('status ON_THE_WAY + provider arrive', async () => {
    await api('PATCH', `/requests/${req._id}/status`, P, { status: 'ON_THE_WAY' });
    await api('POST', `/requests/${req._id}/arrive`, P, {});
    return 'ARRIVED arrival=pending';
  });
  await step('customer confirmArrival', async () => {
    const d = await api('PATCH', `/requests/${req._id}/confirm-arrival`, C, {});
    if (d.arrivalStatus !== 'confirmed') throw new Error('not confirmed');
    return 'arrival=confirmed';
  });
  await step('provider offerPrice 1000', async () => {
    await api('POST', `/requests/${req._id}/price-offer`, P, { agreedPrice: 1000, reason: 'شامل' });
    return 'offered';
  });
  await step('customer counterPrice 800', async () => {
    await api('POST', `/requests/${req._id}/price-counter`, C, { price: 800, reason: 'غالي' });
    return 'countered';
  });
  await step('provider accept counter', async () => {
    await api('PATCH', `/requests/${req._id}/price-provider-response`, P, { accept: true });
    return 'accepted';
  });
  await step('customer pay receipt + admin hold', async () => {
    await api('POST', `/requests/${req._id}/pay`, C, {}, { receipt: 'p.png' });
    await api('PATCH', `/requests/${req._id}/payment/confirm`, A, {});
    return 'held';
  });
  await step('provider requestStart + customer confirmStart', async () => {
    await api('POST', `/requests/${req._id}/start-request`, P, {});
    const d = await api('PATCH', `/requests/${req._id}/confirm-start`, C, {});
    if (d.status !== 'STARTED') throw new Error('not started');
    return 'STARTED';
  });
  await step('complete with proof photos', async () => {
    await api('POST', `/requests/${req._id}/complete`, P, { note: 'خلص' }, { photos: ['a.png', 'b.png'] });
    return 'COMPLETED';
  });
  await step('customer confirmReceipt', async () => {
    await api('PATCH', `/requests/${req._id}/confirm-receipt`, C, {});
    return 'confirmed';
  });
  await step('customer rating', async () => {
    await api('POST', `/requests/${req._id}/rating`, C, { rating: 5, comment: 'ممتاز' });
    return 'RATED';
  });
  await step('POST /conversations {requestId}', async () => {
    const d = await api('POST', '/conversations', C, { requestId: req._id });
    conv = d; return 'conv=' + String(d._id).slice(-6);
  });
  await step('send + get messages', async () => {
    const f = new FormData(); f.append('text', 'اهلا');
    const r = await fetch(B + `/conversations/${conv._id}/messages`, { method: 'POST', headers: { Authorization: 'Bearer ' + C }, body: f });
    if (!r.ok) throw new Error('send ' + r.status);
    const m = await api('GET', `/conversations/${conv._id}/messages`, C);
    if (!m.messages.length) throw new Error('empty');
    return m.messages.length + ' msgs';
  });
  await step('notifications + read', async () => {
    const n = await api('GET', '/notifications', C);
    if (!n.notifications.length) throw new Error('empty');
    await api('PATCH', '/notifications/read-all', C, {});
    return n.notifications.length + ' notifs';
  });
  await step('provider dashboard endpoints', async () => {
    await api('GET', '/providers/me', P);
    await api('GET', '/providers/dashboard/stats', P);
    await api('GET', '/providers/dashboard/requests/incoming', P);
    await api('PATCH', '/providers/me/availability', P, { availability: 'busy' });
    await api('PATCH', '/providers/me/availability', P, { availability: 'available' });
    return 'ok';
  });
  await step('admin stats + verify queue', async () => {
    await api('GET', '/admin/dashboard/stats', A);
    await api('GET', '/admin/providers?verificationStatus=pending&limit=5', A);
    return 'ok';
  });
  console.log(`\n==== RESULT: ${pass} pass / ${fail} fail ====`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
