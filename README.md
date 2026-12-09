# Emergent Instruments landing page

This repository serves [emergentinstruments.com](https://emergentinstruments.com/). The page lives in `public/index.html`. Its fonts, product icons and diagrams live in `public/_site/`.

## Development and deployment

Install dependencies with `npm ci`. Run `npm run dev` to preview the page. The Worker serves static assets and forwards legacy product paths to Blobjot through the Cloudflare service binding configured in `wrangler.jsonc`.

With access to the Emergent Instruments Cloudflare account, run `npm run deploy:staging` and check [staging](https://site-staging.emergentinstruments.com/). Run `npm run deploy:production` to publish the verified page. Set `CLOUDFLARE_ACCOUNT_ID` when the authenticated user has access to multiple accounts.

The source for the social preview image is `og-image.html`. Render it at 1200 by 630 pixels to update `public/og-image.png`.
