import { json } from '../../server/order.js';
export async function onRequest({ request, env }) {
  if (request.method !== 'GET') return json({ error: 'روش پشتیبانی نمی‌شود.' }, 405, { Allow: 'GET' });
  if (!env.DB) return json({ mode: 'demo' });
  try {
    await env.DB.prepare('SELECT code FROM orders LIMIT 1').first();
    return json({ mode: 'orders' });
  } catch {
    return json({ mode: 'unavailable' }, 503);
  }
}
