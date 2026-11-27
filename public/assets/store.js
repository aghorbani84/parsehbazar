import { specsFor, filterBar, compareTable, statusLabels } from './lab-tools.js';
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
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[\s\u200c\u200d]+/g, ' ')
    .trim();
const matches = (p, q) =>
  norm(q)
    .split(' ')
    .filter(Boolean)
    .every((t) =>
      norm(
        [
          p.name,
          catOf(p),
          p.color,
          p.material,
          p.id,
          p.model,
          ...(p.tags || []),
          ...Object.values(p.specs || {})
        ].join(' ')
      ).includes(t)
    );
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
const params = new URLSearchParams(location.search);
let dept = params.get('dept') === 'home' ? 'home' : 'pc';
const preset = categories.find((c) => c.id === params.get('cat'));
if (preset) {
  dept = preset.department;
  category = preset.id;
}
let compared = readStore('localStorage', 'compare', []);
compared = Array.isArray(compared)
  ? [...new Set(compared)].filter((id) => byId.get(id)?.department === 'pc').slice(0, 3)
  : [];
let onlyDiff = false,
  service = { mode: 'unknown' };
const saveComparison = () => {
  writeStore('localStorage', 'compare', compared);
  $('#compare-count').textContent = n(compared.length);
};
function changeCompare(id) {
  if (byId.get(id)?.department !== 'pc' || !canList(byId.get(id))) return;
  const index = compared.indexOf(id);
  if (index >= 0) compared.splice(index, 1);
  else if (compared.length < 3) compared.push(id);
  else {
    toast('سه کالا انتخاب شده؛ اول یکی را از مقایسه بردارید.');
    return;
  }
  saveComparison();
  document
    .querySelectorAll('[data-do="compare-toggle"]')
    .forEach((b) => b.setAttribute('aria-pressed', String(compared.includes(b.dataset.id))));
  if (view === 'compare') {
    showCompare();
    return;
  }
  toast(index >= 0 ? 'از مقایسه برداشته شد.' : 'به فهرست مقایسه اضافه شد.');
}
function showCompare() {
  setPanel(
    'compare',
    'مقایسهٔ تجهیزات',
    'SPEC COMPARISON',
    compareTable(compared, onlyDiff, canList),
    'wide'
  );
}
const canList = (p) => service.mode !== 'cod' || p.sample === false;
const maxFor = (p) =>
  service.mode === 'cod' ? Math.max(0, Math.min(MAX_QTY, Number(service.stock?.[p.id] || 0))) : MAX_QTY;
function catalogReset(group = 'pc') {
  dept = group;
  clearCriteria();
}
function card(p, index) {
  const pc = p.department === 'pc',
    max = maxFor(p);
  return `<article class="product lab-product" data-product="${p.id}"><div class="product-visual"><button class="image-btn" data-do="detail" data-id="${p.id}" aria-label="جزئیات ${e(p.name)}"><img src="${img(p, true)}" srcset="${img(p, true)} 420w, ${img(p)} 760w" sizes="(max-width:720px) 45vw,30vw" width="760" height="760" loading="${index < 3 ? 'eager' : 'lazy'}" alt="${e(p.name)}"></button><button class="fav-btn" data-do="fav" data-id="${p.id}" aria-label="نشان کردن ${e(p.name)}" aria-pressed="${saved.has(p.id)}">${ic('heart')}</button>${pc ? `<span class="sku-chip" dir="ltr">${e(p.model)}</span>` : ''}</div><div class="product-body"><span class="product-meta"><i></i>${e(catOf(p))}${p.sample ? ' · نمونه' : ''}${service.mode === 'cod' ? (max ? ' · موجود' : ' · ناموجود') : ''}</span><h3><button class="product-title" data-do="detail" data-id="${p.id}">${e(p.name)}</button></h3>${pc ? `<div class="spec-chips">${p.tags.map((t) => `<span dir="auto">${e(t)}</span>`).join('')}</div>` : ''}<div class="product-bottom">${money(p.price)}<div class="card-tools">${pc ? `<button class="compare-choice" data-do="compare-toggle" data-id="${p.id}" aria-label="مقایسهٔ ${e(p.name)}" aria-pressed="${compared.includes(p.id)}">${ic('compare')}<span>مقایسه</span></button>` : ''}<button class="add-btn" data-do="add" data-id="${p.id}" aria-label="افزودن ${e(p.name)} به سبد خرید" ${max ? '' : 'disabled'}>${ic('plus')}</button></div></div></div></article>`;
}
function drawGrid() {
  if (service.mode === 'cod') compared = compared.filter((id) => canList(byId.get(id)));
  const scope = onlySaved || query ? 'all' : dept;
  const shelf = products.filter(
    (p) =>
      canList(p) &&
      (scope === 'all' || p.department === scope) &&
      (!onlySaved || saved.has(p.id)) &&
      matches(p, query)
  );
  const found = shelf.filter((p) => category === 'all' || p.category === category);
  if (sort === 'low') found.sort((a, b) => a.price - b.price);
  if (sort === 'high') found.sort((a, b) => b.price - a.price);
  if (sort === 'name') found.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
  $('#filters').innerHTML = filterBar(scope, shelf, category);
  $('#catalog-title').textContent = onlySaved
    ? 'نشان‌شده‌ها'
    : query
      ? 'نتیجهٔ جست‌وجو'
      : dept === 'home'
        ? 'خانه و زندگی'
        : 'بازار کامپیوتر';
  $('#dept-kicker').textContent = dept === 'home' ? 'THE ORIGINAL COLLECTION' : 'HARDWARE CATALOG';
  $('#result-count').textContent = `${n(found.length)} کالا`;
  const note = $('#sample-note');
  note.hidden = !found.some((p) => p.sample);
  note.textContent =
    'کالاهای «نمونه» برای آشنایی با انتخاب و مقایسه‌اند؛ قیمت و مشخصات آن‌ها پیشنهاد فروش واقعی نیست.';
  const c = $('#criteria');
  c.hidden = !query && !onlySaved;
  c.innerHTML =
    (query
      ? `<button class="criterion" data-do="clear-query">${ic('close')} جست‌وجو: ${e(query)}</button>`
      : '') +
    (onlySaved
      ? `<button class="criterion" data-do="clear-saved">${ic('close')} فقط نشان‌شده‌ها</button>`
      : '');
  document
    .querySelectorAll('.desktop-nav [data-dept]')
    .forEach((el) => el.classList.toggle('nav-current', el.dataset.dept === dept));
  $('#compare-count').textContent = n(compared.length);
  $('#products').innerHTML = found.length
    ? found.map(card).join('')
    : `<div class="empty-grid"><span class="empty-icon">${ic(onlySaved ? 'heart' : 'search')}</span><h3>${onlySaved ? 'هنوز کالایی نشان نشده.' : 'کالایی با این انتخاب پیدا نشد.'}</h3><p>${onlySaved ? 'قلب کنار کالا را بزنید تا آن را اینجا پیدا کنید.' : 'دسته یا عبارت جست‌وجو را عوض کنید.'}</p><button class="btn secondary" data-do="all">بازگشت به بازار کامپیوتر</button></div>`;
}
async function readService() {
  const r = await fetch('/api/status', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  const data = await r.json();
  if (!r.ok || !['demo', 'orders', 'cod'].includes(data.mode)) throw Error();
  return data;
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
  if (current + qty > maxFor(p)) {
    toast(
      maxFor(p)
        ? `حداکثر تعداد قابل انتخاب این کالا ${n(maxFor(p))} است.`
        : 'این کالا برای فروش موجود نیست.'
    );
    return false;
  }
  cart.set(id, current + qty);
  saveCart();
  return true;
}
function stepper(id, qty, scope, max = MAX_QTY) {
  return `<span class="stepper" aria-label="تعداد ${e(byId.get(id).name)}"><button type="button" data-do="${scope}-inc" data-id="${id}" aria-label="افزایش تعداد" ${qty >= max ? 'disabled' : ''}>${ic('plus')}</button><b>${n(qty)}</b><button type="button" data-do="${scope}-dec" data-id="${id}" aria-label="کاهش تعداد" ${qty <= 1 ? 'disabled' : ''}>${ic('minus')}</button></span>`;
}
async function shareProduct(id) {
  const url = new URL('/', location.origin);
  url.searchParams.set('sku', id);
  try {
    await navigator.clipboard.writeText(url.href);
    toast('لینک مستقیم کالا کپی شد.');
  } catch {
    const box = document.createElement('input');
    box.readOnly = true;
    box.dir = 'ltr';
    box.value = url.href;
    box.setAttribute('aria-label', 'لینک مستقیم کالا');
    body.querySelector('.detail-policies').replaceChildren(box);
    box.focus();
    box.select();
  }
}
function showDetail(id, keep = false) {
  const p = byId.get(id);
  if (!p) return;
  if (!keep) detailQty = 1;
  detailId = id;
  const room = Math.max(0, maxFor(p) - (cart.get(id) || 0));
  detailQty = Math.min(detailQty, Math.max(1, room));
  setPanel(
    'detail',
    p.name,
    p.department === 'pc' ? 'TECHNICAL DATASHEET' : 'OBJECT NOTES',
    `<div class="detail-wrap"><img class="detail-image" src="${img(p)}" alt="${e(p.name + '، ' + p.color)}"><div class="detail-copy"><span class="detail-cat">${ic('spark')}${e(catOf(p))}</span><p>${e(p.description)}</p>${p.sample ? '<p class="sample-detail">مدل، عکس و قیمت نمونه برای نمایش امکانات فروشگاه.</p>' : ''}<dl class="specs">${Object.entries(
      specsFor(p)
    )
      .map(([k, v]) => `<div><dt>${e(k)}</dt><dd dir="auto">${e(v)}</dd></div>`)
      .join(
        ''
      )}<div><dt>گارانتی</dt><dd>${e(p.warranty || 'برای این کالا اعلام نشده است.')}</dd></div></dl><details class="care"><summary>${p.department === 'pc' ? 'راهنمای سازگاری' : 'راهنمای نگهداری'}</summary><p>${e(p.compat || p.care)}</p></details>${p.department === 'pc' ? `<div class="detail-comparison"><button class="compare-choice" data-do="compare-toggle" data-id="${p.id}" aria-pressed="${compared.includes(p.id)}">${ic('compare')} افزودن / حذف از مقایسه</button><button class="text-link" data-do="compare">دیدن جدول</button></div>` : ''}<div class="detail-policies"><button data-do="link-product" data-id="${e(p.id)}">${ic('copy')} لینک کالا</button><a href="/support/#returns" target="_blank" rel="noopener">ارسال و مرجوعی ↗</a></div><div class="detail-bottom">${money(p.price)}${stepper(id, detailQty, 'detail', room)}</div><div class="detail-actions"><button class="btn primary" data-do="detail-add" data-id="${id}" ${room === 0 ? 'disabled' : ''}>${ic('bag')}${room === 0 ? (maxFor(p) ? 'حداکثر تعداد در سبد است' : 'ناموجود') : 'افزودن به سبد خرید'}</button><button class="save-detail" data-do="fav" data-id="${id}" aria-label="نشان کردن ${e(p.name)}" aria-pressed="${saved.has(id)}">${ic('heart')}</button></div></div></div>`,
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
    `<nav class="menu-list" aria-label="فهرست موبایل"><button data-do="dept" data-dept="pc">${ic('chip')}بازار کامپیوتر</button><button data-do="dept" data-dept="home">${ic('vase')}خانه و زندگی</button><button data-do="compare">${ic('compare')}مقایسهٔ قطعات</button><button data-do="saved">${ic('heart')}نشان‌شده‌ها (${n(saved.size)})</button><a href="/guide/">${ic('book')}راهنمای ارتقا</a><a href="/support/">${ic('headset')}خدمات مشتریان</a><button data-do="track">${ic('box')}پیگیری سفارش</button></nav>`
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
  const found = products.filter((p) => canList(p) && matches(p, term));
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
      : '<p class="mini-empty">نتیجه‌ای پیدا نشد. «DDR4» یا «NVMe» را امتحان کنید.</p>');
}
function showCart() {
  let html;
  if (!cart.size)
    html = `<div class="empty-state"><span class="empty-icon">${ic('bag')}</span><h3>سبدت هنوز خالی است.</h3><p>از ویترین، چیزی که برای دستگاه یا خانه‌ات لازم داری انتخاب کن.</p><button class="btn primary" data-do="all">گشتن در بازار ${ic('arrow-left')}</button></div>`;
  else
    html = `<div class="cart-list">${[...cart]
      .map(([id, qty]) => {
        const p = byId.get(id);
        return `<div class="cart-line"><img src="${img(p, true)}" alt="${e(p.name)}"><div><div class="cart-name-row"><b>${e(p.name)}</b><button class="remove-btn" data-do="remove" data-id="${id}" aria-label="حذف ${e(p.name)}">${ic('trash')}</button></div><span class="subtle">${e(p.color)}</span><div class="cart-line-bottom">${stepper(id, qty, 'cart', maxFor(p))}${money(qty * p.price)}</div></div></div>`;
      })
      .join(
        ''
      )}</div><div class="cart-foot"><div class="totals-line"><span>جمع کالاها</span>${money(total())}</div><p class="order-hint">${service.mode === 'cod' ? `هزینهٔ ارسال: ${n(service.shippingToman)} تومان · پرداخت در محل` : 'هزینهٔ ارسال در این مبلغ نیست. نوع سفارش در مرحلهٔ بعد نمایش داده می‌شود.'}</p><button class="btn primary full" data-do="checkout">بررسی سفارش ${ic('arrow-left')}</button><button class="text-link back-link" data-do="close">ادامهٔ خرید</button></div>`;
  setPanel('cart', `سبد خرید (${n(cartCount())})`, 'SHOPPING BAG', html, 'drawer');
}
const summary = (shipping = null) =>
  `<div class="checkout-summary">${lines()
    .map(
      (l) =>
        `<div class="summary-item"><span>${e(byId.get(l.id).name)} × ${n(l.qty)}</span><span>${n(byId.get(l.id).price * l.qty)} تومان</span></div>`
    )
    .join(
      ''
    )}<div class="totals-line"><span>جمع کالاها</span>${money(total())}</div>${shipping === null ? '<p class="subtle">بدون هزینهٔ ارسال</p>' : `<div class="summary-item"><span>ارسال</span>${money(shipping)}</div><div class="totals-line"><span>قابل پرداخت هنگام تحویل</span>${money(total() + shipping)}</div>`}</div>`;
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
    const data = await readService();
    service = data;
    drawGrid();
    if (version !== run || !panel.open) return;
    checkoutMode = data.mode;
    if (data.mode === 'cod') {
      showCodCheckout(data);
      return;
    }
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
        'ثبت درخواست استعلام',
        'ORDER REQUEST',
        `${summary()}<form id="order-form" class="fields"><p class="info-note">این فرم فقط درخواست استعلام است، نه خرید یا رزرو موجودی. مبلغ نهایی و شرایط تحویل بعد از بررسی اعلام می‌شود.</p><label class="field">نام و نام خانوادگی<input name="name" autocomplete="name" minlength="2" maxlength="80" required placeholder="نام تحویل‌گیرنده"></label><label class="field">شمارهٔ همراه<input name="phone" type="tel" autocomplete="tel" inputmode="tel" dir="ltr" maxlength="32" placeholder="09…" required></label><label class="consent"><input name="consent" type="checkbox" required><span>با ثبت نام و شمارهٔ همراه برای پیگیری همین سفارش موافقم.</span></label><p id="form-error" class="form-error" role="alert" hidden></p><button id="submit-order" class="btn primary full" type="submit">ثبت درخواست ${ic('arrow-left')}</button></form><button class="text-link back-link" data-do="cart">بازگشت به سبد</button>`,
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
  if (busy || !['orders', 'cod'].includes(checkoutMode) || !cart.size) return;
  const cod = checkoutMode === 'cod';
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
    if (cod)
      Object.assign(payload, {
        city: fields.get('city'),
        address: fields.get('address'),
        postal: fields.get('postal'),
        shipping: service.shippingToman,
        subtotal: total(),
        expectedTotal: total() + service.shippingToman
      });
    const receiptItems = lines().map((l) => ({
      name: byId.get(l.id).name,
      qty: l.qty,
      unit: byId.get(l.id).price
    }));
    const r = await fetch(cod ? '/api/sales' : '/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(14000)
    });
    const result = await r.json();
    if (!r.ok) throw Error(result.error || 'نتیجهٔ درخواست مشخص نیست. دوباره تلاش کنید.');
    if (
      !(cod ? /^PS-[A-F0-9]{16}$/ : /^PB-[A-F0-9]{14}$/).test(result.code) ||
      result.total !== payload.expectedTotal
    )
      throw Error('پاسخ ثبت قابل تأیید نبود؛ با همین اطلاعات دوباره تلاش کنید.');
    busy = false;
    if (priorSig === signature()) {
      cart.clear();
      saveCart();
    }
    if (cod) {
      showSaleReceipt(result, receiptItems);
      readService()
        .then((v) => {
          service = v;
          drawGrid();
        })
        .catch(() => {});
    } else showReceipt(result.code, result.total, false);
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
      location.assign('/support/#delivery');
      break;
    case 'privacy':
      location.assign('/support/#privacy');
      break;
    case 'story':
      closePanel();
      location.assign('/support/#about');
      break;
    case 'link-product':
      shareProduct(id);
      break;
    case 'dept':
      catalogReset(b.dataset.dept === 'home' ? 'home' : 'pc');
      drawGrid();
      goShop();
      break;
    case 'compare':
      showCompare();
      break;
    case 'compare-toggle':
    case 'compare-remove':
      changeCompare(id);
      break;
    case 'track':
      showTracking();
      break;
    case 'all':
      catalogReset();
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
      dept = categories.find((c) => c.id === category)?.department || 'pc';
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
        cart.set(
          id,
          Math.max(
            1,
            Math.min(
              a === 'cart-inc' ? maxFor(byId.get(id)) : MAX_QTY,
              cart.get(id) + (a === 'cart-inc' ? 1 : -1)
            )
          )
        );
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
  } else if (ev.target.id === 'track-form') {
    ev.preventDefault();
    trackOrder(ev.target);
  } else if (ev.target.id === 'order-form') {
    ev.preventDefault();
    submitOrder(ev.target);
  }
});
window.addEventListener('storage', (ev) => {
  if (ev.key === 'parseh.v1.bag') {
    cart = loadCart();
    drawCounts();
    if (panel.open && !busy && ['cart', 'checkout', 'loading', 'stock'].includes(view)) showCart();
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

document.addEventListener('change', (event) => {
  if (event.target.id === 'compare-picker' && event.target.value) changeCompare(event.target.value);
  if (event.target.id === 'only-differences') {
    onlyDiff = event.target.checked;
    showCompare();
    $('#only-differences')?.focus();
  }
});
readService()
  .then((v) => {
    service = v;
    drawGrid();
    const p = byId.get(params.get('sku'));
    if (!panel.open && p && canList(p)) showDetail(p.id);
  })
  .catch(() => {
    const p = byId.get(params.get('sku'));
    if (p && !panel.open) showDetail(p.id);
  });
if (params.get('track') === '1') showTracking();
function showCodCheckout(data) {
  const unavailable = lines().filter((l) => !canList(byId.get(l.id)) || l.qty > maxFor(byId.get(l.id)));
  if (unavailable.length) {
    setPanel(
      'stock',
      'بازبینی موجودی',
      'STOCK CHECK',
      `<p class="info-note">تعداد قابل فروش بعضی از کالاها تغییر کرده است. هیچ سفارشی ثبت نشد.</p><ul>${unavailable.map((l) => `<li>${e(byId.get(l.id).name)}: ${n(maxFor(byId.get(l.id)))} عدد قابل انتخاب</li>`).join('')}</ul><button class="btn primary full" data-do="cart">ویرایش سبد</button>`,
      'drawer'
    );
    return;
  }
  setPanel(
    'checkout',
    'خرید با پرداخت در محل',
    'CASH ON DELIVERY',
    `${summary(data.shippingToman)}<p class="info-note">${e(data.delivery)} · پرداخت هنگام تحویل است؛ اکنون پولی کسر نمی‌شود.</p><form id="order-form" class="fields cod-form"><label class="field">نام تحویل‌گیرنده<input name="name" required minlength="2" maxlength="80" autocomplete="name"></label><label class="field">موبایل تحویل‌گیرنده<input type="tel" name="phone" required maxlength="32" autocomplete="tel" dir="ltr"></label><label class="field">شهر تحت پوشش<select name="city" required><option value="">انتخاب شهر</option>${data.cities.map((c) => `<option value="${e(c)}">${e(c)}</option>`).join('')}</select></label><label class="field">نشانی کامل تحویل<textarea name="address" required minlength="10" maxlength="400" autocomplete="street-address" rows="2"></textarea></label><label class="field">کد پستی ۱۰ رقمی<input name="postal" required minlength="10" maxlength="10" inputmode="numeric" dir="ltr" autocomplete="postal-code"></label><label class="consent"><input name="consent" type="checkbox" required><span>مبلغ نهایی را دیدم و با <a href="/support/#terms" target="_blank" rel="noopener">شرایط خرید</a> و ثبت اطلاعات تحویل برای این سفارش موافقم.</span></label><p id="form-error" role="alert" class="form-error" hidden></p><button id="submit-order" type="submit" class="btn primary full">ثبت سفارش با پرداخت در محل ${ic('arrow-left')}</button></form><button class="text-link back-link" data-do="cart">ویرایش سبد</button>`,
    'drawer'
  );
}
function showSaleReceipt(r, items) {
  setPanel(
    'receipt',
    'سفارش ثبت شد',
    'ORDER RECEIPT',
    `<div class="receipt"><span class="empty-icon">${ic('check')}</span><h3>رسید سفارش پرداخت در محل</h3><code class="receipt-code" dir="ltr">${e(r.code)}</code><p>این کد را برای پیگیری نگه دارید. پرداخت هنوز انجام نشده است.</p></div><div class="checkout-summary">${items.map((l) => `<div class="summary-item"><span>${e(l.name)} × ${n(l.qty)}</span>${money(l.qty * l.unit)}</div>`).join('')}<div class="summary-item"><span>جمع کالاها</span>${money(r.subtotal)}</div><div class="summary-item"><span>ارسال</span>${money(r.shipping)}</div><div class="totals-line"><span>قابل پرداخت هنگام تحویل</span>${money(r.total)}</div></div><button class="btn primary full" data-do="track">پیگیری سفارش ${ic('box')}</button>`
  );
}
async function showTracking() {
  setPanel(
    'tracking-load',
    'پیگیری سفارش',
    'ORDER TRACKING',
    '<p class="info-note" role="status">در حال بررسی اتصال…</p>'
  );
  const rev = version;
  try {
    const r = await readService();
    if (version !== rev || !panel.open) return;
    if (r.mode === 'demo') {
      setPanel(
        'track',
        'پیگیری سفارش',
        'ORDER TRACKING',
        '<p class="info-note">این نسخه نمایشی است. رسیدهای DEMO سفارش واقعی نیستند؛ اطلاعات تماس وارد نکنید.</p>'
      );
      return;
    }
    setPanel(
      'track',
      'پیگیری سفارش',
      'ORDER TRACKING',
      `<form id="track-form" class="fields"><p class="subtle">کد رسید و همان شمارهٔ همراه ثبت‌شده در سفارش را وارد کنید.</p><label class="field">کد پیگیری<input name="code" required maxlength="19" dir="ltr" placeholder="PS-… / PB-…" autocomplete="off"></label><label class="field">شمارهٔ همراه<input name="phone" required type="tel" dir="ltr" autocomplete="tel" maxlength="32"></label><button type="submit" class="btn primary">نمایش وضعیت</button><div id="track-result" aria-live="polite"></div></form>`
    );
  } catch {
    if (version === rev && panel.open)
      setPanel(
        'track',
        'پیگیری سفارش',
        'ORDER TRACKING',
        '<p class="info-note">سامانهٔ پیگیری موقتاً در دسترس نیست.</p>'
      );
  }
}
async function trackOrder(form) {
  const f = new FormData(form),
    out = $('#track-result'),
    btn = form.querySelector('[type="submit"]');
  btn.disabled = true;
  out.textContent = 'در حال بررسی…';
  try {
    const r = await fetch('/api/track', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: f.get('code'), phone: f.get('phone') }),
      signal: AbortSignal.timeout(9000)
    });
    const d = await r.json();
    if (!r.ok) throw Error(d.error || 'پیگیری ممکن نیست.');
    const date = new Date(d.created.replace(' ', 'T') + 'Z');
    out.innerHTML = `<div class="info-note"><strong>${e(statusLabels[d.status] || 'در حال بررسی')}</strong>${d.kind === 'cod' ? 'سفارش پرداخت در محل' : 'درخواست استعلام'} · ${money(d.total)}<br>زمان ثبت: ${e(date.toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' }))} (تهران)</div>`;
  } catch (err) {
    out.textContent =
      err instanceof TypeError || err.name === 'TimeoutError'
        ? 'پاسخی دریافت نشد. دوباره تلاش کنید.'
        : err.message;
  } finally {
    btn.disabled = false;
  }
}
