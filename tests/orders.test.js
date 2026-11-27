import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { products, byId, categories, MAX_QTY } from '../public/data/catalog.js';
import { normalizePhone, validateOrder, readJson } from '../server/order.js';
import { onRequest as orderEndpoint } from '../functions/api/orders.js';
import { onRequest as statusEndpoint } from '../functions/api/status.js';

const testPhone = '09' + '0'.repeat(9);
const base = () => ({
  key: crypto.randomUUID(),
  name: 'نمونه محلی',
  phone: testPhone,
  consent: true,
  items: [{ id: products[0].id, qty: 2 }],
  expectedTotal: products[0].price * 2
});
const req = (path, init) => new Request('https://parseh.example' + path, init);
const post = (body, env) =>
  orderEndpoint({
    env,
    request: req('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://parseh.example' },
      body: JSON.stringify(body)
    })
  });

test('all catalogue IDs, categories, covers, prices and local images are usable', () => {
  assert.ok(products.length);
  assert.equal(products.length, byId.size);
  for (const p of products) {
    assert.match(p.id, /^[a-z0-9-]+$/);
    assert.ok(categories.some((c) => c.id === p.category));
    assert.ok(p.price > 0 && Number.isSafeInteger(p.price));
    for (const suffix of ['', '-small'])
      assert.ok(
        fs.existsSync(new URL(`../public/assets/images/${p.image}${suffix}.webp`, import.meta.url))
      );
  }
  for (const c of categories) assert.ok(byId.has(c.cover));
});
test('Iranian numbers accept Latin, Persian and Arabic numerals and country prefix', () => {
  for (const v of [testPhone, '۰۹' + '۰'.repeat(9), '+98 9' + '0'.repeat(9), '٠٩' + '٠'.repeat(9)])
    assert.equal(normalizePhone(v), testPhone);
  for (const v of [null, 123, '091', '12345678900']) assert.equal(normalizePhone(v), '');
});
test('receipt uses server catalogue prices, not item fields supplied by the browser', () => {
  const order = base();
  order.items[0].price = 1;
  const out = validateOrder(order);
  assert.equal(out.total, products[0].price * 2);
  assert.equal(out.items[0].unit_toman, products[0].price);
});
test('unknown, empty, repeated or excessive lines are not orders', () => {
  for (const items of [
    [],
    [{ id: 'not-a-product', qty: 1 }],
    [{ id: products[0].id, qty: 0 }],
    [{ id: products[0].id, qty: MAX_QTY + 1 }],
    [{ id: products[0].id, qty: 1.5 }],
    Array(2).fill({ id: products[0].id, qty: 1 })
  ]) {
    assert.throws(() => validateOrder({ ...base(), items }));
  }
});
test('stale client totals require a new price review', () => {
  assert.throws(() => validateOrder({ ...base(), expectedTotal: 1 }), { status: 409 });
});
test('a valid name, consent, phone and request identifier are required', () => {
  for (const patch of [
    { consent: false },
    { phone: '...' },
    { key: '' },
    { name: ' ' },
    { name: 'ا'.repeat(81) }
  ])
    assert.throws(() => validateOrder({ ...base(), ...patch }));
});
test('body size is bounded even without a Content-Length header', async () => {
  await assert.rejects(readJson(req('/api/orders', { method: 'POST', body: 'a'.repeat(9000) })), {
    status: 413
  });
});
test('unbound store advertises demo, declines real orders and exposes no public order list', async () => {
  const status = await statusEndpoint({ request: req('/api/status'), env: {} });
  assert.deepEqual(await status.json(), { mode: 'demo' });
  assert.equal((await post(base(), {})).status, 503);
  assert.equal((await orderEndpoint({ request: req('/api/orders'), env: {} })).status, 405);
});
test('bound but uninitialised database is unavailable, not demo or success', async () => {
  const r = await statusEndpoint({
    request: req('/api/status'),
    env: {
      DB: {
        prepare() {
          throw new Error('not initialised');
        }
      }
    }
  });
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { mode: 'unavailable' });
});

// SQLite is built into recent Node 22+ releases. Keep the pure-JS suite runnable on Node 20.
let SQLite;
try {
  SQLite = (await import('node:sqlite')).DatabaseSync;
} catch {
  /* optional runtime */
}
test(
  'SQL integration: receipt, idempotency, snapshot, quota, and retry after quota',
  { skip: !SQLite },
  async () => {
    const sql = new SQLite(':memory:');
    try {
      sql.exec(fs.readFileSync(new URL('../database/schema.sql', import.meta.url), 'utf8'));
      const DB = {
        prepare: (s) => ({
          bind: (...v) => ({ first: async () => sql.prepare(s).get(...v) ?? null }),
          first: async () => sql.prepare(s).get() ?? null
        })
      };
      const env = { DB },
        payload = base();
      assert.equal(
        (await (await statusEndpoint({ request: req('/api/status'), env })).json()).mode,
        'orders'
      );
      const a = await post(payload, env),
        b = await post(payload, env);
      assert.equal(a.status, 201);
      assert.equal(b.status, 200);
      const receipt = await a.json();
      assert.deepEqual(await b.json(), receipt);
      assert.match(receipt.code, /^PB-[A-F0-9]{14}$/);
      const snapshot = sql.prepare('SELECT * FROM orders').get();
      assert.equal(snapshot.status, 'requested');
      assert.equal(snapshot.phone, testPhone);
      assert.equal(snapshot.total_toman, payload.expectedTotal);
      assert.equal(JSON.parse(snapshot.items_json)[0].qty, 2);
      assert.equal((await post({ ...payload, name: 'نام دیگر' }, env)).status, 409);
      for (let i = 0; i < 3; i++) assert.equal((await post(base(), env)).status, 201);
      assert.equal((await post(base(), env)).status, 429);
      assert.equal((await post(payload, env)).status, 200);
      assert.equal(sql.prepare('SELECT COUNT(*) n FROM orders').get().n, 4);
    } finally {
      sql.close();
    }
  }
);
