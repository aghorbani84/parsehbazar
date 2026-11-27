import { merchant, officialBadge, publicPhone } from '../data/business.js';
for (const el of document.querySelectorAll('[data-business]')) {
  const s = merchant[el.dataset.business];
  if (typeof s === 'string' && s.trim()) el.textContent = s;
}
function contact(selector, text, href) {
  const box = document.querySelector(selector);
  if (!box || !text) return;
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  a.dir = 'ltr';
  box.replaceChildren(a);
}
const phone = publicPhone(merchant.phone);
if (phone) contact('[data-shop-phone]', merchant.phone, 'tel:' + phone);
if (/^\S+@\S+\.\S+$/.test(merchant.email))
  contact(
    '[data-shop-email]',
    merchant.email,
    'mailto:' + encodeURIComponent(merchant.email).replace('%40', '@')
  );
for (const [sel, val] of [
  ['[data-shop-cities]', merchant.shipping.cities.join('، ')],
  ['[data-shop-estimate]', merchant.shipping.estimate],
  [
    '[data-shop-fee]',
    Number.isSafeInteger(merchant.shipping.feeToman)
      ? new Intl.NumberFormat('fa-IR').format(merchant.shipping.feeToman) + ' تومان'
      : ''
  ]
]) {
  const el = document.querySelector(sel);
  if (el && val) el.textContent = val;
}
const badge = officialBadge(merchant, location.href);
if (badge)
  for (const box of document.querySelectorAll('[data-trust-badge]')) {
    const link = document.createElement('a');
    link.href = badge.verify;
    link.target = '_blank';
    link.rel = 'noopener';
    link.referrerPolicy = 'origin';
    link.className = 'official-seal';
    const image = document.createElement('img');
    image.src = badge.image;
    image.alt = 'استعلام در سامانهٔ رسمی اینماد';
    image.referrerPolicy = 'origin';
    image.loading = 'lazy';
    if (badge.code) image.setAttribute('code', badge.code);
    link.append(image, document.createTextNode('مشاهدهٔ شناسنامهٔ کسب‌وکار در سامانهٔ اینماد ↗'));
    box.replaceChildren(link);
    box.hidden = false;
  }
