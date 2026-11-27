// Read-only checks for public shop configuration. No network calls, PII output or certification claims.
import { merchant, sellerComplete, officialBadge } from '../public/data/business.js';
import { products } from '../public/data/catalog.js';
const live = products.filter((p) => p.sample === false);
const checklist = [
  ['اطلاعات عمومی و سیاست‌های فروشنده', sellerComplete(merchant)],
  [
    'حداقل یک کالای واقعی، با قیمت مثبت و مشخصات واقعی اعلام‌شده',
    live.some((p) => p.name && Number.isSafeInteger(p.price) && p.price > 0)
  ],
  ['قیمت صحیح برای تمام کالاهای فعال', live.every((p) => Number.isSafeInteger(p.price) && p.price > 0)]
];
for (const [label, ok] of checklist) console.log(`${ok ? '✓' : '–'} ${label}`);
console.log(
  'جایگاه کد اینماد: ' +
    (officialBadge(merchant, 'https://' + merchant.domain)
      ? 'لینک و تصویر تنظیم شده‌اند؛ اعتبار را در شناسنامهٔ رسمی بررسی کنید.'
      : 'تنظیم نشده؛ نشانی ساختگی نگذارید.')
);
console.log(
  'این آزمون فقط تنظیمات محلی را می‌خواند. دامنه، موجودی D1، ارسال و مجوز را جداگانه بررسی کنید.'
);
if (checklist.some(([, ok]) => !ok)) process.exitCode = 1;
