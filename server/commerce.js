import { byId } from '../public/data/catalog.js';
import { merchant, sameShopHost, sellerComplete } from '../public/data/business.js';
import { json, InputError, validateOrder, readJson, normalizePhone } from './order.js';
const offline = () =>
  json({ mode: 'unavailable', error: 'فروش مستقیم در این نشانی آماده نیست. سفارش ثبت نشد.' }, 503);
export const saleItem = (p) => !!p && p.sample === false && Number.isSafeInteger(p.price) && p.price > 0;
export function postGuard(request) {
  if (request.method !== 'POST')
    return json({ error: 'فقط POST پذیرفته می‌شود.' }, 405, { Allow: 'POST' });
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin)
    return json({ error: 'مبدأ درخواست معتبر نیست.' }, 403);
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return json({ error: 'نوع داده باید JSON باشد.' }, 415);
}
const ready = (request, env, shop) =>
  !!env.DB && env.SALES_MODE === 'cod' && sellerComplete(shop) && sameShopHost(shop, request.url);
async function hasStockRules(db) {
  const r = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='trigger' AND name IN ('sales_reserve_stock','sales_restore_cancelled','sales_no_reopen')"
    )
    .first();
  return r?.n === 3;
}
export async function codStatus(request, env, shop = merchant) {
  if (!ready(request, env, shop)) return offline();
  try {
    if (!(await hasStockRules(env.DB))) return offline();
    await env.DB.prepare('SELECT code FROM sales LIMIT 1').first();
    const rows = (await env.DB.prepare('SELECT sku,quantity FROM store_inventory').all()).results;
    const stock = Object.fromEntries(
      rows.filter((r) => saleItem(byId.get(r.sku))).map((r) => [r.sku, r.quantity])
    );
    return json({
      mode: 'cod',
      stock,
      shippingToman: shop.shipping.feeToman,
      cities: shop.shipping.cities,
      delivery: shop.shipping.estimate
    });
  } catch {
    return offline();
  }
}
function text(v, min, max) {
  if (typeof v !== 'string') return '';
  const t = v.trim().normalize('NFKC').replace(/\s+/g, ' ');
  return t.length >= min && t.length <= max && !/[\p{Cc}<>]/u.test(t) ? t : '';
}
const ascii = (v) =>
  String(v ?? '')
    .replace(/[۰-۹]/g, (n) => String(n.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (n) => String(n.charCodeAt(0) - 1632));
export function validateSale(body, shop) {
  const order = validateOrder({ ...body, expectedTotal: body?.subtotal });
  if (order.items.some((l) => !saleItem(byId.get(l.id))))
    throw new InputError('کالای نمونه را نمی‌توان به‌صورت واقعی سفارش داد.', 409);
  const city = text(body.city, 1, 80),
    address = text(body.address, 10, 400),
    postal = ascii(body.postal).trim();
  if (!shop.shipping.cities.includes(city) || !address || !/^\d{10}$/.test(postal))
    throw new InputError('شهرِ تحت پوشش، نشانی کامل و کد پستی ۱۰ رقمی را بررسی کنید.');
  const shipping = shop.shipping.feeToman,
    grand = order.total + shipping;
  if (body.expectedTotal !== grand || body.shipping !== shipping || !Number.isSafeInteger(grand))
    throw new InputError('مبلغ ارسال یا جمع کل تغییر کرده؛ سبد را بازبینی کنید.', 409);
  return { ...order, city, address, postal, shipping, grand };
}
export async function recordSale(db, o) {
  const { key, name, phone, city, address, postal, items, total, shipping, grand } = o;
  const fingerprint = Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(
          JSON.stringify([name, phone, city, address, postal, items, total, shipping, grand])
        )
      )
    ),
    (n) => n.toString(16).padStart(2, '0')
  ).join('');
  const code = 'PS-' + crypto.randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase();
  const receipt = (row, st) =>
    json(
      {
        code: row.code,
        subtotal: row.subtotal_toman,
        shipping: row.shipping_toman,
        total: row.total_toman,
        method: 'cod'
      },
      st
    );
  const cols = 'code,subtotal_toman,shipping_toman,total_toman';
  let inserted;
  try {
    inserted = await db
      .prepare(
        `INSERT INTO sales(code,request_key,payload_hash,customer_name,phone,city,address,postal_code,items_json,subtotal_toman,shipping_toman,total_toman)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM sales WHERE phone=? AND created_at>=datetime('now','-15 minutes'))<4
 ON CONFLICT(request_key) DO NOTHING RETURNING ${cols}`
      )
      .bind(
        code,
        key,
        fingerprint,
        name,
        phone,
        city,
        address,
        postal,
        JSON.stringify(items),
        total,
        shipping,
        grand,
        phone
      )
      .first();
  } catch (err) {
    if ([err?.message, err?.cause?.message].some((s) => String(s).includes('OUT_OF_STOCK')))
      throw new InputError('موجودی یک یا چند کالا کافی نیست. تعداد سبد را بازبینی کنید.', 409);
    throw err;
  }
  if (inserted) return receipt(inserted, 201);
  const existing = await db
    .prepare(`SELECT ${cols},payload_hash FROM sales WHERE request_key=?`)
    .bind(key)
    .first();
  if (existing?.payload_hash === fingerprint) return receipt(existing, 200);
  if (existing) throw new InputError('این شناسه برای سفارش دیگری استفاده شده است.', 409);
  return json({ error: 'درخواست‌ها زیاد است. ۱۵ دقیقهٔ دیگر تلاش کنید.' }, 429, {
    'Retry-After': '900'
  });
}
export async function saleEndpoint({ env, request }, shop = merchant) {
  const invalid = postGuard(request);
  if (invalid) return invalid;
  if (!ready(request, env, shop)) return offline();
  try {
    if (!(await hasStockRules(env.DB))) return offline();
    return await recordSale(env.DB, validateSale(await readJson(request), shop));
  } catch (err) {
    return err instanceof InputError
      ? json({ error: err.message }, err.status)
      : json({ error: 'نتیجهٔ ثبت مشخص نیست. با همان مشخصات و همان سبد دوباره تلاش کنید.' }, 503);
  }
}
export async function trackingEndpoint({ request, env }) {
  const invalid = postGuard(request);
  if (invalid) return invalid;
  if (!env.DB) return json({ error: 'در نسخهٔ نمایشی سفارش واقعی برای پیگیری وجود ندارد.' }, 503);
  try {
    const body = await readJson(request),
      code = String(body?.code ?? '')
        .trim()
        .toUpperCase(),
      phone = normalizePhone(body?.phone);
    if (!phone || !/^(?:PB-[A-F0-9]{14}|PS-[A-F0-9]{16})$/.test(code))
      throw new InputError('قالب کد پیگیری یا شمارهٔ همراه معتبر نیست.');
    const sale = code.startsWith('PS-');
    const row = await env.DB.prepare(
      sale
        ? 'SELECT status,total_toman,created_at FROM sales WHERE code=? AND phone=?'
        : 'SELECT status,total_toman,created_at FROM orders WHERE code=? AND phone=?'
    )
      .bind(code, phone)
      .first();
    if (!row) return json({ error: 'سفارشی با این کد و شماره پیدا نشد.' }, 404);
    return json({
      kind: sale ? 'cod' : 'request',
      status: row.status,
      total: row.total_toman,
      created: row.created_at
    });
  } catch (err) {
    return err instanceof InputError
      ? json({ error: err.message }, err.status)
      : json({ error: 'پیگیری موقتاً در دسترس نیست.' }, 503);
  }
}
