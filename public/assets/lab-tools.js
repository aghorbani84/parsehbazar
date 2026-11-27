import { byId, products, categories } from '../data/catalog.js';
export const number = (v) => new Intl.NumberFormat('fa-IR').format(v);
export const escape = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
export const icon = (id) =>
  `<svg class="ic" aria-hidden="true"><use href="/assets/icons.svg#${id}"/></svg>`;
const e = escape,
  ic = icon;
export function specsFor(p) {
  return p.specs || { جنس: p.material, رنگ: p.color, اندازه: p.size };
}
export function filterBar(dept, all, active) {
  const group = categories.filter((c) => dept === 'all' || c.department === dept);
  return [{ id: 'all', name: 'همه', icon: 'grid' }, ...group]
    .map(
      (c, i) =>
        `<button type="button" class="filter lab-filter" data-do="filter" data-cat="${e(c.id)}" aria-pressed="${c.id === active}"><span class="filter-symbol">${ic(c.icon)}</span><span>${e(c.name)}</span><small>${number(c.id === 'all' ? all.length : all.filter((p) => p.category === c.id).length)}</small></button>`
    )
    .join('');
}
export function compareTable(ids, onlyDifferences, visible = () => true) {
  const ps = ids.map((id) => byId.get(id)).filter(Boolean);
  const addable = products.filter((p) => p.department === 'pc' && visible(p) && !ids.includes(p.id));
  const box =
    ps.length < 3 && addable.length
      ? `<label class="compare-picker"><span>${ic('plus')} افزودن قطعه</span><select id="compare-picker" aria-label="افزودن قطعه برای مقایسه"><option value="">یک محصول را انتخاب کنید…</option>${addable.map((p) => `<option value="${e(p.id)}">${e(p.name)}</option>`).join('')}</select></label>`
      : '';
  if (!ps.length)
    return `<div class="empty-state"><span class="empty-icon">${ic('compare')}</span><h3>دو قطعه را کنار هم ببینید.</h3><p>حداکثر سه کالا را از این فهرست یا با دکمهٔ «مقایسه» روی کارت محصول انتخاب کنید.</p></div>${box}`;
  const base = [
    'دسته',
    'مدل',
    'قیمت (تومان)',
    ...new Set(ps.flatMap((p) => Object.keys(specsFor(p)))),
    'گارانتی'
  ];
  const val = (p, k) =>
    k === 'دسته'
      ? categories.find((c) => c.id === p.category)?.name
      : k === 'مدل'
        ? p.model
        : k === 'قیمت (تومان)'
          ? number(p.price)
          : k === 'گارانتی'
            ? p.warranty
            : specsFor(p)[k] || '—';
  const keys = base.filter(
    (k) => !onlyDifferences || ps.length < 2 || new Set(ps.map((p) => val(p, k))).size > 1
  );
  return `${box}<label class="diffs"><input type="checkbox" id="only-differences" ${onlyDifferences ? 'checked' : ''} ${ps.length < 2 ? 'disabled' : ''}> فقط تفاوت‌ها</label><div class="compare-scroll" tabindex="0" aria-label="جدول مقایسه؛ در نمایشگر کوچک قابل پیمایش"><table class="spec-table"><caption class="sr-only">مقایسهٔ مشخصات فنی</caption><thead><tr><th scope="col">مشخصات</th>${ps.map((p) => `<th scope="col"><img src="/assets/images/${e(p.image)}-small.webp" alt="" width="72" height="63"><button data-do="detail" data-id="${e(p.id)}">${e(p.name)}</button><button class="compare-remove" data-do="compare-remove" data-id="${e(p.id)}" aria-label="حذف ${e(p.name)} از مقایسه">حذف</button></th>`).join('')}</tr></thead><tbody>${keys.map((k) => `<tr><th scope="row">${e(k)}</th>${ps.map((p) => `<td dir="auto">${e(val(p, k))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
export const statusLabels = {
  requested: 'درخواست دریافت شده',
  confirmed: 'تأیید شده',
  fulfilled: 'انجام شده',
  cancelled: 'لغو شده',
  placed: 'سفارش ثبت شده',
  packed: 'آمادهٔ ارسال',
  dispatched: 'ارسال شده',
  delivered: 'تحویل داده شده'
};
