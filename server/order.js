import { byId, MAX_QTY } from '../public/data/catalog.js';

export const json = (data, status = 200, extra = {}) =>
  Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra
    }
  });
export class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function normalizePhone(value) {
  if (typeof value !== 'string' || value.length > 32) return '';
  const digits = value
    .normalize('NFKC')
    .replace(/[۰-۹]/g, (n) => String(n.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (n) => String(n.charCodeAt(0) - 1632))
    .replace(/[\s()-]/g, '')
    .replace(/^(?:\+98|0098)/, '0');
  return /^09\d{9}$/.test(digits) ? digits : '';
}
export function validateOrder(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new InputError('اطلاعات درخواست معتبر نیست.');
  if (
    typeof body.key !== 'string' ||
    !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(body.key)
  )
    throw new InputError('شناسهٔ درخواست معتبر نیست.');
  const name =
    typeof body.name === 'string' ? body.name.normalize('NFKC').trim().replace(/\s+/gu, ' ') : '';
  if (name.length < 2 || name.length > 80 || /[\p{Cc}<>]/u.test(name))
    throw new InputError('نام را بین ۲ تا ۸۰ نویسه وارد کنید.');
  const phone = normalizePhone(body.phone);
  if (!phone) throw new InputError('یک شمارهٔ همراه معتبر ایران وارد کنید.');
  if (body.consent !== true) throw new InputError('رضایت برای تماس دربارهٔ این سفارش لازم است.');
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 30)
    throw new InputError('سبد خرید معتبر نیست.');
  const seen = new Set();
  let total = 0;
  const items = body.items
    .map((line) => {
      const product = byId.get(line?.id);
      if (
        !product ||
        seen.has(line.id) ||
        !Number.isInteger(line.qty) ||
        line.qty < 1 ||
        line.qty > MAX_QTY
      )
        throw new InputError('کالا یا تعداد انتخابی معتبر نیست.');
      seen.add(line.id);
      total += product.price * line.qty;
      return { id: product.id, name: product.name, qty: line.qty, unit_toman: product.price };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  if (!Number.isSafeInteger(body.expectedTotal) || body.expectedTotal !== total)
    throw new InputError('قیمت تغییر کرده است. صفحه را تازه کنید و جمع سبد را دوباره بررسی کنید.', 409);
  return { key: body.key.toLowerCase(), name, phone, items, total };
}
export async function readJson(request) {
  const limit = 8192;
  if (Number(request.headers.get('content-length')) > limit)
    throw new InputError('درخواست بیش از حد بزرگ است.', 413);
  const reader = request.body?.getReader();
  if (!reader) throw new InputError('درخواست خالی است.');
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        throw new InputError('درخواست بیش از حد بزرگ است.', 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(merged));
  } catch {
    throw new InputError('دادهٔ ارسالی خوانا نیست.');
  }
}
export async function saveOrder(db, order) {
  const { key, name, phone, items, total } = order;
  const bytes = new TextEncoder().encode(JSON.stringify([name, phone, items, total]));
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');
  const code = 'PB-' + crypto.randomUUID().replaceAll('-', '').slice(0, 14).toUpperCase();
  // The quota check and insert are one atomic SQLite statement. Retrying a key never creates another order.
  const inserted = await db
    .prepare(
      `INSERT INTO orders (code,request_key,payload_hash,customer_name,phone,items_json,total_toman)
    SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM orders WHERE phone=? AND created_at>=datetime('now','-15 minutes')) < 4
    ON CONFLICT(request_key) DO NOTHING RETURNING code,total_toman`
    )
    .bind(code, key, hash, name, phone, JSON.stringify(items), total, phone)
    .first();
  if (inserted) return json({ code: inserted.code, total: inserted.total_toman }, 201);
  const previous = await db
    .prepare('SELECT code,total_toman,payload_hash FROM orders WHERE request_key=?')
    .bind(key)
    .first();
  if (previous?.payload_hash === hash) return json({ code: previous.code, total: previous.total_toman });
  if (previous) throw new InputError('این شناسه قبلاً برای درخواست دیگری استفاده شده است.', 409);
  return json({ error: 'تعداد درخواست‌ها زیاد است. ۱۵ دقیقهٔ دیگر دوباره تلاش کنید.' }, 429, {
    'Retry-After': '900'
  });
}
