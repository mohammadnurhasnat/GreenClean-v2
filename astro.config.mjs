import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';

const siteUrl =
  process.env.PUBLIC_SITE_URL || 'https://green-clean-service.mohammadnurhasnat.workers.dev';

export default defineConfig({
  site: siteUrl,
  output: 'static',
  trailingSlash: 'never',
  adapter: cloudflare({
    imageService: 'passthrough',
    prerenderEnvironment: 'node',
  }),
  integrations: [
    sitemap({
      i18n: {
        defaultLocale: 'en',
        locales: {
          en: 'en-BD',
          bn: 'bn-BD',
        },
      },
      filter: (page) => !page.includes('/404') && !page.includes('/admin'),
    }),
  ],
});
