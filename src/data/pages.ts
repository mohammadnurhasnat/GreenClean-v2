import rawPages from './pages.json';
import type { Lang } from '../config/site';

export interface PageEntry {
  path: string;
  lang: Lang;
  title: string;
  description: string;
  main: string;
  hasTurnstile: boolean;
  faqs: Array<{ q: string; a: string }>;
}

export const ALL_PAGES = rawPages as PageEntry[];

export function getPageByPath(path: string): PageEntry | undefined {
  return ALL_PAGES.find((p) => p.path === path);
}

export function buildExtraSchema(page: PageEntry, siteUrl: string): Record<string, unknown>[] {
  const extra: Record<string, unknown>[] = [];
  if (/\/(services|areas|sectors)\//.test(page.path)) {
    extra.push({
      '@type': 'Service',
      name: page.title.split('|')[0].trim(),
      description: page.description,
      areaServed: 'Dhaka',
      provider: {
        '@type': 'LocalBusiness',
        name: 'Green Clean Service',
        url: siteUrl,
      },
    });
  }
  if (page.faqs.length > 0) {
    extra.push({
      '@type': 'FAQPage',
      mainEntity: page.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.a,
        },
      })),
    });
  }
  return extra;
}
