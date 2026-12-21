import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';

const origin = 'https://emergentinstruments.com';
const repoDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const migrationsDir = path.join(repoDir, 'migrations', 'crude-directory');
const schemaSql = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8'))
  .join('\n');

function makeD1(sql) {
  const wrapStmt = (query, boundArgs = []) => ({
    bind(...args) {
      return wrapStmt(query, args);
    },
    async all() {
      const stmt = sql.prepare(query);
      return { results: stmt.all(...boundArgs) };
    },
    async first() {
      const stmt = sql.prepare(query);
      return stmt.get(...boundArgs) ?? null;
    },
    async run() {
      const stmt = sql.prepare(query);
      const info = stmt.run(...boundArgs);
      return {
        meta: {
          changes: info.changes,
          last_row_id: Number(info.lastInsertRowid || 0),
        },
      };
    },
    _exec() {
      const stmt = sql.prepare(query);
      return { results: stmt.all(...boundArgs) };
    },
  });
  return {
    prepare(query) {
      return wrapStmt(query);
    },
    async batch(stmts) {
      return stmts.map((s) => s._exec());
    },
  };
}

function seedDirectoryDb() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(schemaSql);
  sql.exec(`
    INSERT INTO directory_metadata (key, value) VALUES ('edition', '2014');
    INSERT INTO companies (id, name, start_page, end_page, office_count, contact_count)
      VALUES (1, 'Phillips 66', 106, 107, 1, 2),
             (2, 'Genesis Energy', 42, 42, 1, 1);
    INSERT INTO offices (id, company_id, full_address, street_address, city, state_province, postal_code, country, first_page)
      VALUES (10, 1, '3010 Briarpark Dr, Houston, TX 77042', '3010 Briarpark Dr', 'Houston', 'TX', '77042', 'USA', 106),
             (20, 2, '919 Milam St, Houston, TX 77002', '919 Milam St', 'Houston', 'TX', '77002', 'USA', 42);
    INSERT INTO contacts (id, company_id, office_id, page_number, entry_order, raw_company_header, is_continuation, address_printed, full_name, last_name, first_name, title, region, phone, fax, cell, email, yahoo_id, other_contact_info)
      VALUES (101, 1, 10, 106, 1, 'Phillips 66', 0, '3010 Briarpark Dr', 'Paul, Michael', 'Paul', 'Michael', 'Crude Oil Trader', 'Gulf Coast', '832-765-4332', NULL, '281-222-1849', 'michael.e.paul@p66.com', 'mikepaul1417', NULL),
             (102, 1, 10, 106, 2, 'Phillips 66', 0, '3010 Briarpark Dr', 'Urbina, Hugo H.', 'Urbina', 'Hugo', 'Manager Lease Supply', 'Gulf Coast', '832-765-1000', NULL, NULL, 'hugo.urbina@p66.com', NULL, NULL),
             (103, 2, 20, 42, 1, 'Genesis Energy', 0, '919 Milam St', 'Doe, Jane', 'Doe', 'Jane', 'VP Supply', 'Texas', '713-555-0100', NULL, NULL, 'jane@genesis.example', NULL, NULL);
    INSERT INTO table_of_contents (id, toc_page, entry_order, company_name, start_page, company_id)
      VALUES (1, 1, 1, 'Genesis Energy', 42, 2), (2, 2, 2, 'Phillips 66', 106, 1);
    INSERT INTO name_index (id, index_sheet, printed_index_page, entry_order, name, page_number, matched_contact_id)
      VALUES (1, 1, 'A-Z', 1, 'Paul, Michael', 106, 101);
    INSERT INTO contact_updates (contact_id, info_status, contacted, contacted_at, contacted_outcome, outreach_notes, email_draft, outdated_fields, updated_company, updated_title, updated_region, updated_phone, updated_cell, updated_fax, updated_email, updated_yahoo_id, updated_address, linkedin_url, location, priority, notes, updated_at)
      VALUES (101, 'updated', 1, '2026-12-17', 'rejected', 'contact Hugo Urbina', 'Howdy Michael, custom draft', 'phone,email', 'Caltex Energy International', '', '', '', '', '', '', '', '', 'https://linkedin.com/in/mpaul', 'San Antonio, TX', 1, 'Moved to Caltex', '2026-12-17T17:20:09Z'),
             (102, 'up_to_date', 1, '2026-12-17', 'neutral', 'Left VM', 'Howdy Hugo, tailored draft', '', '', '', '', '', '', '', '', '', '', 'https://linkedin.com/in/hurbina', 'Fulshear, TX', 1, 'Still at P66', '2026-12-17T18:35:25Z');
    INSERT INTO geocodes (address, lat, lon, precision, source, geocoded_at)
      VALUES ('3010 Briarpark Dr, Houston, TX 77042', 29.7367, -95.5555, 'street', 'census', '2026-12-17T00:00:00Z'),
             ('919 Milam St, Houston, TX 77002', 29.7589, -95.3677, 'street', 'census', '2026-12-17T00:00:00Z'),
             ('@place: San Antonio, TX', 29.4241, -98.4936, 'city', 'nominatim', '2026-12-17T00:00:00Z'),
             ('@place: Fulshear, TX', 29.6894, -95.8986, 'city', 'nominatim', '2026-12-17T00:00:00Z');
  `);
  return sql;
}

function makeEnv({ operator = true, sql = seedDirectoryDb() } = {}) {
  return {
    SITE_HOST: 'emergentinstruments.com',
    CRUDE_DIR: makeD1(sql),
    BJ: {
      prepare() {
        return {
          bind() {
            return { async first() { return { ok: 1 }; } };
          },
        };
      },
    },
    ASSETS: {
      async fetch(req) {
        const p = new URL(req.url).pathname;
        if (p === '/_crude-directory/index.html') {
          return new Response('<!doctype html><title>Crude Oil Directory</title>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
        if (p === '/_crude-directory/app.js') {
          return new Response('/* directory app */', {
            status: 200,
            headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
          });
        }
        return new Response('Not found', { status: 404 });
      },
    },
    APP: {
      async fetch(req) {
        const p = new URL(req.url).pathname;
        if (p === '/auth/email/verify') {
          return new Response('{}', {
            headers: { 'Set-Cookie': 'ei_session=op-session; HttpOnly; Secure' },
          });
        }
        if (p === '/api/session' && req.headers.get('Cookie') === 'ei_session=op-session') {
          return Response.json({ accountId: 'admin-1', isOperator: operator });
        }
        return new Response(null, { status: 401 });
      },
    },
  };
}

function req(pathname, options = {}) {
  return new Request(origin + pathname, options);
}

const adminHeaders = { Cookie: '__Host-ei_operator=op-session', Origin: origin };

test('unlisted crude directory strictly enforces admin auth and blocks direct asset access', async () => {
  const env = makeEnv({ operator: false });
  env.CRUDE_DIR = {
    prepare() {
      assert.fail('Must not query CRUDE_DIR when unauthenticated');
    },
    batch() {
      assert.fail('Must not batch CRUDE_DIR when unauthenticated');
    },
  };
  env.ASSETS = {
    async fetch() {
      assert.fail('Must not serve ASSETS when unauthenticated');
    },
  };

  // HTML root prompts admin sign-in and redirects back to /admin/crude-directory
  const rootRes = await worker.fetch(req('/admin/crude-directory'), env);
  assert.equal(rootRes.status, 401);
  assert.match(rootRes.headers.get('X-Robots-Tag'), /noindex/);
  assert.match(rootRes.headers.get('Cache-Control'), /no-store/);
  const rootHtml = await rootRes.text();
  assert.match(rootHtml, /value="\/admin\/crude-directory"/);

  // API returns 401 JSON without querying DB
  const apiRes = await worker.fetch(req('/admin/crude-directory/api/contacts'), env);
  assert.equal(apiRes.status, 401);
  assert.equal((await apiRes.json()).error, 'Unauthorized');

  // Static sub-assets return 401 without calling ASSETS
  const jsRes = await worker.fetch(req('/admin/crude-directory/static/app.js'), env);
  assert.equal(jsRes.status, 401);

  // Direct internal asset path returns 404 even when authenticated as admin
  const authEnv = makeEnv({ operator: true });
  const directRes = await worker.fetch(
    req('/_crude-directory/index.html', { headers: adminHeaders }),
    authEnv,
  );
  assert.equal(directRes.status, 404);
  assert.match(directRes.headers.get('X-Robots-Tag'), /noindex/);

  // Public site & sitemap never list the route
  const indexHtml = fs.readFileSync(path.join(repoDir, 'public', 'index.html'), 'utf8');
  const sitemap = fs.readFileSync(path.join(repoDir, 'public', 'sitemap.xml'), 'utf8');
  assert.doesNotMatch(indexHtml, /crude-directory/i);
  assert.doesNotMatch(sitemap, /crude-directory/i);

  // Unauthenticated /admin must not leak the directory link
  const unauthAdmin = await worker.fetch(req('/admin'), env);
  assert.equal(unauthAdmin.status, 401);
  assert.doesNotMatch(await unauthAdmin.text(), /crude-directory/i);
});

test('main Ei admin page and Ei sidebar link to the crude directory for signed-in operators', async () => {
  const env = makeEnv({ operator: true });
  const stubDb = {
    prepare() {
      return {
        bind() { return this; },
        async all() { return { results: [] }; },
        async first() { return null; },
      };
    },
    async batch() {
      return [{ results: [{ n0: 0, n1: 0, n2: 0, n3: 0, n4: 0 }] }, { results: [] }];
    },
  };
  env.RR = stubDb;
  env.BJ = stubDb;
  env.CO = stubDb;
  env.EI_OUTREACH = stubDb;
  env.rrProspects = [];

  const mainAdmin = await worker.fetch(req('/admin', { headers: adminHeaders }), env);
  assert.equal(mainAdmin.status, 200);
  const mainHtml = await mainAdmin.text();
  assert.match(mainHtml, /href="\/admin\/crude-directory"/);
  assert.match(mainHtml, /Open Crude Oil Directory/);

  const eiAdmin = await worker.fetch(
    req('/admin?product=ei&tab=admins', { headers: adminHeaders }),
    env,
  );
  assert.equal(eiAdmin.status, 200);
  const eiHtml = await eiAdmin.text();
  assert.match(eiHtml, /href="\/admin\/crude-directory"/);
  assert.match(eiHtml, /Crude Oil Directory/);
});

test('admin sign-in preserves redirect back to unlisted crude directory', async () => {
  const env = makeEnv({ operator: true });
  const verify = await worker.fetch(
    req('/admin/verify', {
      method: 'POST',
      headers: { Origin: origin },
      body: new URLSearchParams({
        email: 'operator@example.test',
        code: '123456',
        next: '/admin/crude-directory',
      }),
    }),
    env,
  );
  assert.equal(verify.status, 303);
  assert.equal(verify.headers.get('Location'), '/admin/crude-directory');
});

test('authenticated admin can browse, search, filter, sort by distance, edit outreach, export CSV, and manage trips', async () => {
  const env = makeEnv({ operator: true });

  // Page & static assets served with private headers and strict CSP (no unsafe-inline scripts)
  const pageRes = await worker.fetch(
    req('/admin/crude-directory', { headers: adminHeaders }),
    env,
  );
  assert.equal(pageRes.status, 200);
  assert.match(pageRes.headers.get('Content-Security-Policy'), /script-src 'self'/);
  assert.match(pageRes.headers.get('X-Robots-Tag'), /noindex, nofollow, noarchive/);
  assert.match(await pageRes.text(), /Crude Oil Directory/);

  const assetRes = await worker.fetch(
    req('/admin/crude-directory/static/app.js', { headers: adminHeaders }),
    env,
  );
  assert.equal(assetRes.status, 200);
  assert.match(await assetRes.text(), /directory app/);

  // Overview
  const ov = await (
    await worker.fetch(req('/admin/crude-directory/api/overview', { headers: adminHeaders }), env)
  ).json();
  assert.equal(ov.counts.contacts, 3);
  assert.equal(ov.tracking.contacts_contacted, 2);
  assert.equal(ov.tracking.contacts_by_outcome.rejected, 1);
  assert.equal(ov.tracking.contacts_by_outcome.neutral, 1);

  // Contacts sorted by distance (San Antonio ~74 mi < Fulshear ~117 mi < Houston ~136/146 mi)
  const list = await (
    await worker.fetch(
      req('/admin/crude-directory/api/contacts?sort=distance&dir=asc', { headers: adminHeaders }),
      env,
    )
  ).json();
  assert.equal(list.total, 3);
  assert.equal(list.items[0].contact_id, 101);
  assert.equal(list.items[0].distance.basis, 'city');
  assert.equal(list.items[1].contact_id, 102);

  // has_contacted=1 shows ONLY entries with a non-empty contacted_outcome value
  await worker.fetch(
    req('/admin/crude-directory/api/contacts/103/updates', {
      method: 'PUT',
      headers: { ...adminHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ info_status: 'unverified', contacted: true, contacted_outcome: '' }),
    }),
    env,
  );
  const onlyWithOutcome = await (
    await worker.fetch(
      req('/admin/crude-directory/api/contacts?has_contacted=1', { headers: adminHeaders }),
      env,
    )
  ).json();
  assert.deepEqual(
    onlyWithOutcome.items.map((r) => r.contact_id).sort((a, b) => a - b),
    [101, 102],
  );

  // Contact detail preserves full email draft and notes
  const detail = await (
    await worker.fetch(req('/admin/crude-directory/api/contacts/102', { headers: adminHeaders }), env)
  ).json();
  assert.equal(detail.user_update.email_draft, 'Howdy Hugo, tailored draft');
  assert.equal(detail.user_update.outreach_notes, 'Left VM');
  assert.equal(detail.colleagues.length, 1);

  // Cross-origin mutation rejected
  const csrfRes = await worker.fetch(
    req('/admin/crude-directory/api/contacts/103/updates', {
      method: 'PUT',
      headers: { Cookie: adminHeaders.Cookie, Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ info_status: 'up_to_date', contacted: true }),
    }),
    env,
  );
  assert.equal(csrfRes.status, 403);

  // Same-origin contact update persists & reflects in overview and CSV export
  const putRes = await worker.fetch(
    req('/admin/crude-directory/api/contacts/103/updates', {
      method: 'PUT',
      headers: { ...adminHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        info_status: 'up_to_date',
        contacted: true,
        contacted_at: '2026-12-17',
        contacted_outcome: 'positive',
        outreach_notes: 'Booked call for Friday',
        email_subject: 'Former Genesis Energy / AI workflows at Genesis',
        email_draft: 'Howdy Jane, great talking!',
        social_message: "Hey Jane, I'm reconnecting with folks from my Genesis Energy days. Would love to connect. - Sean",
        business_summary: 'Genesis Energy is a Houston-based midstream energy MLP. Jane leads Texas crude supply.',
        outdated_fields: ['phone'],
        priority: 1,
      }),
    }),
    env,
  );
  assert.equal(putRes.status, 200);
  const putData = await putRes.json();
  assert.equal(putData.user_update.contacted_outcome, 'positive');
  assert.equal(
    putData.user_update.email_subject,
    'Former Genesis Energy / AI workflows at Genesis',
  );
  assert.equal(
    putData.user_update.social_message,
    "Hey Jane, I'm reconnecting with folks from my Genesis Energy days. Would love to connect. - Sean",
  );
  assert.equal(
    putData.user_update.business_summary,
    'Genesis Energy is a Houston-based midstream energy MLP. Jane leads Texas crude supply.',
  );
  assert.deepEqual(putData.user_update.outdated_fields, ['phone']);

  // Company business_summary persists & returns in detail, list, and search
  const coPutRes = await worker.fetch(
    req('/admin/crude-directory/api/companies/1/updates', {
      method: 'PUT',
      headers: { ...adminHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        info_status: 'up_to_date',
        business_summary: 'Publicly traded downstream and midstream energy company operating refining and crude supply.',
      }),
    }),
    env,
  );
  assert.equal(coPutRes.status, 200);
  const coPutData = await coPutRes.json();
  assert.equal(
    coPutData.user_update.business_summary,
    'Publicly traded downstream and midstream energy company operating refining and crude supply.',
  );
  const coDetail = await (
    await worker.fetch(req('/admin/crude-directory/api/companies/1', { headers: adminHeaders }), env)
  ).json();
  assert.equal(
    coDetail.user_update.business_summary,
    'Publicly traded downstream and midstream energy company operating refining and crude supply.',
  );
  const coList = await (
    await worker.fetch(req('/admin/crude-directory/api/companies?q=downstream', { headers: adminHeaders }), env)
  ).json();
  assert.equal(coList.total, 1);
  assert.equal(coList.items[0].id, 1);
  assert.match(coList.items[0].user_update.business_summary, /downstream and midstream/);

  // CSV export contains full tailored subject, draft, social message, business_summary & outreach note
  const csvRes = await worker.fetch(
    req('/admin/crude-directory/api/export/contacts.csv?contacted=positive', { headers: adminHeaders }),
    env,
  );
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.match(csvText, /Booked call for Friday/);
  assert.match(csvText, /Former Genesis Energy \/ AI workflows at Genesis/);
  assert.match(csvText, /Howdy Jane, great talking!/);
  assert.match(csvText, /reconnecting with folks from my Genesis Energy days/);
  assert.match(csvText, /Genesis Energy is a Houston-based midstream energy MLP/);

  // Quick search, companies, offices, book page, TOC, index, map, trips
  const srch = await (
    await worker.fetch(req('/admin/crude-directory/api/search?q=Urbina', { headers: adminHeaders }), env)
  ).json();
  assert.ok(srch.contacts.some((c) => c.contact_id === 102));

  const mapData = await (
    await worker.fetch(req('/admin/crude-directory/api/map/offices', { headers: adminHeaders }), env)
  ).json();
  assert.equal(mapData.offices.length, 2);
  assert.equal(mapData.pending, 0);

  const createdTrip = await (
    await worker.fetch(
      req('/admin/crude-directory/api/trips', {
        method: 'POST',
        headers: { ...adminHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Houston Loop', data: { stops: [10, 20] } }),
      }),
      env,
    )
  ).json();
  assert.equal(createdTrip.name, 'Houston Loop');

  const delTrip = await worker.fetch(
    req(`/admin/crude-directory/api/trips/${createdTrip.id}`, {
      method: 'DELETE',
      headers: adminHeaders,
    }),
    env,
  );
  assert.equal(delTrip.status, 200);
});
