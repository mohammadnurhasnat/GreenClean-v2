export type FlatSize = '1' | '2' | '3' | '4' | '5';
export type PackageId = 'essential' | 'complete' | 'deep';
export type FrequencyId = 'once' | 'weekly' | 'monthly';
export type OfficeFreq = 'daily' | 'three' | 'weekly';

export const FLAT_SIZES: Record<
  FlatSize,
  {
    en: string;
    bn: string;
    sqftEn: string;
    sqftBn: string;
    prices: Record<PackageId, number>;
  }
> = {
  '1': {
    en: '1 bed flat',
    bn: '১ বেডরুম ফ্ল্যাট',
    sqftEn: 'up to 700 sq ft',
    sqftBn: 'সর্বোচ্চ ৭০০ বর্গফুট',
    prices: { essential: 2500, complete: 3500, deep: 4500 },
  },
  '2': {
    en: '2 bed flat',
    bn: '২ বেডরুম ফ্ল্যাট',
    sqftEn: '700–1,100 sq ft',
    sqftBn: '৭০০–১,১০০ বর্গফুট',
    prices: { essential: 3200, complete: 4500, deep: 6000 },
  },
  '3': {
    en: '3 bed flat',
    bn: '৩ বেডরুম ফ্ল্যাট',
    sqftEn: '1,100–1,600 sq ft',
    sqftBn: '১,১০০–১,৬০০ বর্গফুট',
    prices: { essential: 4000, complete: 5800, deep: 7500 },
  },
  '4': {
    en: '4 bed flat',
    bn: '৪ বেডরুম ফ্ল্যাট',
    sqftEn: '1,600–2,200 sq ft',
    sqftBn: '১,৬০০–২,২০০ বর্গফুট',
    prices: { essential: 5000, complete: 7200, deep: 9500 },
  },
  '5': {
    en: 'Duplex',
    bn: 'ডুপ্লেক্স',
    sqftEn: '2,200–3,500 sq ft',
    sqftBn: '২,২০০–৩,৫০০ বর্গফুট',
    prices: { essential: 7000, complete: 10000, deep: 14000 },
  },
};

export const PACKAGES: Record<
  PackageId,
  { en: string; bn: string; defaultService: string }
> = {
  essential: { en: 'Basic Clean', bn: 'বেসিক ক্লিন', defaultService: 'regular-cleaning' },
  complete: { en: 'Standard Clean', bn: 'স্ট্যান্ডার্ড ক্লিন', defaultService: 'house-cleaning' },
  deep: { en: 'Deep Clean', bn: 'ডিপ ক্লিন', defaultService: 'deep-cleaning' },
};

export const SQFT_RATE_BDT = 4;

// Starting prices (BDT) for standalone services without flat package selection
export const SERVICE_BASE_PRICES: Record<string, number> = {
  'regular-cleaning': 2500,
  'house-cleaning': 2500,
  'deep-cleaning': 4500,
  'kitchen-cleaning': 1200,
  'bathroom-cleaning': 1200,
  'bedroom-cleaning': 1200,
  'sofa-cleaning': 200,
  'carpet-cleaning': 1200,
  'glass-cleaning': 120,
};

export const PROMO_CODES = {
  GC10: {
    code: 'GC10',
    percent: 10,
    minOrderBdt: 1599,
    maxDiscountBdt: 350,
    labelEn: '10% off first booking (orders ৳1,599+, up to ৳350)',
    labelBn: 'প্রথম বুকিংয়ে ১০% ছাড় (৳১,৫৯৯+ অর্ডারে, সর্বোচ্চ ৳৩৫০)',
  },
} as const;

export const FREQUENCY_DISCOUNT: Record<FrequencyId, number> = {
  once: 0,
  weekly: 10,
  monthly: 5,
};

export function calculateBookingQuote(input: {
  service?: string;
  size?: string;
  pkg?: string;
  frequency?: string;
  promo?: string;
}): {
  baseAmount: number | null;
  frequencyDiscount: number;
  promoCode: string | null;
  promoDiscount: number;
  promoError: string | null;
  finalAmount: number | null;
} {
  const sizeKey = (input.size || '') as FlatSize;
  const pkgKey = (input.pkg || '') as PackageId;
  const freqKey = (['once', 'weekly', 'monthly'].includes(input.frequency || '')
    ? input.frequency
    : 'once') as FrequencyId;

  let baseAmount: number | null = null;
  const hasPackage = Boolean(FLAT_SIZES[sizeKey] && PACKAGES[pkgKey]);
  if (hasPackage) {
    baseAmount = FLAT_SIZES[sizeKey].prices[pkgKey];
  } else if (input.service && SERVICE_BASE_PRICES[input.service]) {
    baseAmount = SERVICE_BASE_PRICES[input.service];
  }

  let frequencyDiscount = 0;
  // Repeat plans apply to Essential and Complete packages (per /pricing)
  const canApplyFreq =
    baseAmount !== null &&
    freqKey !== 'once' &&
    (!hasPackage || pkgKey === 'essential' || pkgKey === 'complete');
  if (canApplyFreq && baseAmount !== null) {
    frequencyDiscount = Math.round((baseAmount * FREQUENCY_DISCOUNT[freqKey]) / 100);
  }

  const afterFreq = baseAmount !== null ? baseAmount - frequencyDiscount : null;
  const normalizedPromo = (input.promo || '').trim().toUpperCase();
  let promoCode: string | null = null;
  let promoDiscount = 0;
  let promoError: string | null = null;

  if (normalizedPromo) {
    const rule = PROMO_CODES[normalizedPromo as keyof typeof PROMO_CODES];
    if (!rule) {
      promoError = 'INVALID_CODE';
    } else if (afterFreq !== null && afterFreq < rule.minOrderBdt) {
      promoError = 'MIN_ORDER_NOT_MET';
    } else {
      promoCode = rule.code;
      if (afterFreq !== null) {
        promoDiscount = Math.min(
          Math.round((afterFreq * rule.percent) / 100),
          rule.maxDiscountBdt,
        );
      }
    }
  }

  const finalAmount =
    afterFreq !== null ? Math.max(0, afterFreq - promoDiscount) : null;

  return {
    baseAmount,
    frequencyDiscount,
    promoCode,
    promoDiscount,
    promoError,
    finalAmount,
  };
}

// Configurable Dhaka office cleaning monthly estimate rates.
// Update these numbers anytime to match your final commercial rate card.
export const OFFICE_RATES = {
  // Base rate per square foot per month (BDT)
  perSqftMonthly: {
    daily: 12,
    three: 7.5,
    weekly: 4,
  } as Record<OfficeFreq, number>,
  // Minimum monthly charge per office frequency (BDT)
  minMonthly: {
    daily: 12000,
    three: 8000,
    weekly: 5000,
  } as Record<OfficeFreq, number>,
  // Additional monthly charge per washroom (BDT)
  perWashroom: {
    daily: 1500,
    three: 1000,
    weekly: 600,
  } as Record<OfficeFreq, number>,
  // Optional monthly pantry / kitchenette upkeep (BDT)
  pantryMonthly: {
    daily: 2500,
    three: 1500,
    weekly: 900,
  } as Record<OfficeFreq, number>,
  // Optional monthly interior/reachable glass & facade cleaning per sqft
  glassPerSqft: 2.5,
  glassMinMonthly: 2000,
  // Show a +/- band around the base estimate
  rangeVariance: 0.12,
} as const;

export function calculateOfficeEstimate(input: {
  sqft: number;
  freq: OfficeFreq;
  rooms: number;
  pantry: boolean;
  glass: boolean;
}): {
  baseMonthly: number;
  lowMonthly: number;
  highMonthly: number;
  breakdown: {
    floorCost: number;
    washroomCost: number;
    pantryCost: number;
    glassCost: number;
  };
} {
  const sqft = Math.max(100, Math.min(100000, Math.round(input.sqft || 0)));
  const rooms = Math.max(0, Math.min(50, Math.round(input.rooms || 0)));
  const freq: OfficeFreq = ['daily', 'three', 'weekly'].includes(input.freq)
    ? input.freq
    : 'daily';

  const floorCost = Math.round(sqft * OFFICE_RATES.perSqftMonthly[freq]);
  const washroomCost = Math.round(rooms * OFFICE_RATES.perWashroom[freq]);
  const pantryCost = input.pantry ? OFFICE_RATES.pantryMonthly[freq] : 0;
  const glassCost = input.glass
    ? Math.max(OFFICE_RATES.glassMinMonthly, Math.round(sqft * OFFICE_RATES.glassPerSqft))
    : 0;

  const rawTotal = floorCost + washroomCost + pantryCost + glassCost;
  const baseMonthly = Math.max(OFFICE_RATES.minMonthly[freq], rawTotal);
  const roundTo100 = (n: number) => Math.round(n / 100) * 100;

  return {
    baseMonthly: roundTo100(baseMonthly),
    lowMonthly: roundTo100(baseMonthly * (1 - OFFICE_RATES.rangeVariance)),
    highMonthly: roundTo100(baseMonthly * (1 + OFFICE_RATES.rangeVariance)),
    breakdown: {
      floorCost,
      washroomCost,
      pantryCost,
      glassCost,
    },
  };
}

export function formatBdt(amount: number, lang: 'en' | 'bn' = 'en'): string {
  const formatted = amount.toLocaleString('en-IN');
  if (lang === 'bn') {
    const bnDigits = '০১২৩৪৫৬৭৮৯';
    return '৳' + formatted.replace(/\d/g, (d) => bnDigits[Number(d)]);
  }
  return '৳' + formatted;
}
