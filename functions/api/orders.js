import { json, InputError, readJson, validateOrder, saveOrder } from '../../server/order.js';

export async function onRequest({ request, env }) {
  if (request.method !== 'POST')
    return json({ error: 'فقط درخواست POST پذیرفته می‌شود.' }, 405, { Allow: 'POST' });
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin)
    return json({ error: 'مبدأ درخواست پذیرفته نشد.' }, 403);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return json({ error: 'نوع داده باید JSON باشد.' }, 415);
  if (env.SALES_MODE && !['cod', 'quote'].includes(env.SALES_MODE))
    return json({ error: 'دریافت درخواست واقعی فعال نیست.' }, 503);
  if (env.SALES_MODE === 'cod')
    return json({ error: 'فروشگاه در حالت پرداخت در محل است؛ صفحه را تازه کنید.' }, 409);
  if (!env.DB) return json({ error: 'ثبت سفارش واقعی در نسخهٔ نمایشی فعال نیست.' }, 503);
  try {
    return await saveOrder(env.DB, validateOrder(await readJson(request)));
  } catch (error) {
    if (error instanceof InputError) return json({ error: error.message }, error.status);
    // Never log request bodies, names or mobile numbers.
    return json({ error: 'نتیجهٔ ثبت مشخص نیست. با همین سبد دوباره تلاش کنید.' }, 503);
  }
}
