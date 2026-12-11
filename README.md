# Emergent Instruments landing page

This repository serves [emergentinstruments.com](https://emergentinstruments.com/). The page lives in `public/index.html`. Its fonts, product icons and diagrams live in `public/_site/`.

## Development and deployment

Install dependencies with `npm ci`. Run `npm run dev` to preview the page. The Worker serves static assets and forwards legacy product paths to Blobjot through the Cloudflare service binding configured in `wrangler.jsonc`.

With access to the Emergent Instruments Cloudflare account, run `npm run deploy:staging` and check [staging](https://site-staging.emergentinstruments.com/). Run `npm run deploy:production` to publish the verified page. Set `CLOUDFLARE_ACCOUNT_ID` when the authenticated user has access to multiple accounts.

The source for the social preview image is `og-image.html`. Render it at 1200 by 630 pixels to update `public/og-image.png`.

## Admin dashboard

Open `/admin` on the canonical host and request a code using your Blobjot operator email. The site uses Blobjot’s email sign-in and checks the current Ei operator role on every dashboard request. The host-only dashboard cookie ends at sign-out or when the underlying signed session expires.

The dashboard queries aggregate counts from the three product databases on page load. Ready Room excludes provisional accounts, demo rooms and temporary rooms. Blobjot excludes demo products. Current room and product totals exclude archived records, while their creation charts include records later archived. Coevolent counts client records and work stored in its production database. Its staging section has no database binding. The seven-day window includes the current UTC day through the page load time.

Run the dashboard route tests with `node --test test/admin.test.mjs`.

Product tabs under `/admin` keep users and outreach scoped to Ready Room, Blobjot, or Coevolent. Ready Room’s Austin campaign and its linked pitch images are prepared at build time and bundled into the private Worker. The operator-only research routes serve this snapshot. Blobjot uses the December 1 early-user prospect list. Coevolent shows client organizations and inbound inquiries from its production database.

The Ready Room Users, Waitlist, and Onboarding tests tabs connect to the existing Ready Room operator service using the operator’s matching email. Ready Room checks its own session for milestones, activation emails, complimentary access, and release-checklist updates. Signing out of the workspace clears both dashboard cookies.

The deployment build reads the local outreach sources. On another machine, set `RR_OUTREACH_SOURCE` to the Austin campaign directory and `BLOBJOT_OUTREACH_PLAN` to the curated prospect plan. Generated campaign files live under the git-ignored `.admin-data/` directory.
