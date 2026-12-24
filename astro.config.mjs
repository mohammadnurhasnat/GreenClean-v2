import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';

// Set PUBLIC_SITE_URL in your environment or .env before launching to generate
// exact canonical URLs, hreflang links, and sitemap entries.
const siteUrl = process.env.PUBLIC_SITE_URL || 'https://greenclean.example.com';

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
      filter: (page) => !page.includes('/404'),
    }),
  ],
});
