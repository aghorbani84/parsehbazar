import { codStatus } from '../../server/commerce.js';
import { json } from '../../server/order.js';
export async function onRequest({ request, env }) {
  if (request.method !== 'GET') return json({ error: 'روش پشتیبانی نمی‌شود.' }, 405, { Allow: 'GET' });
  if (env.SALES_MODE === 'demo') return json({ mode: 'demo' });
  if (env.SALES_MODE && !['cod', 'quote'].includes(env.SALES_MODE))
    return json({ mode: 'unavailable' }, 503);
  if (env.SALES_MODE === 'cod') return codStatus(request, env);
  if (!env.DB) return json({ mode: 'demo' });
  try {
    await env.DB.prepare('SELECT code FROM orders LIMIT 1').first();
    return json({ mode: 'orders' });
  } catch {
    return json({ mode: 'unavailable' }, 503);
  }
}
