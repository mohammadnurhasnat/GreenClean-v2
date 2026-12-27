export interface SubService {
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
}

export interface ServiceCategory {
  id: string;
  titleEn: string;
  titleBn: string;
  shortEn: string;
  shortBn: string;
  items: SubService[];
}

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  {
    id: 'residential',
    titleEn: 'Residential & Deep Cleaning',
    titleBn: 'আবাসিক ও ডিপ ক্লিনিং',
    shortEn: 'Residential',
    shortBn: 'আবাসিক',
    items: [
      {
        slug: 'house-cleaning',
        nameEn: 'Home & House Deep Cleaning',
        nameBn: 'বাসা ও হাউস ডিপ ক্লিনিং',
        descEn: 'Complete flat and house deep cleaning sized by bedrooms.',
        descBn: 'বেডরুম সংখ্যা অনুযায়ী পুরো বাসা ও ফ্ল্যাটের ডিপ ক্লিনিং।',
        priceFrom: 2500,
        detailPath: '/services/house-cleaning',
      },
      {
        slug: 'bathroom-cleaning',
        nameEn: 'Washroom Deep Cleaning',
        nameBn: 'ওয়াশরুম ডিপ ক্লিনিং',
        descEn: 'Hard-water scale, soap film, tiles, and floor disinfection.',
        descBn: 'হার্ড-ওয়াটারের দাগ, টাইলস ও মেঝের ময়লা গভীরভাবে পরিষ্কার।',
        priceFrom: 1200,
        detailPath: '/services/bathroom-cleaning',
      },
      {
        slug: 'kitchen-cleaning',
        nameEn: 'Kitchen Deep Cleaning',
        nameBn: 'কিচেন ডিপ ক্লিনিং',
        descEn: 'Remove tough oil and masala grease from tiles, sink, and cabinets.',
        descBn: 'টাইলস, সিংক ও ক্যাবিনেটের তেলচিটে দাগ ও ময়লা পরিষ্কার।',
        priceFrom: 1200,
        detailPath: '/services/kitchen-cleaning',
      },
      {
        slug: 'kitchen-hood-cleaning',
        nameEn: 'Kitchen Hood Deep Cleaning',
        nameBn: 'কিচেন হুড ডিপ ক্লিনিং',
        descEn: 'Degrease chimney filters, baffles, ducts, and exhaust hood.',
        descBn: 'কিচেন হুড, চিমনি ফিল্টার ও ফ্যানের জমাট তেল পরিষ্কার।',
      },
      {
        slug: 'tile-scrubbing',
        nameEn: 'Tile Scrubbing',
        nameBn: 'টাইলস স্ক্রাবিং',
        descEn: 'Machine scrubbing for floor and wall tiles plus grout lines.',
        descBn: 'মেশিন দিয়ে মেঝে ও দেয়ালের টাইলস ও জয়েন্ট ঘষে পরিষ্কার।',
      },
      {
        slug: 'move-in-out-cleaning',
        nameEn: 'Move-In & Move-Out Cleaning',
        nameBn: 'মুভ-ইন এবং মুভ-আউট ক্লিনিং',
        descEn: 'Empty-home deep clean before shifting in or handing over keys.',
        descBn: 'নতুন বাসায় ওঠার আগে বা ছাড়ার পর পুরো ফ্ল্যাট পরিষ্কার।',
        detailPath: '/services/move-in-out-cleaning',
      },
      {
        slug: 'floor-polishing',
        nameEn: 'Floor Polishing',
        nameBn: 'ফ্লোর পলিশিং',
        descEn: 'Buffing and polishing to restore shine on mosaic and marble.',
        descBn: 'মোজাইক ও মার্বেল মেঝের উজ্জ্বলতা ফেরাতে মেশিন পলিশিং।',
      },
      {
        slug: 'floor-cleaning',
        nameEn: 'Floor Scrubbing',
        nameBn: 'ফ্লোর স্ক্রাবিং',
        descEn: 'Rotary machine scrubbing for tiles, mosaic, and marble floors.',
        descBn: 'টাইলস, মোজাইক ও মার্বেল ফ্লোর মেশিন দিয়ে স্ক্রাবিং।',
        detailPath: '/services/floor-cleaning',
      },
      {
        slug: 'balcony-roof-cleaning',
        nameEn: 'Balcony & Roof Cleaning',
        nameBn: 'ব্যালকনি ও ছাদ ক্লিনিং',
        descEn: 'Clear dust, moss, pigeon droppings, and stains from open spaces.',
        descBn: 'বারান্দা ও ছাদের ধুলো, শ্যাওলা ও দাগ সম্পূর্ণ পরিষ্কার।',
      },
    ],
  },
  {
    id: 'tank-drainage',
    titleEn: 'Tank & Drainage',
    titleBn: 'ট্যাংক ও ড্রেনেজ',
    shortEn: 'Tanks',
    shortBn: 'ট্যাংক',
    items: [
      {
        slug: 'septic-tank-cleaning',
        nameEn: 'Septic Tank Deep Cleaning',
        nameBn: 'সেপটিক ট্যাংক ডিপ ক্লিনিং',
        descEn: 'Safe emptying, washing, and cleaning for residential and building tanks.',
        descBn: 'বাসা ও ভবনের সেপটিক ট্যাংক নিরাপদে খালি ও ডিপ ক্লিনিং।',
        detailPath: '/services/septic-tank-cleaning',
      },
      {
        slug: 'water-tank-cleaning',
        nameEn: 'Water Tank Deep Cleaning',
        nameBn: 'পানির ট্যাংক ডিপ ক্লিনিং',
        descEn: 'Drain, scrub, and disinfect overhead and underground water tanks.',
        descBn: 'ছাদের ও আন্ডারগ্রাউন্ড পানির ট্যাংক খালি করে জীবাণুমুক্তকরণ।',
        detailPath: '/services/water-tank-cleaning',
      },
    ],
  },
  {
    id: 'furniture-fabric',
    titleEn: 'Furniture & Fabric',
    titleBn: 'ফার্নিচার ও ফেব্রিক',
    shortEn: 'Furniture',
    shortBn: 'ফার্নিচার',
    items: [
      {
        slug: 'sofa-cleaning',
        nameEn: 'Sofa Cleaning',
        nameBn: 'সোফা ক্লিনিং',
        descEn: 'Shampooing and vacuum extraction for fabric sofas per seat.',
        descBn: 'ফ্যাব্রিক সোফার শ্যাম্পু ওয়াশ ও ভ্যাকুয়াম ক্লিনিং।',
        priceFrom: 200,
        detailPath: '/services/sofa-cleaning',
      },
      {
        slug: 'mattress-cleaning',
        nameEn: 'Mattress Cleaning',
        nameBn: 'ম্যাট্রেস ক্লিনিং',
        descEn: 'Deep vacuuming and stain treatment for dust mites and odors.',
        descBn: 'ম্যাট্রেসের ধুলো, দাগ ও দুর্গন্ধ দূর করতে ডিপ ক্লিনিং।',
      },
      {
        slug: 'carpet-cleaning',
        nameEn: 'Carpet Cleaning',
        nameBn: 'কার্পেট ক্লিনিং',
        descEn: 'Deep shampoo wash and extraction for home and office rugs.',
        descBn: 'বাসা ও অফিসের কার্পেটের শ্যাম্পু ওয়াশ ও এক্সট্রাকশন।',
        priceFrom: 1200,
        detailPath: '/services/carpet-cleaning',
      },
      {
        slug: 'curtain-cleaning',
        nameEn: 'Curtain Cleaning',
        nameBn: 'পর্দা ক্লিনিং',
        descEn: 'Gentle fabric dust extraction and wash care for window curtains.',
        descBn: 'পর্দার ধুলো ও ময়লা দূর করতে যত্নসহকারে ফেব্রিক ক্লিনিং।',
      },
      {
        slug: 'chair-cleaning',
        nameEn: 'Chair Cleaning',
        nameBn: 'চেয়ার ক্লিনিং',
        descEn: 'Shampoo and sanitize dining, lounge, and cushioned office chairs.',
        descBn: 'ডাইনিং ও অফিসের কুশন চেয়ার শ্যাম্পু ও জীবাণুমুক্তকরণ।',
      },
    ],
  },
  {
    id: 'commercial',
    titleEn: 'Commercial & Institutional',
    titleBn: 'কমার্শিয়াল ও প্রাতিষ্ঠানিক',
    shortEn: 'Commercial',
    shortBn: 'কমার্শিয়াল',
    items: [
      {
        slug: 'restaurant-cleaning',
        nameEn: 'Restaurant Cleaning',
        nameBn: 'রেস্টুরেন্ট ক্লিনিং',
        descEn: 'Dining area, commercial kitchen, hood, and grease hygiene clean.',
        descBn: 'রেস্টুরেন্টের ডাইনিং, কিচেন ও হাইজিন ডিপ ক্লিনিং।',
        detailPath: '/sectors/restaurant',
      },
      {
        slug: 'clinic-cleaning',
        nameEn: 'Clinic Cleaning',
        nameBn: 'ক্লিনিক ক্লিনিং',
        descEn: 'Medical-grade surface sanitization for patient rooms and lobbies.',
        descBn: 'রোগীর কক্ষ, ওয়েটিং এরিয়া ও ক্লিনিকের জীবাণুমুক্ত ক্লিনিং।',
        detailPath: '/sectors/hospital',
      },
      {
        slug: 'school-cleaning',
        nameEn: 'School Cleaning',
        nameBn: 'স্কুল ক্লিনিং',
        descEn: 'Classrooms, corridors, desks, and washrooms for campuses.',
        descBn: 'ক্লাসরুম, ডেস্ক, করিডোর ও স্কুলের ওয়াশরুম পরিষ্কার।',
        detailPath: '/sectors/school',
      },
      {
        slug: 'office-cleaning',
        nameEn: 'Office Deep Cleaning',
        nameBn: 'অফিস ডিপ ক্লিনিং',
        descEn: 'Workstations, glass partitions, carpets, pantry, and restrooms.',
        descBn: 'ওয়ার্কস্টেশন, গ্লাস, প্যান্ট্রি ও পুরো অফিসের ডিপ ক্লিনিং।',
        detailPath: '/services/office-cleaning',
      },
      {
        slug: 'hospital-diagnostic-cleaning',
        nameEn: 'Hospital & Diagnostic Center Cleaning',
        nameBn: 'হাসপাতাল ও ডায়াগনস্টিক সেন্টার ক্লিনিং',
        descEn: 'Strict hygiene protocols for labs, wards, and reception zones.',
        descBn: 'ওয়ার্ড, ল্যাব ও ডায়াগনস্টিক সেন্টারের জীবাণুমুক্ত ক্লিনিং।',
        detailPath: '/sectors/hospital',
      },
      {
        slug: 'showroom-retail-cleaning',
        nameEn: 'Showroom & Retail Store Cleaning',
        nameBn: 'শো-রুম ও রিটেইল স্টোর ক্লিনিং',
        descEn: 'Spotless floors, display glass, shelves, and customer entryways.',
        descBn: 'শো-রুমের ফ্লোর, ডিসপ্লে গ্লাস ও রিটেইল স্টোর ঝকঝকে পরিষ্কার।',
      },
      {
        slug: 'hotel-resort-cleaning',
        nameEn: 'Hotel & Resort Cleaning',
        nameBn: 'হোটেল ও রিসোর্ট ক্লিনিং',
        descEn: 'Guest rooms, lobbies, carpets, and banquet area deep cleaning.',
        descBn: 'হোটেল রুম, লবি ও রিসোর্টের ডিপ ক্লিনিং ও স্যানিটাইজেশন।',
      },
      {
        slug: 'warehouse-factory-cleaning',
        nameEn: 'Warehouse & Factory Cleaning',
        nameBn: 'ওয়্যারহাউস ও ফ্যাক্টরি ক্লিনিং',
        descEn: 'Heavy-duty floor scrubbing, dust removal, and industrial upkeep.',
        descBn: 'কারখানা ও গুদামের ফ্লোর স্ক্রাবিং ও ভারী ধুলো-ময়লা পরিষ্কার।',
      },
    ],
  },
  {
    id: 'exterior-construction',
    titleEn: 'Exterior & Construction',
    titleBn: 'এক্সটেরিয়র ও কনস্ট্রাকশন',
    shortEn: 'Exterior',
    shortBn: 'এক্সটেরিয়র',
    items: [
      {
        slug: 'post-construction-cleaning',
        nameEn: 'Post-Construction Cleaning',
        nameBn: 'পোস্ট-কনস্ট্রাকশন ক্লিনিং',
        descEn: 'Clear cement dust, paint drops, and debris from newly built spaces.',
        descBn: 'নতুন ভবন নির্মাণের পর সিমেন্ট, রঙের দাগ ও ধুলো পরিষ্কার।',
      },
      {
        slug: 'post-renovation-cleaning',
        nameEn: 'Post-Renovation Cleaning',
        nameBn: 'রিনোভেশন পরবর্তী ক্লিনিং',
        descEn: 'Remove fine renovation dust, grout haze, and paint spots.',
        descBn: 'রিনোভেশনের পর সূক্ষ্ম ধুলো, রঙের ফোঁটা ও দাগ পরিষ্কার।',
        detailPath: '/services/post-renovation-cleaning',
      },
      {
        slug: 'glass-cleaning',
        nameEn: 'Glass & Window Cleaning',
        nameBn: 'গ্লাস ও উইন্ডো ক্লিনিং',
        descEn: 'Streak-free windows, sliding doors, partitions, and building glass.',
        descBn: 'জানালা, থাই গ্লাস ও ভবনের কাঁচ দাগমুক্তভাবে পরিষ্কার।',
        priceFrom: 120,
        detailPath: '/services/glass-cleaning',
      },
      {
        slug: 'parking-garage-cleaning',
        nameEn: 'Parking & Garage Cleaning',
        nameBn: 'পার্কিং ও গ্যারেজ ক্লিনিং',
        descEn: 'Pressure washing for oil stains, tire marks, and dusty ramps.',
        descBn: 'গ্যারেজ ও পার্কিংয়ের তেল-ময়লা ও ধুলো প্রেশার ওয়াশ করে পরিষ্কার।',
      },
    ],
  },
  {
    id: 'appliances-specialized',
    titleEn: 'Appliances & Specialized',
    titleBn: 'যন্ত্রপাতি ও বিশেষায়িত',
    shortEn: 'Appliances',
    shortBn: 'যন্ত্রপাতি',
    items: [
      {
        slug: 'ac-servicing-cleaning',
        nameEn: 'AC Servicing & Cleaning',
        nameBn: 'এসি সার্ভিসিং ও ক্লিনিং',
        descEn: 'Filter wash, indoor coil cleaning, and cooling maintenance.',
        descBn: 'এসি ফিল্টার ও কয়েল ওয়াশসহ সম্পূর্ণ সার্ভিসিং ও ক্লিনিং।',
      },
      {
        slug: 'fridge-oven-cleaning',
        nameEn: 'Fridge & Oven Cleaning',
        nameBn: 'ফ্রিজ ও ওভেন ক্লিনিং',
        descEn: 'Food-safe interior degreasing and odor removal for appliances.',
        descBn: 'ফ্রিজ ও ওভেনের ভেতরের তেলচিটে দাগ ও দুর্গন্ধ নিরাপদে পরিষ্কার।',
      },
      {
        slug: 'swimming-pool-cleaning',
        nameEn: 'Swimming Pool Cleaning',
        nameBn: 'সুইমিং পুল ক্লিনিং',
        descEn: 'Pool scrubbing, algae removal, and water-area hygiene service.',
        descBn: 'পুলের দেয়াল ও তলদেশ স্ক্রাবিং, শ্যাওলা ও ময়লা পরিষ্কার।',
      },
    ],
  },
  {
    id: 'pest-control',
    titleEn: 'Pest Control',
    titleBn: 'পেস্ট কন্ট্রোল',
    shortEn: 'Pest Control',
    shortBn: 'পেস্ট কন্ট্রোল',
    items: [
      {
        slug: 'pest-control',
        nameEn: 'Pest Control',
        nameBn: 'পেস্ট কন্ট্রোল',
        descEn: 'Safe treatment for cockroaches, ants, bed bugs, and household pests.',
        descBn: 'তেলাপোকা, পিঁপড়া, ছারপোকাসহ ঘরের পোকামাকড় দমন।',
        detailPath: '/services/pest-control',
      },
    ],
  },
];

export const TOTAL_SERVICE_COUNT = SERVICE_CATEGORIES.reduce(
  (sum, cat) => sum + cat.items.length,
  0,
);

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Keep legacy slugs selectable inside Residential so existing package/blog deep links pre-select cleanly.
const LEGACY_RESIDENTIAL_OPTIONS = [
  { slug: 'regular-cleaning', nameEn: 'Regular home cleaning (Basic Clean)', nameBn: 'নিয়মিত বাসা পরিষ্কার (বেসিক ক্লিন)' },
  { slug: 'deep-cleaning', nameEn: 'Deep cleaning (Deep Clean)', nameBn: 'ডিপ ক্লিনিং (ডিপ ক্লিন)' },
  { slug: 'bedroom-cleaning', nameEn: 'Bedroom cleaning', nameBn: 'বেডরুম পরিষ্কার' },
];

export function buildServiceSelectHtml(lang: 'en' | 'bn'): string {
  const isBn = lang === 'bn';
  const placeholder = isBn ? 'সার্ভিস বেছে নিন' : 'Choose a service';
  const groups = SERVICE_CATEGORIES.map((cat) => {
    const label = escapeAttr(isBn ? cat.titleBn : cat.titleEn);
    const items = cat.items.map(
      (i) =>
        `<option value="${escapeAttr(i.slug)}">${escapeAttr(isBn ? i.nameBn : i.nameEn)}</option>`,
    );
    if (cat.id === 'residential') {
      for (const leg of LEGACY_RESIDENTIAL_OPTIONS) {
        items.push(
          `<option value="${escapeAttr(leg.slug)}">${escapeAttr(isBn ? leg.nameBn : leg.nameEn)}</option>`,
        );
      }
    }
    return `<optgroup label="${label}">${items.join('')}</optgroup>`;
  }).join('');
  return `<select name="service" required><option value="" selected>${placeholder}</option>${groups}</select>`;
}

export function buildMultiServicePickerHtml(lang: 'en' | 'bn'): string {
  const isBn = lang === 'bn';
  const summaryLabel = isBn
    ? '+ আরও সার্ভিস যোগ করুন (ঐচ্ছিক)'
    : '+ Add more services (optional)';
  const helper = isBn
    ? 'একই অর্ডারে একাধিক সার্ভিস নিতে চাইলে টিক দিন — ইনভয়েসে ১, ২, ৩ সিরিয়ালে চলে আসবে।'
    : 'Check extra services to include in the same order — each will appear as 1, 2, 3 in your invoice.';
  const groups = SERVICE_CATEGORIES.map((cat) => {
    const title = escapeAttr(isBn ? cat.titleBn : cat.titleEn);
    const items = cat.items
      .map((i) => {
        const label = escapeAttr(isBn ? i.nameBn : i.nameEn);
        return `<label class="ms-chip"><input type="checkbox" name="extra_services" value="${escapeAttr(i.slug)}" data-label="${label}" /><span>${label}</span></label>`;
      })
      .join('');
    return `<div class="ms-group"><p class="ms-group-title">${title}</p><div class="ms-grid">${items}</div></div>`;
  }).join('');

  return `<details class="multi-svc-picker" data-multi-svc>
  <summary>${summaryLabel} <span class="ms-count" data-ms-count hidden>0</span></summary>
  <div class="ms-body">
    <p class="muted ms-help">${helper}</p>
    ${groups}
  </div>
</details>
<div class="ms-selected" data-ms-selected hidden></div>`;
}
