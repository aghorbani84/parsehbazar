import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { byId } from '../public/data/catalog.js';
import { merchant, officialBadge, sellerComplete } from '../public/data/business.js';
import { saleEndpoint, trackingEndpoint, codStatus, validateSale } from '../server/commerce.js';
const host = 'https://merchant.example.test',
  testShop = {
    ...merchant,
    domain: 'merchant.example.test',
    publicName: 'QA',
    about: 'QA shop',
    phone: '09000000000',
    email: 'sales@example.test',
    address: 'test address',
    shipping: { cities: ['شهر تست'], feeToman: 45000, estimate: 'زمان آزمایشی' },
    returns: 'test',
    warranty: 'test',
    terms: 'test',
    privacy: 'test'
  };
const sku = 'qa-fixture-ssd',
  other = 'qa-fixture-ram';
byId.set(sku, { id: sku, name: 'QA storage', price: 4800000, sample: true });
byId.set(other, { id: other, name: 'QA memory', price: 2900000, sample: true });
const unit = byId.get(sku).price;
const phone = '09' + '0'.repeat(9);
const payload = () => ({
  key: crypto.randomUUID(),
  items: [{ id: sku, qty: 2 }],
  consent: true,
  phone,
  name: 'سفارش آزمایشی',
  city: 'شهر تست',
  address: 'نشانی آزمایشی فروشگاه',
  postal: '۱۱۱۱۱۱۱۱۱۱',
  subtotal: unit * 2,
  shipping: 45000,
  expectedTotal: unit * 2 + 45000
});
const post = (path, v) =>
  new Request(host + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: host },
    body: JSON.stringify(v)
  });
test('merchant demo has no public seal or sales permission; exact HTTPS origin and matching official IDs required', () => {
  assert.equal(sellerComplete({ ...testShop, publicName: '' }), false);
  assert.equal(sellerComplete(testShop), true);
  assert.equal(officialBadge({ ...testShop, enamad: { verifyUrl: '', imageUrl: '' } }, host), null);
  const badge = {
    ...testShop,
    enamad: {
      verifyUrl: 'https://trustseal.enamad.ir/?id=123&Code=test-fixture',
      imageUrl: 'https://trustseal.enamad.ir/logo.aspx?id=123&Code=test-fixture',
      code: 'test-fixture'
    }
  };
  assert.ok(officialBadge(badge, host));
  assert.equal(officialBadge(badge, 'https://another.example.test'), null);
  assert.equal(officialBadge(badge, host.replace('https:', 'http:')), null);
  for (const imageUrl of [
    'https://assets.example.test/logo.png',
    'https://trustseal.enamad.ir/logo.aspx?id=321'
  ])
    assert.equal(officialBadge({ ...badge, enamad: { ...badge.enamad, imageUrl } }, host), null);
});
test('COD stays closed without explicit merchant, database and hostname; default samples cannot be purchased', async () => {
  assert.equal(
    (await saleEndpoint({ request: post('/api/sales', payload()), env: {} }, testShop)).status,
    503
  );
  assert.throws(() => validateSale(payload(), testShop), { status: 409 });
  assert.equal(
    (
      await codStatus(
        new Request('https://preview.example.test'),
        { SALES_MODE: 'cod', DB: {} },
        testShop
      )
    ).status,
    503
  );
});
let SQLite;
try {
  SQLite = (await import('node:sqlite')).DatabaseSync;
} catch {}
function d1(sql) {
  return {
    prepare: (q) => ({
      first: async () => sql.prepare(q).get() || null,
      all: async () => ({ results: sql.prepare(q).all() }),
      bind: (...v) => ({ first: async () => sql.prepare(q).get(...v) || null })
    })
  };
}
const sqlfile = (f) => fs.readFileSync(new URL('../database/' + f, import.meta.url), 'utf8');
test(
  'COD lifecycle: totals, mixed cart rollback, single reservation, retry, authenticated tracking, and one-time stock restore',
  { skip: !SQLite },
  async () => {
    const sql = new SQLite(':memory:'),
      DB = d1(sql),
      env = { SALES_MODE: 'cod', DB },
      place = (v) => saleEndpoint({ env, request: post('/api/sales', v) }, testShop);
    const p = byId.get(sku),
      q = byId.get(other),
      old1 = p.sample,
      old2 = q.sample;
    try {
      sql.exec(sqlfile('schema.sql'));
      sql.exec(sqlfile('sales-v2.sql'));
      sql.exec(sqlfile('sales-v2.sql'));
      p.sample = false;
      q.sample = false;
      sql.prepare('INSERT INTO store_inventory VALUES(?,?)').run(sku, 2);
      const mode = await (await codStatus(new Request(host), env, testShop)).json();
      assert.equal(mode.mode, 'cod');
      assert.equal(mode.stock[sku], 2);
      assert.equal(mode.shippingToman, 45000);
      const b = payload();
      assert.equal((await place({ ...b, expectedTotal: 1 })).status, 409);
      assert.equal((await place({ ...b, city: 'خارج از پوشش' })).status, 400);
      assert.equal((await place({ ...b, postal: '۱۲۳' })).status, 400);
      const mixed = {
        ...b,
        items: [...b.items, { id: other, qty: 1 }],
        subtotal: b.subtotal + q.price,
        expectedTotal: b.expectedTotal + q.price
      };
      assert.equal((await place(mixed)).status, 409);
      assert.equal(sql.prepare('SELECT quantity FROM store_inventory').get().quantity, 2);
      assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM sales').get().n, 0);
      const r = await place(b);
      assert.equal(r.status, 201);
      const receipt = await r.json();
      assert.equal(receipt.total, b.expectedTotal);
      assert.match(receipt.code, /^PS-[A-F0-9]{16}$/);
      assert.equal(sql.prepare('SELECT quantity FROM store_inventory').get().quantity, 0);
      const retry = await place(b);
      assert.equal(retry.status, 200);
      assert.deepEqual(await retry.json(), receipt);
      assert.equal((await place({ ...b, postal: '2222222222' })).status, 409);
      assert.equal((await place(payload())).status, 409);
      const track = async (phone) =>
        trackingEndpoint({ env, request: post('/api/track', { code: receipt.code, phone }) });
      assert.equal((await track('09' + '1'.repeat(9))).status, 404);
      const progress = await (await track(phone)).json();
      assert.equal(progress.status, 'placed');
      assert.deepEqual(Object.keys(progress).sort(), ['created', 'kind', 'status', 'total']);
      sql.prepare("UPDATE sales SET status='cancelled' WHERE code=?").run(receipt.code);
      sql.prepare("UPDATE sales SET status='cancelled' WHERE code=?").run(receipt.code);
      assert.equal(sql.prepare('SELECT quantity FROM store_inventory').get().quantity, 2);
      assert.throws(() => sql.exec("UPDATE sales SET status='packed'"));
      sql.exec('DROP TRIGGER sales_reserve_stock');
      assert.equal((await place(payload())).status, 503);
    } finally {
      p.sample = old1;
      q.sample = old2;
      sql.close();
    }
  }
);
