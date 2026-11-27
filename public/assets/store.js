import { products, categories, byId, MAX_QTY } from '../data/catalog.js';

const $ = (q) => document.querySelector(q);
const e = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const ic = (name) => `<svg class="ic" aria-hidden="true"><use href="/assets/icons.svg#${name}"/></svg>`;
const fa = new Intl.NumberFormat('fa-IR');
const n = (v) => fa.format(v);
const money = (v) => `<span class="price">${n(v)} <small>تومان</small></span>`;
const catOf = (p) => categories.find((c) => c.id === p.category)?.name || '';
const img = (p, small = false) => `/assets/images/${p.image}${small ? '-small' : ''}.webp`;
const norm = (x) =>
  String(x)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[\s\u200c\u200d]+/g, ' ')
    .trim();
const matches = (p, q) =>
  norm(q)
    .split(' ')
    .filter(Boolean)
    .every((t) => norm([p.name, catOf(p), p.color, p.material, p.id].join(' ')).includes(t));
function readStore(which, key, fallback) {
  try {
    return JSON.parse(window[which].getItem('parseh.v1.' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function writeStore(which, key, value) {
  try {
    if (value === null) window[which].removeItem('parseh.v1.' + key);
    else window[which].setItem('parseh.v1.' + key, JSON.stringify(value));
  } catch {
    /* Privacy mode: keep working in memory. */
  }
}
function loadCart() {
  const value = readStore('localStorage', 'bag', []);
  return new Map(
    (Array.isArray(value) ? value : []).filter(
      (a) => Array.isArray(a) && byId.has(a[0]) && Number.isInteger(a[1]) && a[1] > 0 && a[1] <= MAX_QTY
    )
  );
}
function loadSaved() {
  const value = readStore('localStorage', 'saved', []);
  return new Set((Array.isArray(value) ? value : []).filter((id) => byId.has(id)));
}
let cart = loadCart(),
  saved = loadSaved(),
  category = 'all',
  query = '',
  onlySaved = false,
  sort = 'curated';
let view = '',
  detailId = null,
  detailQty = 1,
  checkoutMode = null,
  busy = false,
  version = 0,
  requestMemo = null;
const panel = $('#panel'),
  body = $('#panel-body'),
  toastNode = $('#toast');
const cartCount = () => [...cart.values()].reduce((s, x) => s + x, 0);
const total = () => [...cart].reduce((s, [id, q]) => s + byId.get(id).price * q, 0);
const lines = () => [...cart].map(([id, qty]) => ({ id, qty })).sort((a, b) => a.id.localeCompare(b.id));
const signature = () => JSON.stringify([lines(), total()]);
function resetKey() {
  requestMemo = null;
  writeStore('sessionStorage', 'attempt', null);
}
function saveCart() {
  writeStore('localStorage', 'bag', [...cart]);
  resetKey();
  drawCounts();
}
function orderKey() {
  const sig = signature();
  const last = requestMemo || readStore('sessionStorage', 'attempt', null);
  if (last?.sig === sig && typeof last.key === 'string') return last.key;
  requestMemo = { sig, key: crypto.randomUUID() };
  writeStore('sessionStorage', 'attempt', requestMemo);
  return requestMemo.key;
}
function drawCounts() {
  $('#bag-count').textContent = n(cartCount());
  $('.bag-btn').setAttribute('aria-label', `نمایش سبد خرید، ${n(cartCount())} کالا`);
  $('#saved-dot').hidden = !saved.size;
}
let toastTimer;
function toast(text, cartLink = false) {
  clearTimeout(toastTimer);
  (panel.open ? panel : document.body).appendChild(toastNode);
  toastNode.innerHTML = `${ic('check')}<span>${e(text)}</span>${cartLink ? '<button class="toast-action" data-do="cart">دیدن سبد</button>' : ''}`;
  toastNode.hidden = false;
  toastTimer = setTimeout(() => {
    toastNode.hidden = true;
  }, 3500);
}
function hideToast() {
  clearTimeout(toastTimer);
  toastNode.hidden = true;
}
function setPanel(type, title, kicker, html, shape = '') {
  hideToast();
  const opening = !panel.open;
  const changed = view !== type;
  view = type;
  version++;
  panel.className = 'panel ' + shape;
  $('#panel-title').textContent = title;
  $('#panel-kicker').textContent = kicker;
  body.innerHTML = html;
  if (opening) {
    panel.showModal();
    document.body.classList.add('modal-open');
  }
  if (changed || opening) {
    body.scrollTop = 0;
    $('#panel-title').focus({ preventScroll: true });
  }
}
function closePanel() {
  if (panel.open && !busy) panel.close();
}
panel.addEventListener('close', () => {
  view = '';
  version++;
  document.body.classList.remove('modal-open');
  hideToast();
  document.body.appendChild(toastNode);
});
panel.addEventListener('cancel', (event) => {
  if (busy) event.preventDefault();
});
// Search inputs consume Escape by default. Close the modal consistently from any field.
panel.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    if (!busy) closePanel();
  }
});
panel.addEventListener('click', (event) => {
  if (event.target === panel) {
    const r = panel.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      closePanel();
  }
});
function goShop() {
  closePanel();
  $('#shop').scrollIntoView({ block: 'start' });
}
function clearCriteria() {
  category = 'all';
  onlySaved = false;
  query = '';
}
$('#filters').innerHTML = [{ id: 'all', name: 'همهٔ کالاها', icon: 'grid' }, ...categories]
  .map(
    (c) =>
      `<button class="filter" type="button" data-do="filter" data-cat="${c.id}" aria-pressed="false">${ic(c.icon)}${e(c.name)}</button>`
  )
  .join('');
function card(p, index) {
  return `<article class="product" data-product="${p.id}"><div class="product-visual"><button class="image-btn" data-do="detail" data-id="${p.id}" aria-label="جزئیات ${e(p.name)}"><img src="${img(p, true)}" srcset="${img(p, true)} 420w, ${img(p)} 760w" sizes="(max-width:720px) 45vw,(min-width:1450px) 424px,31vw" width="760" height="760" loading="${index < 3 ? 'eager' : 'lazy'}" decoding="async" alt="${e(p.name + '، ' + p.color)}"></button>${p.badge ? `<span class="badge">${ic('spark')}${e(p.badge)}</span>` : ''}<button class="fav-btn" aria-label="نشان کردن ${e(p.name)}" data-do="fav" data-id="${p.id}" aria-pressed="${saved.has(p.id)}">${ic('heart')}</button></div><div class="product-body"><span class="product-meta"><i></i>${e(catOf(p))}</span><h3><button class="product-title" data-do="detail" data-id="${p.id}">${e(p.name)}</button></h3><div class="product-bottom">${money(p.price)}<button class="add-btn" data-do="add" data-id="${p.id}" aria-label="افزودن ${e(p.name)} به سبد خرید">${ic('plus')}</button></div></div></article>`;
}
function drawGrid() {
  const found = products.filter(
    (p) =>
      (category === 'all' || p.category === category) &&
      (!onlySaved || saved.has(p.id)) &&
      matches(p, query)
  );
  if (sort === 'low') found.sort((a, b) => a.price - b.price);
  if (sort === 'high') found.sort((a, b) => b.price - a.price);
  if (sort === 'name') found.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
  document
    .querySelectorAll('.filter')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === category)));
  $('#catalog-title').textContent = onlySaved
    ? 'نشان‌شده‌ها'
    : query
      ? 'نتیجهٔ جست‌وجو'
      : 'ویترین بازار';
  $('#result-count').textContent = `${n(found.length)} کالا`;
  const criteria = $('#criteria');
  criteria.hidden = !query && !onlySaved;
  criteria.innerHTML =
    (query
      ? `<button class="criterion" data-do="clear-query">${ic('close')}جست‌وجو: ${e(query)}</button>`
      : '') +
    (onlySaved
      ? `<button class="criterion" data-do="clear-saved">${ic('close')}فقط نشان‌شده‌ها</button>`
      : '');
  $('#products').innerHTML = found.length
    ? found.map(card).join('')
    : `<div class="empty-grid"><span class="empty-icon">${ic(onlySaved ? 'heart' : 'search')}</span><h3>${onlySaved ? 'اینجا هنوز خالی است.' : 'کالایی با این مشخصات پیدا نشد.'}</h3><p>${onlySaved ? 'قلب کنار کالاهای دلخواه را بزنید تا اینجا پیدایشان کنید.' : 'نام دیگری را امتحان کنید یا فیلترها را بردارید.'}</p><button class="btn secondary" data-do="all">دیدن همهٔ کالاها</button></div>`;
}
function toggleFavorite(id) {
  if (!byId.has(id)) return;
  const added = !saved.has(id);
  if (added) saved.add(id);
  else saved.delete(id);
  writeStore('localStorage', 'saved', [...saved]);
  drawCounts();
  if (onlySaved) drawGrid();
  else
    document
      .querySelectorAll(`[data-do="fav"][data-id="${id}"]`)
      .forEach((b) => b.setAttribute('aria-pressed', String(added)));
  toast(added ? 'به نشان‌شده‌ها اضافه شد.' : 'از نشان‌شده‌ها برداشته شد.');
}
function add(id, qty = 1) {
  const p = byId.get(id);
  if (!p) return false;
  const current = cart.get(id) || 0;
  if (current + qty > MAX_QTY) {
    toast(`حداکثر ${n(MAX_QTY)} عدد از هر کالا در سبد جا می‌گیرد.`);
    return false;
  }
  cart.set(id, current + qty);
  saveCart();
  return true;
}
function stepper(id, qty, scope, max = MAX_QTY) {
  return `<span class="stepper" aria-label="تعداد ${e(byId.get(id).name)}"><button type="button" data-do="${scope}-inc" data-id="${id}" aria-label="افزایش تعداد" ${qty >= max ? 'disabled' : ''}>${ic('plus')}</button><b>${n(qty)}</b><button type="button" data-do="${scope}-dec" data-id="${id}" aria-label="کاهش تعداد" ${qty <= 1 ? 'disabled' : ''}>${ic('minus')}</button></span>`;
}
function showDetail(id, keep = false) {
  const p = byId.get(id);
  if (!p) return;
  if (!keep) detailQty = 1;
  detailId = id;
  const room = MAX_QTY - (cart.get(id) || 0);
  detailQty = Math.min(detailQty, Math.max(1, room));
  setPanel(
    'detail',
    p.name,
    'OBJECT NOTES',
    `<div class="detail-wrap"><img class="detail-image" src="${img(p)}" alt="${e(p.name + '، ' + p.color)}"><div class="detail-copy"><span class="detail-cat">${ic('spark')}${e(catOf(p))}</span><p>${e(p.description)}</p><dl class="specs"><div><dt>جنس</dt><dd>${e(p.material)}</dd></div><div><dt>رنگ</dt><dd>${e(p.color)}</dd></div><div><dt>اندازه</dt><dd>${e(p.size)}</dd></div></dl><details class="care"><summary>راهنمای نگهداری</summary><p>${e(p.care)}</p></details><div class="detail-bottom">${money(p.price)}${stepper(id, detailQty, 'detail', room)}</div><div class="detail-actions"><button class="btn primary" data-do="detail-add" data-id="${id}" ${room === 0 ? 'disabled' : ''}>${ic('bag')}${room === 0 ? 'حداکثر تعداد در سبد است' : 'افزودن به سبد خرید'}</button><button class="save-detail" data-do="fav" data-id="${id}" aria-label="نشان کردن ${e(p.name)}" aria-pressed="${saved.has(id)}">${ic('heart')}</button></div></div></div>`,
    'wide'
  );
}
function showCollections() {
  setPanel(
    'collections',
    'مجموعه‌های پارسه',
    'THE COLLECTIONS',
    `<div class="collection-list">${categories.map((c) => `<button class="collection-tile" data-do="choose-cat" data-cat="${c.id}"><img src="${img(byId.get(c.cover), true)}" alt=""><span><b>${e(c.name)}</b><small>${e(c.description)} · ${n(products.filter((p) => p.category === c.id).length)} کالا</small></span></button>`).join('')}</div>`
  );
}
function showMenu() {
  setPanel(
    'menu',
    'در بازار بگردید',
    'PARSEHBAZAR',
    `<nav class="menu-list" aria-label="فهرست موبایل"><button data-do="all">${ic('grid')}فروشگاه</button><button data-do="collections">${ic('vase')}مجموعه‌ها</button><button data-do="saved">${ic('heart')}نشان‌شده‌ها (${n(saved.size)})</button><button data-do="story">${ic('book')}داستان پارسه</button><button data-do="guide">${ic('help')}راهنمای سفارش</button></nav>`
  );
}
function showSearch() {
  setPanel(
    'search',
    'در بازار چه می‌گردید؟',
    'FIND AN OBJECT',
    `<form id="search-form"><label class="search-box">${ic('search')}<input id="query" type="search" aria-label="نام کالا، جنس یا دسته" placeholder="نام کالا، جنس یا دسته…" maxlength="100" autocomplete="off" value="${e(query)}"></label><div id="search-results" class="search-results"></div></form>`
  );
  drawSearch();
  $('#query').focus();
  $('#query').select();
}
function drawSearch() {
  const term = $('#query').value;
  const found = products.filter((p) => matches(p, term));
  $('#search-results').innerHTML =
    `<p class="subtle" aria-live="polite">${term ? 'نتیجه‌ها' : 'پیشنهادهای بازار'} · ${n(found.length)} کالا</p>` +
    (found.length
      ? found
          .slice(0, 4)
          .map(
            (p) =>
              `<button type="button" class="search-line" data-do="detail" data-id="${p.id}"><img src="${img(p, true)}" alt=""><span><b>${e(p.name)}</b>${money(p.price)}</span>${ic('arrow-left')}</button>`
          )
          .join('') +
        `<button type="submit" class="btn secondary search-all">دیدن ${n(found.length)} کالا در ویترین ${ic('arrow-left')}</button>`
      : '<p class="mini-empty">نتیجه‌ای پیدا نشد. «سفال» یا «چوب» را امتحان کنید.</p>');
}
function showCart() {
  let html;
  if (!cart.size)
    html = `<div class="empty-state"><span class="empty-icon">${ic('bag')}</span><h3>سبدت هنوز خالی است.</h3><p>از ویترین، چیزی که به خانه‌ات می‌آید انتخاب کن.</p><button class="btn primary" data-do="all">گشتن در بازار ${ic('arrow-left')}</button></div>`;
  else
    html = `<div class="cart-list">${[...cart]
      .map(([id, qty]) => {
        const p = byId.get(id);
        return `<div class="cart-line"><img src="${img(p, true)}" alt="${e(p.name)}"><div><div class="cart-name-row"><b>${e(p.name)}</b><button class="remove-btn" data-do="remove" data-id="${id}" aria-label="حذف ${e(p.name)}">${ic('trash')}</button></div><span class="subtle">${e(p.color)}</span><div class="cart-line-bottom">${stepper(id, qty, 'cart')}${money(qty * p.price)}</div></div></div>`;
      })
      .join(
        ''
      )}</div><div class="cart-foot"><div class="totals-line"><span>جمع کالاها</span>${money(total())}</div><p class="order-hint">هزینهٔ ارسال در این مبلغ نیست و پیش از نهایی شدن سفارش مشخص می‌شود.</p><button class="btn primary full" data-do="checkout">بررسی سفارش ${ic('arrow-left')}</button><button class="text-link back-link" data-do="close">ادامهٔ خرید</button></div>`;
  setPanel('cart', `سبد خرید (${n(cartCount())})`, 'SHOPPING BAG', html, 'drawer');
}
const summary = () =>
  `<div class="checkout-summary">${lines()
    .map(
      (l) =>
        `<div class="summary-item"><span>${e(byId.get(l.id).name)} × ${n(l.qty)}</span><span>${n(byId.get(l.id).price * l.qty)} تومان</span></div>`
    )
    .join(
      ''
    )}<div class="totals-line"><span>جمع کالاها</span>${money(total())}</div><p class="subtle">بدون هزینهٔ ارسال</p></div>`;
async function showCheckout() {
  if (!cart.size) {
    showCart();
    return;
  }
  checkoutMode = null;
  setPanel(
    'loading',
    'بررسی سفارش',
    'CHECKOUT',
    '<p class="info-note" role="status">در حال بررسی امکان ثبت سفارش…</p>',
    'drawer'
  );
  const run = version;
  try {
    const r = await fetch('/api/status', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const data = await r.json();
    if (!r.ok || !['demo', 'orders'].includes(data.mode)) throw Error();
    if (version !== run || !panel.open) return;
    checkoutMode = data.mode;
    if (data.mode === 'demo')
      setPanel(
        'checkout',
        'بررسی سبد نمونه',
        'DEMO CHECKOUT',
        `${summary()}<div class="info-note"><strong>این فروشگاه در حالت نمایشی است.</strong>می‌توانید رسید نمونه را ببینید. اطلاعات تماس نمی‌گیریم، سفارشی ذخیره نمی‌شود و پرداختی در کار نیست.</div><div class="cart-foot"><button class="btn primary full" data-do="demo-submit">ساخت رسید نمونه ${ic('arrow-left')}</button><button class="text-link back-link" data-do="cart">بازگشت به سبد</button></div>`,
        'drawer'
      );
    else
      setPanel(
        'checkout',
        'ثبت درخواست سفارش',
        'ORDER REQUEST',
        `${summary()}<form id="order-form" class="fields"><p class="info-note">این درخواست پرداخت آنلاین نیست. موجودی و هزینهٔ ارسال پس از بررسی و تماس فروشگاه مشخص می‌شود.</p><label class="field">نام و نام خانوادگی<input name="name" autocomplete="name" minlength="2" maxlength="80" required placeholder="نام تحویل‌گیرنده"></label><label class="field">شمارهٔ همراه<input name="phone" type="tel" autocomplete="tel" inputmode="tel" dir="ltr" maxlength="32" placeholder="09…" required></label><label class="consent"><input name="consent" type="checkbox" required><span>با ثبت نام و شمارهٔ همراه برای پیگیری همین سفارش موافقم.</span></label><p id="form-error" class="form-error" role="alert" hidden></p><button id="submit-order" class="btn primary full" type="submit">ثبت درخواست ${ic('arrow-left')}</button></form><button class="text-link back-link" data-do="cart">بازگشت به سبد</button>`,
        'drawer'
      );
  } catch {
    if (version === run && panel.open)
      setPanel(
        'offline',
        'ثبت سفارش در دسترس نیست',
        'CHECKOUT',
        `<p class="info-note">نتوانستیم به بخش سفارش‌ها وصل شویم. سبد خرید شما حفظ شده است.</p><button class="btn secondary full back-link" data-do="checkout">تلاش دوباره</button><button class="text-link back-link" data-do="cart">بازگشت به سبد</button>`,
        'drawer'
      );
  }
}
function showReceipt(code, amount, demo) {
  setPanel(
    'receipt',
    demo ? 'رسید نمایشی' : 'درخواست ثبت شد',
    demo ? 'SAMPLE RECEIPT' : 'ORDER RECEIPT',
    `<div class="receipt"><span class="empty-icon">${ic('check')}</span><h3>${demo ? 'این یک رسید نمونه است.' : 'شمارهٔ پیگیری شما'}</h3><code class="receipt-code" dir="ltr">${e(code)}</code><div>${money(amount)}</div><p>${demo ? 'هیچ سفارشی به فروشگاه ارسال نشده و پولی پرداخت نشده است.' : 'این کد را نگه دارید. فروشگاه برای تأیید درخواست با شمارهٔ ثبت‌شده تماس می‌گیرد. پرداختی انجام نشده است.'}</p><button class="btn primary" data-do="all">بازگشت به بازار ${ic('arrow-left')}</button></div>`
  );
}
async function submitOrder(form) {
  if (busy || checkoutMode !== 'orders' || !cart.size) return;
  const priorSig = signature();
  const fields = new FormData(form);
  const error = $('#form-error');
  const submit = $('#submit-order');
  error.hidden = true;
  busy = true;
  submit.disabled = true;
  submit.textContent = 'در حال ثبت…';
  $('.close-btn').disabled = true;
  try {
    const payload = {
      key: orderKey(),
      name: fields.get('name'),
      phone: fields.get('phone'),
      consent: fields.get('consent') === 'on',
      items: lines(),
      expectedTotal: total()
    };
    const r = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(14000)
    });
    const result = await r.json();
    if (!r.ok) throw Error(result.error || 'نتیجهٔ درخواست مشخص نیست. دوباره تلاش کنید.');
    if (!/^PB-[A-F0-9]{14}$/.test(result.code) || result.total !== payload.expectedTotal)
      throw Error('پاسخ ثبت قابل تأیید نبود؛ با همین اطلاعات دوباره تلاش کنید.');
    busy = false;
    if (priorSig === signature()) {
      cart.clear();
      saveCart();
    }
    showReceipt(result.code, result.total, false);
  } catch (err) {
    error.textContent =
      err instanceof TypeError || err.name === 'TimeoutError'
        ? 'اتصال برقرار نشد. سبد حفظ شده؛ با همین اطلاعات دوباره تلاش کنید.'
        : err.message;
    error.hidden = false;
  } finally {
    busy = false;
    $('.close-btn').disabled = false;
    submit.disabled = false;
    submit.innerHTML = `ثبت درخواست ${ic('arrow-left')}`;
  }
}
function showGuide() {
  setPanel(
    'guide',
    'راهنمای سفارش',
    'HOW IT WORKS',
    `<div class="guide-list"><div><strong>۱. انتخاب از ویترین</strong><p>روی تصویر هر کالا بزنید تا جنس، اندازه و روش نگهداری را ببینید. با علامت به‌علاوه آن را به سبد اضافه کنید.</p></div><div><strong>۲. بررسی سبد</strong><p>تعداد را تغییر دهید و جمع کالاها را ببینید. همهٔ قیمت‌ها به تومان هستند و هزینهٔ ارسال جداگانه مشخص می‌شود.</p></div><div><strong>۳. درخواست، نه پرداخت</strong><p>در حالت نمایشی فقط یک رسید نمونه می‌گیرید. در حالت ثبت سفارش، نام و شمارهٔ همراه برای پیگیری درخواست ذخیره می‌شود. این سایت اطلاعات بانکی نمی‌گیرد.</p></div></div>`
  );
}
function showPrivacy() {
  setPanel(
    'privacy',
    'حریم خصوصی',
    'PRIVACY',
    `<div class="prose"><p>سبد خرید و کالاهای نشان‌شده فقط در حافظهٔ همین مرورگر می‌مانند. با حذف داده‌های سایت می‌توانید آن‌ها را پاک کنید.</p><p>در حالت نمایشی اطلاعات شخصی دریافت نمی‌شود. در حالت ثبت سفارش، نام، شمارهٔ همراه و اقلام سفارش پس از تأیید شما در پایگاه دادهٔ فروشگاه ثبت می‌شود. سفارش‌ها فهرست عمومی ندارند.</p><p>این نسخه ردیاب تبلیغاتی، درگاه پرداخت و فرم اطلاعات کارت بانکی ندارد.</p></div>`
  );
}
function focusAfter(selector) {
  const target = panel.querySelector(selector);
  if (target && !target.disabled) target.focus({ preventScroll: true });
  else $('#panel-title').focus({ preventScroll: true });
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-do]');
  if (!b || b.disabled || busy) return;
  ev.preventDefault();
  const a = b.dataset.do,
    id = b.dataset.id;
  switch (a) {
    case 'close':
      closePanel();
      break;
    case 'search':
      showSearch();
      break;
    case 'menu':
      showMenu();
      break;
    case 'collections':
      showCollections();
      break;
    case 'guide':
      showGuide();
      break;
    case 'privacy':
      showPrivacy();
      break;
    case 'story':
      closePanel();
      $('#story').scrollIntoView();
      break;
    case 'all':
      clearCriteria();
      drawGrid();
      goShop();
      break;
    case 'saved':
      clearCriteria();
      onlySaved = true;
      drawGrid();
      goShop();
      break;
    case 'clear-query':
      query = '';
      drawGrid();
      break;
    case 'clear-saved':
      onlySaved = false;
      drawGrid();
      break;
    case 'choose-cat':
      clearCriteria();
      category = b.dataset.cat;
      drawGrid();
      goShop();
      break;
    case 'filter':
      category = b.dataset.cat;
      drawGrid();
      break;
    case 'detail':
      showDetail(id);
      break;
    case 'fav':
      toggleFavorite(id);
      break;
    case 'add':
      if (add(id)) toast(`${byId.get(id).name} به سبد اضافه شد.`, true);
      break;
    case 'detail-inc':
    case 'detail-dec':
      detailQty += a === 'detail-inc' ? 1 : -1;
      showDetail(detailId, true);
      focusAfter(`[data-do="${a}"]`);
      break;
    case 'detail-add':
      if (add(id, detailQty)) showCart();
      break;
    case 'cart':
      showCart();
      break;
    case 'cart-inc':
    case 'cart-dec':
      if (cart.has(id)) {
        cart.set(id, Math.max(1, Math.min(MAX_QTY, cart.get(id) + (a === 'cart-inc' ? 1 : -1))));
        saveCart();
        showCart();
        focusAfter(`[data-do="${a}"][data-id="${id}"]`);
      }
      break;
    case 'remove':
      cart.delete(id);
      saveCart();
      showCart();
      $('#panel-title').focus({ preventScroll: true });
      break;
    case 'checkout':
      showCheckout();
      break;
    case 'demo-submit':
      if (checkoutMode === 'demo' && view === 'checkout' && cart.size) {
        const amount = total();
        cart.clear();
        saveCart();
        showReceipt('DEMO-' + String(Math.floor(100000 + Math.random() * 900000)), amount, true);
      }
      break;
  }
});
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'query') drawSearch();
});
$('#sort').addEventListener('change', (ev) => {
  sort = ev.target.value;
  drawGrid();
});
document.addEventListener('submit', (ev) => {
  if (ev.target.id === 'search-form') {
    ev.preventDefault();
    const q = $('#query').value.trim();
    clearCriteria();
    query = q;
    drawGrid();
    goShop();
  } else if (ev.target.id === 'order-form') {
    ev.preventDefault();
    submitOrder(ev.target);
  }
});
window.addEventListener('storage', (ev) => {
  if (ev.key === 'parseh.v1.bag') {
    cart = loadCart();
    drawCounts();
    if (panel.open && !busy && ['cart', 'checkout', 'loading'].includes(view)) showCart();
  }
  if (ev.key === 'parseh.v1.saved') {
    saved = loadSaved();
    drawCounts();
    drawGrid();
    if (view === 'detail') showDetail(detailId, true);
  }
});
drawCounts();
drawGrid();
