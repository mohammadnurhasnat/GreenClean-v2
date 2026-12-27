export type Lang = 'en' | 'bn';

const env = import.meta.env ?? {};

export const SITE = {
  name: 'Green Clean Service',
  shortName: 'GreenClean',
  phone: '+8801577464706',
  phoneDigits: '8801577464706',
  whatsappUrl: 'https://wa.me/8801577464706',
  // Replace via .env / wrangler.jsonc vars when adding a custom domain or socials
  siteUrl: (env.PUBLIC_SITE_URL || 'https://greenclean-v2.mohammadnurhasnat.workers.dev').replace(/\/$/, ''),
  facebookUrl: env.PUBLIC_FACEBOOK_URL || 'https://www.facebook.com/greenclean.dhaka',
  contactEmail: env.PUBLIC_CONTACT_EMAIL || 'gcleanbd@gmail.com',
  googleProfileUrl: 'https://share.google/quXsPQF2Cj1FjbaNI',
  googleReviewUrl: 'https://g.page/r/CbAFab508NpnEBM/review',
  turnstileSitekey: env.PUBLIC_TURNSTILE_SITEKEY || '0x4AAAAAAG_MWkXIuOxB1arj',
  address: {
    en: 'Shah Ali Bag, Mirpur 1, Dhaka 1216',
    bn: 'শাহ আলী বাগ, মিরপুর ১, ঢাকা ১২১৬',
    locality: 'Mirpur, Dhaka',
    country: 'BD',
  },
  hours: {
    en: 'Always open',
    bn: 'সবসময় খোলা',
  },
} as const;

export const NAV_ITEMS = {
  en: [
    { href: '/', label: 'Home' },
    { href: '/services', label: 'Services' },
    { href: '/pricing', label: 'Pricing' },
    { href: '/areas', label: 'Areas' },
    { href: '/business', label: 'Offices' },
    { href: '/offers', label: 'Offers' },
    { href: '/booking-status', label: 'Track Order' },
  ],
  bn: [
    { href: '/bn', label: 'হোম' },
    { href: '/bn/services', label: 'সার্ভিস' },
    { href: '/bn/pricing', label: 'দাম' },
    { href: '/bn/areas', label: 'এলাকা' },
    { href: '/bn/business', label: 'অফিস' },
    { href: '/bn/offers', label: 'অফার' },
    { href: '/bn/booking-status', label: 'ট্র্যাক করুন' },
  ],
} as const;

export const FOOTER_SERVICES = {
  en: [
    { href: '/services/regular-cleaning', label: 'Regular home cleaning' },
    { href: '/services/house-cleaning', label: 'House cleaning' },
    { href: '/services/deep-cleaning', label: 'Deep cleaning' },
    { href: '/services/kitchen-cleaning', label: 'Kitchen cleaning' },
    { href: '/services/bathroom-cleaning', label: 'Washroom cleaning' },
    { href: '/services/bedroom-cleaning', label: 'Bedroom cleaning' },
    { href: '/services/move-in-out-cleaning', label: 'Move-in and move-out cleaning' },
    { href: '/services/post-renovation-cleaning', label: 'Post-renovation cleaning' },
    { href: '/services/floor-cleaning', label: 'Floor cleaning' },
    { href: '/services/sofa-cleaning', label: 'Sofa cleaning' },
    { href: '/services', label: 'All services' },
  ],
  bn: [
    { href: '/bn/services/regular-cleaning', label: 'নিয়মিত বাসা পরিষ্কার' },
    { href: '/bn/services/house-cleaning', label: 'বাসা বাড়ি পরিষ্কার' },
    { href: '/bn/services/deep-cleaning', label: 'ডিপ ক্লিনিং' },
    { href: '/bn/services/kitchen-cleaning', label: 'কিচেন পরিষ্কার' },
    { href: '/bn/services/bathroom-cleaning', label: 'ওয়াশরুম পরিষ্কার' },
    { href: '/bn/services/bedroom-cleaning', label: 'বেডরুম পরিষ্কার' },
    { href: '/bn/services/move-in-out-cleaning', label: 'বাসা বদলের পরিষ্কার' },
    { href: '/bn/services/post-renovation-cleaning', label: 'রেনোভেশনের পর পরিষ্কার' },
    { href: '/bn/services/floor-cleaning', label: 'মেঝে পরিষ্কার' },
    { href: '/bn/services/sofa-cleaning', label: 'সোফা পরিষ্কার' },
    { href: '/bn/services', label: 'সব সার্ভিস' },
  ],
} as const;

export const FOOTER_AREAS = {
  en: [
    { href: '/areas/badda', label: 'Badda' },
    { href: '/areas/banani', label: 'Banani' },
    { href: '/areas/bashundhara', label: 'Bashundhara R/A' },
    { href: '/areas/dhanmondi', label: 'Dhanmondi' },
    { href: '/areas/gulshan', label: 'Gulshan' },
    { href: '/areas/mirpur', label: 'Mirpur' },
    { href: '/areas/mohammadpur', label: 'Mohammadpur' },
    { href: '/areas/uttara', label: 'Uttara' },
    { href: '/areas', label: 'All areas' },
  ],
  bn: [
    { href: '/bn/areas/badda', label: 'বাড্ডা' },
    { href: '/bn/areas/banani', label: 'বনানী' },
    { href: '/bn/areas/bashundhara', label: 'বসুন্ধরা' },
    { href: '/bn/areas/dhanmondi', label: 'ধানমন্ডি' },
    { href: '/bn/areas/gulshan', label: 'গুলশান' },
    { href: '/bn/areas/mirpur', label: 'মিরপুর' },
    { href: '/bn/areas/mohammadpur', label: 'মোহাম্মদপুর' },
    { href: '/bn/areas/uttara', label: 'উত্তরা' },
    { href: '/bn/areas', label: 'সব এলাকা' },
  ],
} as const;

// Dead links (/reviews, /gallery, /verify) intentionally removed until real data exists.
export const FOOTER_COMPANY = {
  en: [
    { href: '/about', label: 'About' },
    { href: '/contact', label: 'Contact' },
    { href: '/sectors', label: 'Sectors' },
    { href: '/blog', label: 'Blog' },
    { href: '/faq', label: 'FAQ' },
    { href: '/booking-status', label: 'Booking status' },
    { href: '/careers', label: 'Careers' },
    { href: '/privacy', label: 'Privacy' },
    { href: '/terms', label: 'Terms' },
    { href: '/cancellation', label: 'Cancellation' },
  ],
  bn: [
    { href: '/bn/about', label: 'আমাদের সম্পর্কে' },
    { href: '/bn/contact', label: 'যোগাযোগ' },
    { href: '/bn/sectors', label: 'যাদের কাজ করি' },
    { href: '/bn/blog', label: 'ব্লগ' },
    { href: '/bn/faq', label: 'সাধারণ প্রশ্ন' },
    { href: '/bn/booking-status', label: 'বুকিং স্ট্যাটাস' },
    { href: '/bn/careers', label: 'চাকরি' },
    { href: '/bn/privacy', label: 'গোপনীয়তা' },
    { href: '/bn/terms', label: 'শর্তাবলী' },
    { href: '/bn/cancellation', label: 'বাতিল নীতি' },
  ],
} as const;

export function altLangPath(currentPath: string): { lang: Lang; href: string } {
  const clean = currentPath === '/' ? '/' : currentPath.replace(/\/$/, '');
  if (clean === '/bn') return { lang: 'en', href: '/' };
  if (clean.startsWith('/bn/')) return { lang: 'en', href: clean.slice(3) || '/' };
  if (clean === '/') return { lang: 'bn', href: '/bn' };
  return { lang: 'bn', href: `/bn${clean}` };
}

export function isNavCurrent(currentPath: string, navHref: string): boolean {
  const p = currentPath === '/' ? '/' : currentPath.replace(/\/$/, '');
  if (navHref === '/' || navHref === '/bn') return p === navHref;
  return p === navHref || p.startsWith(`${navHref}/`);
}
