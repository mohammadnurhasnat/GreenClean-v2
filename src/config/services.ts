export interface SubService {
  num: string;
  slug: string;
  nameEn: string;
  nameBn: string;
  descEn: string;
  descBn: string;
  /** Optional starting BDT price (matches src/config/pricing.ts when known). */
  priceFrom?: number;
  priceUnitEn?: string;
  priceUnitBn?: string;
  /** Existing detail page path without /bn prefix, e.g. '/services/sofa-cleaning'. */
  detailPath?: string;
  /** Before/After gallery image path under /images/before-after/. */
  image: string;
}

export interface ServiceCategory {
  id: string;
  titleEn: string;
  titleBn: string;
  shortEn: string;
  shortBn: string;
  items: SubService[];
}

export const SERVICE_LIST: SubService[] = [
  {
    num: '01',
    slug: 'sofa-cleaning',
    nameEn: 'Sofa Cleaning',
    nameBn: 'সোফা ক্লিনিং',
    descEn: 'Professional sofa and upholstery cleaning in Dhaka.',
    descBn: 'ঢাকায় প্রফেশনাল সোফা ও আপহোলস্ট্রি শ্যাম্পু ক্লিনিং।',
    priceFrom: 200,
    detailPath: '/services/sofa-cleaning',
    image: '/images/before-after/sofa-cleaning.webp',
  },
  {
    num: '02',
    slug: 'carpet-cleaning',
    nameEn: 'Carpet Cleaning',
    nameBn: 'কার্পেট ক্লিনিং',
    descEn: 'Professional carpet cleaning in Dhaka.',
    descBn: 'ঢাকায় প্রফেশনাল কার্পেট ও রাগ ডিপ ওয়াশ ক্লিনিং।',
    priceFrom: 1200,
    detailPath: '/services/carpet-cleaning',
    image: '/images/before-after/carpet-cleaning.webp',
  },
  {
    num: '03',
    slug: 'house-cleaning',
    nameEn: 'Home Deep Cleaning',
    nameBn: 'বাসা ডিপ ক্লিনিং',
    descEn: 'Complete home and flat deep cleaning service in Dhaka.',
    descBn: 'ঢাকায় পুরো বাসা ও ফ্ল্যাটের সম্পূর্ণ ডিপ ক্লিনিং সার্ভিস।',
    priceFrom: 2500,
    detailPath: '/services/house-cleaning',
    image: '/images/before-after/house-cleaning.webp',
  },
  {
    num: '04',
    slug: 'bathroom-cleaning',
    nameEn: 'Toilet / Washroom Cleaning',
    nameBn: 'টয়লেট ও ওয়াশরুম ক্লিনিং',
    descEn: 'Toilet and washroom deep cleaning and descaling in Dhaka.',
    descBn: 'টয়লেট ও ওয়াশরুমের হার্ড-ওয়াটারের দাগ ও ময়লা ডিপ ক্লিনিং।',
    priceFrom: 1200,
    detailPath: '/services/bathroom-cleaning',
    image: '/images/before-after/bathroom-cleaning.webp',
  },
  {
    num: '05',
    slug: 'kitchen-cleaning',
    nameEn: 'Kitchen Cleaning',
    nameBn: 'কিচেন ক্লিনিং',
    descEn: 'Kitchen deep cleaning and grease removal in Dhaka.',
    descBn: 'কিচেনের চুলা, টাইলস, সিংক ও জমাট তেল-ময়লা ডিপ ক্লিনিং।',
    priceFrom: 1200,
    detailPath: '/services/kitchen-cleaning',
    image: '/images/before-after/kitchen-cleaning.webp',
  },
  {
    num: '06',
    slug: 'pest-control',
    nameEn: 'Pest Control',
    nameBn: 'পেস্ট কন্ট্রোল',
    descEn: 'Safe and effective pest control service in Dhaka.',
    descBn: 'তেলাপোকা, পিঁপড়া ও পোকামাকড় দমনে নিরাপদ পেস্ট কন্ট্রোল।',
    detailPath: '/services/pest-control',
    image: '/images/before-after/pest-control.webp',
  },
  {
    num: '07',
    slug: 'floor-cleaning',
    nameEn: 'Floor Cleaning',
    nameBn: 'ফ্লোর ক্লিনিং',
    descEn: 'Machine floor scrubbing and deep cleaning service in Dhaka.',
    descBn: 'মেশিন স্ক্রাবিং দিয়ে বাসা ও অফিসের মেঝে গভীরভাবে পরিষ্কার।',
    detailPath: '/services/floor-cleaning',
    image: '/images/before-after/floor-cleaning.webp',
  },
  {
    num: '08',
    slug: 'glass-cleaning',
    nameEn: 'Glass Cleaning',
    nameBn: 'গ্লাস ও জানালা ক্লিনিং',
    descEn: 'Streak-free glass, window, and partition cleaning in Dhaka.',
    descBn: 'জানালা, থাই গ্লাস ও পার্টিশন দাগমুক্তভাবে ঝকঝকে পরিষ্কার।',
    priceFrom: 120,
    detailPath: '/services/glass-cleaning',
    image: '/images/before-after/glass-cleaning.webp',
  },
  {
    num: '09',
    slug: 'water-tank-cleaning',
    nameEn: 'Water Tank Cleaning',
    nameBn: 'পানির ট্যাংক ক্লিনিং',
    descEn: 'Overhead and underground water tank cleaning in Dhaka.',
    descBn: 'ছাদের ও আন্ডারগ্রাউন্ড পানির ট্যাংক পরিষ্কার ও জীবাণুমুক্তকরণ।',
    detailPath: '/services/water-tank-cleaning',
    image: '/images/before-after/water-tank-cleaning.webp',
  },
  {
    num: '10',
    slug: 'floor-polishing',
    nameEn: 'Marble Cleaning',
    nameBn: 'মার্বেল ক্লিনিং ও পলিশিং',
    descEn: 'Marble floor cleaning, buffing, and mirror polishing in Dhaka.',
    descBn: 'মার্বেল ও মোজাইক ফ্লোরের দাগ তুলে উজ্জ্বলতা ফেরাতে পলিশিং।',
    detailPath: '/services/floor-cleaning',
    image: '/images/before-after/marble-cleaning.webp',
  },
  {
    num: '11',
    slug: 'tile-scrubbing',
    nameEn: 'Tiles Cleaning',
    nameBn: 'টাইলস ক্লিনিং',
    descEn: 'Deep tile scrubbing and grout line cleaning in Dhaka.',
    descBn: 'মেশিন দিয়ে টাইলস ও কালো গ্রাউট লাইন ঘষে পরিষ্কার করা।',
    detailPath: '/services/floor-cleaning',
    image: '/images/before-after/tiles-cleaning.webp',
  },
  {
    num: '12',
    slug: 'furniture-dust-cleaning',
    nameEn: 'Furniture Dust Cleaning',
    nameBn: 'ফার্নিচার ডাস্ট ক্লিনিং',
    descEn: 'Careful dust removal and wiping for home and office furniture.',
    descBn: 'বাসা ও অফিসের কাঠের ও অন্যান্য আসবাবপত্রের ধুলো ও দাগ পরিষ্কার।',
    image: '',
  },
  {
    num: '13',
    slug: 'office-cleaning',
    nameEn: 'Office Cleaning',
    nameBn: 'অফিস ক্লিনিং',
    descEn: 'Professional office and workplace cleaning in Dhaka.',
    descBn: 'ঢাকায় প্রফেশনাল অফিস ও ওয়ার্কপ্লেস ডিপ ক্লিনিং সার্ভিস।',
    detailPath: '/services/office-cleaning',
    image: '/images/before-after/office-cleaning.webp',
  },
  {
    num: '14',
    slug: 'fridge-oven-cleaning',
    nameEn: 'Fridge & Oven Cleaning',
    nameBn: 'ফ্রিজ ও ওভেন ক্লিনিং',
    descEn: 'Food-safe deep cleaning, degreasing, and odor removal for fridges and ovens.',
    descBn: 'ফ্রিজ ও ওভেনের ভেতরের তেলচিটে দাগ ও দুর্গন্ধ নিরাপদে পরিষ্কার।',
    image: '/images/before-after/fridge-oven-cleaning.webp',
  },
];

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  {
    id: 'home',
    titleEn: 'Home & Deep Cleaning',
    titleBn: 'বাসা ও ডিপ ক্লিনিং',
    shortEn: 'Home',
    shortBn: 'বাসা',
    items: SERVICE_LIST.filter((s) =>
      ['house-cleaning', 'bathroom-cleaning', 'kitchen-cleaning', 'fridge-oven-cleaning', 'pest-control'].includes(s.slug),
    ),
  },
  {
    id: 'furniture',
    titleEn: 'Sofa, Carpet & Furniture',
    titleBn: 'সোফা, কার্পেট ও ফার্নিচার',
    shortEn: 'Furniture',
    shortBn: 'ফার্নিচার',
    items: SERVICE_LIST.filter((s) =>
      ['sofa-cleaning', 'carpet-cleaning', 'furniture-dust-cleaning'].includes(s.slug),
    ),
  },
  {
    id: 'floors-glass',
    titleEn: 'Floors, Marble, Tiles & Glass',
    titleBn: 'ফ্লোর, মার্বেল, টাইলস ও গ্লাস',
    shortEn: 'Floor & Glass',
    shortBn: 'ফ্লোর ও গ্লাস',
    items: SERVICE_LIST.filter((s) =>
      ['floor-cleaning', 'floor-polishing', 'tile-scrubbing', 'glass-cleaning'].includes(s.slug),
    ),
  },
  {
    id: 'tank-office',
    titleEn: 'Water Tank & Office',
    titleBn: 'পানির ট্যাংক ও অফিস',
    shortEn: 'Tank & Office',
    shortBn: 'ট্যাংক ও অফিস',
    items: SERVICE_LIST.filter((s) =>
      ['water-tank-cleaning', 'office-cleaning'].includes(s.slug),
    ),
  },
];

export const TOTAL_SERVICE_COUNT = SERVICE_LIST.length;

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Keep legacy slugs selectable so existing blog/package/area deep links pre-select cleanly.
const LEGACY_SERVICE_OPTIONS = [
  { slug: 'regular-cleaning', nameEn: 'Regular home cleaning (Basic Clean)', nameBn: 'নিয়মিত বাসা পরিষ্কার (বেসিক ক্লিন)' },
  { slug: 'deep-cleaning', nameEn: 'Deep cleaning (Deep Clean)', nameBn: 'ডিপ ক্লিনিং (ডিপ ক্লিন)' },
  { slug: 'bedroom-cleaning', nameEn: 'Bedroom cleaning', nameBn: 'বেডরুম পরিষ্কার' },
  { slug: 'move-in-out-cleaning', nameEn: 'Move-In & Move-Out Cleaning', nameBn: 'মুভ-ইন এবং মুভ-আউট ক্লিনিং' },
  { slug: 'post-renovation-cleaning', nameEn: 'Post-Renovation Cleaning', nameBn: 'রিনোভেশন পরবর্তী ক্লিনিং' },
  { slug: 'septic-tank-cleaning', nameEn: 'Septic Tank Cleaning', nameBn: 'সেপটিক ট্যাংক ক্লিনিং' },
];

export function buildServiceSelectHtml(lang: 'en' | 'bn'): string {
  const isBn = lang === 'bn';
  const placeholder = isBn ? 'সার্ভিস বেছে নিন' : 'Choose a service';
  const mainItems = SERVICE_LIST.map(
    (i) =>
      `<option value="${escapeAttr(i.slug)}">${escapeAttr(isBn ? i.nameBn : i.nameEn)}</option>`,
  ).join('');
  const extraItems = LEGACY_SERVICE_OPTIONS.map(
    (leg) =>
      `<option value="${escapeAttr(leg.slug)}">${escapeAttr(isBn ? leg.nameBn : leg.nameEn)}</option>`,
  ).join('');
  const mainLabel = isBn ? 'প্রধান সার্ভিসসমূহ' : 'Our Services';
  const extraLabel = isBn ? 'অন্যান্য সার্ভিস' : 'Other Services';
  return `<select name="service" required><option value="" selected>${placeholder}</option><optgroup label="${mainLabel}">${mainItems}</optgroup><optgroup label="${extraLabel}">${extraItems}</optgroup></select>`;
}

export function buildMultiServicePickerHtml(lang: 'en' | 'bn'): string {
  const isBn = lang === 'bn';
  const summaryLabel = isBn
    ? '+ আরও সার্ভিস যোগ করুন (ঐচ্ছিক)'
    : '+ Add more services (optional)';
  const helper = isBn
    ? 'একই অর্ডারে একাধিক সার্ভিস নিতে চাইলে টিক দিন — ইনভয়েসে ১, ২, ৩ সিরিয়ালে চলে আসবে।'
    : 'Check extra services to include in the same order — each will appear as 1, 2, 3 in your invoice.';
  const items = SERVICE_LIST.map((i) => {
    const label = escapeAttr(isBn ? i.nameBn : i.nameEn);
    return `<label class="ms-chip"><input type="checkbox" name="extra_services" value="${escapeAttr(i.slug)}" data-label="${label}" /><span>${label}</span></label>`;
  }).join('');

  return `<details class="multi-svc-picker" data-multi-svc>
  <summary>${summaryLabel} <span class="ms-count" data-ms-count hidden>0</span></summary>
  <div class="ms-body">
    <p class="muted ms-help">${helper}</p>
    <div class="ms-grid">${items}</div>
  </div>
</details>
<div class="ms-selected" data-ms-selected hidden></div>`;
}
