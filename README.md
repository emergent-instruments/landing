# Emergent Instruments landing page

This repository serves [emergentinstruments.com](https://emergentinstruments.com/). The page lives in `public/index.html`. Its fonts, product icons and diagrams live in `public/_site/`.

## Development and deployment

Install dependencies with `npm ci`. Run `npm run dev` to preview the page. The Worker serves static assets and forwards legacy product paths to Blobjot through the Cloudflare service binding configured in `wrangler.jsonc`.

With access to the Emergent Instruments Cloudflare account, run `npm run deploy:staging` and check [staging](https://site-staging.emergentinstruments.com/). Run `npm run deploy:production` to publish the verified page. Set `CLOUDFLARE_ACCOUNT_ID` when the authenticated user has access to multiple accounts.

The source for the social preview image is `og-image.html`. Render it at 1200 by 630 pixels to update `public/og-image.png`.

## Admin dashboard

Open `/admin` on the canonical host and request a code using your Blobjot operator email. The site uses Blobjot’s email sign-in and checks the current Ei operator role on every dashboard request. The host-only dashboard cookie ends at sign-out or when the underlying signed session expires.

The dashboard queries aggregate counts from the three product databases on page load. Ready Room excludes provisional accounts, demo rooms and temporary rooms. Blobjot excludes demo products. Current room and product totals exclude archived records, while their creation charts include records later archived. Coevolent counts client records and work stored in its production database. The Coevolent staging workbench uses an isolated admin database and artifact bucket. The seven-day window includes the current UTC day through the page load time.

Run the dashboard route tests with `node --test test/admin.test.mjs`.

The top tabs under `/admin` switch products. Each product’s sidebar selects its workbench views and collapses into a view menu on small screens. Ei hosts shared administration and cross-product services. Product services run on the owning product’s domain, including simulations on Coevolent. Ready Room’s Austin campaign and its linked pitch images are prepared at build time and bundled into the private Worker. The operator-only research routes serve this snapshot. Blobjot uses the December 1 early-user prospect list. Coevolent provides inquiries, simulation run records, persona panels, outreach activity and artifacts. The Ei Worker serves the admin UI and works with the product records and files. Simulation execution and reports stay on Coevolent. Blobjot’s Activation and Waitlist and access views use the workspace session with Blobjot’s operator API.

The Ready Room Users, Waitlist and Onboarding tests run inside the Ei Worker with the Ei operator session. Deployment compiles the shared Ready Room domain handlers from its app checkout (set `RR_APP_SOURCE` to override the local path). Ei binds the product database, organization job stores and activation email sender directly.

The deployment build reads the local outreach sources. On another machine, set `RR_OUTREACH_SOURCE` to the Austin campaign directory and `BLOBJOT_OUTREACH_PLAN` to the curated prospect plan. Generated campaign files live under the git-ignored `.admin-data/` directory.

The product workbench build pins Coevolent and Blobjot source revisions in `scripts/bundle-product-tools.mjs`. Set `COE_WORKBENCH_SOURCE` or `BLOBJOT_APP_SOURCE` when the local Git checkouts are elsewhere. Legacy dashboard routes redirect to the Ei product and view, preserving record IDs and supported filters.

### Ei outreach

Open [Ei → Outreach](https://emergentinstruments.com/admin?product=ei&tab=outreach)
from the workbench product tabs. Contacts are scoped to the signed-in Ei
operator’s account ID. The private D1 database is independent of the product
databases and uses separate staging and production bindings. The repository
contains only the schema. Load outreach records directly into the appropriate
D1 database and keep source data outside Git.

Apply schema changes with `npx wrangler d1 migrations apply EI_OUTREACH --env staging --remote`
and then with `--env production` for production.

### Ei investor connections

[Ei → Investors](https://emergentinstruments.com/admin?product=ei&tab=investors)
uses the outreach workbench and private D1 binding. Investor records and sent
flags are scoped to their operator account. Connection notes distinguish
LinkedIn degree from a potential introduction. Published check figures retain
their attribution to an investor, fund, accelerator, or angel network.

### Admin agents over MCP

Add `https://emergentinstruments.com/mcp/workbench` to a remote MCP client using Streamable HTTP and OAuth. Staging uses `https://site-staging.emergentinstruments.com/mcp/workbench`. The dashboard and **Ei → Admins** provide a copyable agent setup prompt. Sign in with the admin email code and allow selected products or all four products on a single connection. Each connection acts for the signing admin. Multi-product connections prefix tool names with the product (for example, `ei_edit_contact` and `ready_room_list_prospects`). Single-product connections retain their original tool names. Under **Ei → Admins → Agent connections**, each admin can review and revoke their connections.

The server advertises the tools for the selected product through `tools/list`.

| Product | Agent operations |
| --- | --- |
| Ei | List, create and edit the signing admin’s outreach contacts, including drafts, list and edit investor outreach drafts and notes, and set or clear sent status |
| Ready Room | List campaign prospects, update sent status, inspect releases and record onboarding check results |
| Blobjot | List outreach prospects and update sent status |
| Coevolent | List outreach messages, record delivery or engagement activity, and list or edit inquiries and simulation run records |

Contact edits accept the stable record ID and a partial fields object. For example, call `edit_contact` with `{"id":"<contact id>","fields":{"proposed_message":"Updated draft"}}`. Use `list_contacts` to find the ID. Status tools record changes in the workbench. Sending outreach and granting admin access are separate human actions.

The workbench uses its own OAuth issuer and KV namespace per environment. The MCP challenge supplies resource metadata and the authorization server supports dynamic client registration, client ID metadata documents, PKCE and refresh tokens. Each authenticated request rechecks the Ei admin role against the product identity database.
