import { computerCategories, computerProducts } from './hardware.js';
// Shared by the storefront AND the Pages Function. Prices are integer tomans, not rials.
const craftCategories = [
  {
    id: 'ceramic',
    name: 'سفال و سرامیک',
    icon: 'vase',
    cover: 'mahoor',
    description: 'خاک، چرخ و رنگِ لعاب'
  },
  {
    id: 'textile',
    name: 'پارچه و بافت',
    icon: 'weave',
    cover: 'taranj',
    description: 'نقش‌هایی از تار و پود'
  },
  { id: 'wood', name: 'چوب', icon: 'leaf', cover: 'aban', description: 'رگه‌های زندهٔ چوب' },
  { id: 'metal', name: 'فلز', icon: 'sun', cover: 'roshan', description: 'گرمای مس و برنج' }
];
const craftProducts = [
  {
    id: 'mahoor',
    name: 'گلدان سفالی ماهور',
    category: 'ceramic',
    price: 680000,
    image: 'mahoor',
    color: 'خاکِ سرخ',
    material: 'سفالِ بدون لعاب',
    size: 'ارتفاع ۲۲ سانتی‌متر',
    badge: 'انتخاب پارسه',
    description:
      'بدنه‌ای گرد با شیارهای ظریفِ چرخ و دهانه‌ای باریک؛ برای یک شاخهٔ خشک، یا حتی خالی روی طاقچه.',
    care: 'با دستمال کمی مرطوب تمیز شود. مناسب شاخه‌های خشک است.'
  },
  {
    id: 'taranj',
    name: 'کوسن گلیم ترنج',
    category: 'textile',
    price: 940000,
    image: 'taranj',
    color: 'آجری و سرمه‌ای',
    material: 'رویهٔ گلیم پشمی',
    size: '۴۰ × ۴۰ سانتی‌متر',
    description:
      'لوزی‌های آجری و سرمه‌ای روی زمینه‌ای روشن کنار هم نشسته‌اند. بافت برجستهٔ گلیم به یک صندلی ساده هم شخصیت می‌دهد.',
    care: 'گردگیری با برس نرم؛ برای شست‌وشوی کامل به خشکشویی سپرده شود.'
  },
  {
    id: 'firuzeh',
    name: 'پیالهٔ لعابی فیروزه',
    category: 'ceramic',
    price: 420000,
    image: 'firuzeh',
    color: 'سبزِ فیروزه‌ای',
    material: 'سرامیک لعاب‌دار',
    size: 'قطر دهانه ۱۶ سانتی‌متر',
    description:
      'پیاله‌ای کم‌عمق با لعابی که بین سبزِ یشمی و آبیِ فیروزه‌ای می‌چرخد. لکه‌های ریز لعاب بخشی از نقش آن‌اند.',
    care: 'با اسفنج نرم و آب ولرم شسته شود.'
  },
  {
    id: 'aban',
    name: 'سینی گردوی آبان',
    category: 'wood',
    price: 1280000,
    image: 'aban',
    color: 'قهوه‌ای گردویی',
    material: 'چوب گردو',
    size: '۳۲ × ۱۸ سانتی‌متر',
    description:
      'یک تکه چوب گردو با لبه‌های نرم و رگه‌هایی که تا انتهای سینی ادامه دارند؛ مناسب کنار فنجان‌های عصرانه.',
    care: 'در آب غوطه‌ور نشود؛ بعد از پاک‌کردن بلافاصله خشک شود.'
  },
  {
    id: 'roshan',
    name: 'شمعدان برنجی روشن',
    category: 'metal',
    price: 760000,
    image: 'roshan',
    color: 'طلاییِ مات',
    material: 'برنج پرداخت‌شده',
    size: 'ارتفاع ۱۸ سانتی‌متر',
    description: 'پایه‌ای سنگین و ساقه‌ای تراش‌خورده با درخششی ملایم؛ شمعدانی برای نور گرمِ یک شب آرام.',
    care: 'با پارچهٔ نخی خشک تمیز کنید. تغییر تدریجی رنگ بخشی از طبیعت برنج است.'
  },
  {
    id: 'chelleh',
    name: 'رومیزی راه‌راه چلّه',
    category: 'textile',
    price: 570000,
    image: 'chelleh',
    color: 'شیری و روناسی',
    material: 'پنبهٔ بافته‌شده',
    size: '۱۲۰ × ۳۵ سانتی‌متر',
    description:
      'راه‌های باریک روناسی روی پارچهٔ پنبه‌ای و ریشه‌های کوتاه گره‌خورده؛ ساده برای استفادهٔ هر روز.',
    care: 'با آب سرد و شویندهٔ ملایم شسته و در سایه خشک شود.'
  }
];
// Set sample:false ONLY after confirming the actual product, price, specification, warranty, and photos.
export const categories = [
  ...computerCategories.map((c) => ({ ...c, department: 'pc' })),
  ...craftCategories.map((c) => ({ ...c, department: 'home' }))
];
export const products = [
  ...computerProducts.map((p) => ({ ...p, department: 'pc' })),
  ...craftProducts.map((p) => ({ sample: true, ...p, department: 'home' }))
];
export const MAX_QTY = 8;
export const byId = new Map(products.map((p) => [p.id, p]));
