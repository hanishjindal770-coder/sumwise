// One place to change the brand, domain and monetization settings.
export const SITE = {
  name: 'PrudentCalc',
  // IMPORTANT: set this to your real domain before deploying (used for canonical URLs, sitemap and Open Graph).
  // Always https, even if the host reports http before HTTPS enforcement is switched on.
  url: (process.env.SITE_URL || 'https://prudentcalc.com').replace(/^http:\/\/(?!localhost)/, 'https://'),
  tagline: 'Free calculators for money, health, math and everyday life',
  description:
    'Free calculators for mortgages, loans, taxes, paychecks, health, math, dates and home projects. See the math behind every answer and compare scenarios.',
  email: 'hello@prudentcalc.com',
  locale: 'en_US',
  // Google AdSense publisher ID, e.g. 'ca-pub-1234567890123456'. Leave empty to render no ads.
  adsenseClient: process.env.ADSENSE_CLIENT || '',
  // Google Analytics 4 measurement ID, e.g. 'G-XXXXXXX'. Leave empty to disable.
  gaId: process.env.GA_ID || '',
  // Search Console verification token (the content="" value). Leave empty to omit.
  googleSiteVerification: process.env.GOOGLE_SITE_VERIFICATION || '',
};
