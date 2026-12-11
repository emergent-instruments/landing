import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import worker from '../src/worker.js';

const origin = 'https://emergentinstruments.com';
const route = '/admin?product=ei&tab=outreach';
const migration = await readFile(new URL('../migrations/ei-outreach/0001_contacts.sql', import.meta.url), 'utf8');

const sentMigration = await readFile(new URL('../migrations/ei-outreach/0002_sent.sql', import.meta.url), 'utf8');

const investorMigration = await readFile(new URL('../migrations/ei-outreach/0003_investors.sql', import.meta.url), 'utf8');
const channelsMigration = await readFile(new URL('../migrations/ei-outreach/0004_channels.sql', import.meta.url), 'utf8');
const guidanceMigration = await readFile(new URL('../migrations/ei-outreach/0005_guidance.sql', import.meta.url), 'utf8');

function fixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migration);
  sqlite.exec(sentMigration);
  sqlite.exec(investorMigration);
  sqlite.exec(channelsMigration);
  sqlite.exec(guidanceMigration);
  const insert = sqlite.prepare('INSERT INTO ei_outreach_contact VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (let rank = 1; rank <= 21; rank++) {
    const name = 'Contact ' + String(rank).padStart(2, '0');
    insert.run('owner', String(rank), rank, name, rank === 2 ? 'Cedar Park' : 'Austin',
      'Area evidence', 'Reconnect', 'Email', 'Prior coffee', 'Product workflows', 'Hi <friend>!', 'Draft', 'javascript:alert(1)');
  }
  insert.run('another', 'private', 1, 'Private contact', 'Lakeway',
    'Another area', 'Direct', 'Email', 'Context', 'Topic', 'Private draft', 'Draft', null);
  const addInvestor = sqlite.prepare('INSERT INTO ei_outreach_investor VALUES (' + Array(20).fill('?').join(',') + ')');
  for (let rank = 1; rank <= 21; rank++) {
    addInvestor.run('owner', String(rank), rank, 'Investor ' + String(rank).padStart(2, '0'), 'Austin Capital',
      'VC firm', 'Downtown Austin', 'Public office', 2, '2nd-degree', 'Possible intro via Example Person',
      'Apple Contacts checked', rank === 1 ? null : rank * 10000,
      rank === 1 ? 'Undisclosed' : '$' + rank * 10000, 'Published firm range',
      rank === 2 ? 'Pre-seed' : 'Seed|Series A', 'AI workflows', 'Investor draft for ' + rank,
      'https://example.com/investor', '[{"url":"https://example.com/firm","label":"Firm thesis"}]');
  }
  addInvestor.run('another', 'private', 1, 'Private investor', 'Private fund', 'VC firm', 'Lakeway',
    'Private area', 1, '1st-degree', 'Private path', 'Private note', 10000, '$10000', 'Firm range',
    'Seed', 'Private focus', 'Private investor draft', null, '[]');
  const saveChannels = sqlite.prepare('INSERT INTO ei_outreach_channels VALUES (?, ?, ?, ?)');
  saveChannels.run('owner', 'outreach', '1', JSON.stringify([
    { label: 'Text', kind: 'text', target: '+1 (512) 555-0101' },
    { label: 'Email', kind: 'email', target: 'contact@example.com' },
    { label: 'Telegram', kind: 'web', target: 'javascript:alert(1)', note: '<private note>' },
  ]));
  saveChannels.run('owner', 'investors', '1', JSON.stringify([
    { label: 'LinkedIn message', kind: 'web', target: 'https://example.com/mutual', via: 'Example Person' },
  ]));
  saveChannels.run('another', 'outreach', '1', JSON.stringify([
    { label: 'Email', kind: 'email', target: 'another@example.com' },
  ]));
  sqlite.prepare('INSERT INTO ei_outreach_guidance VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    'owner', 'outreach', '1', 'After they reply', 'Example playbook',
    'https://runreadyroom.com/room/example', 'Share as follow-up', 'Use the same thread',
  );
  sqlite.exec("INSERT INTO workbench_outreach_sent(product,owner,prospect) VALUES ('ready-room','','Contact 01')");
  let dbReads = 0;
  const env = {
    SITE_HOST: new URL(origin).hostname,
    rrProspects: [
      { key: 'Contact 01', list: 'austin-top-100.csv' },
      { key: 'Contact 02', list: 'austin-ruled-out.csv' },
    ],
    APP: { fetch: async (request) => {
      const cookie = request.headers.get('Cookie');
      if (cookie === 'ei_session=owner') return Response.json({ isOperator: true, accountId: 'owner' });
      if (cookie === 'ei_session=another') return Response.json({ isOperator: true, accountId: 'another' });
      return Response.json({ isOperator: false, accountId: 'owner' });
    } },
    EI_OUTREACH: {
      prepare(sql) {
        return { bind: (...params) => ({ sql, params, first:()=>sqlite.prepare(sql).get(...params),run:()=>sqlite.prepare(sql).run(...params),all:()=>({results:sqlite.prepare(sql).all(...params)}) }) };
      },
      async batch(queries) {
        dbReads++;
        return queries.map(({ sql, params }) => ({ results: sqlite.prepare(sql).all(...params) }));
      },
    },
  };
  return {
    readCount: () => dbReads,
    mark:(id,sent,session='owner',product='ei')=>worker.fetch(new Request(origin+'/admin/outreach-sent',{method:'POST',
      headers:{Cookie:'__Host-ei_operator='+session,Origin:origin},body:new URLSearchParams({product,key:id,sent})}),env),
    visit: (params = '', session = 'owner', method = 'GET', tab = 'outreach') => worker.fetch(
      new Request(origin + route.replace('tab=outreach', 'tab=' + tab) + params, {
        headers: session ? { Cookie: '__Host-ei_operator=' + session } : {}, method,
      }), env,
    ),
  };
}

test('Ei outreach keeps listings and selected drafts scoped to the operator', async () => {
  const { visit, readCount } = fixture();
  for (const session of ['', 'non-operator']) {
    const response = await visit('&id=1', session);
    assert.equal(response.status, 401);
    assert.match(response.headers.get('Cache-Control'), /private, no-store/);
    assert.doesNotMatch(await response.text(), /Contact 01/);
  }
  assert.equal(readCount(), 0);
  const own = await visit('&id=1');
  const html = await own.text();
  assert.match(html, /Ei<\/a>/);
  assert.match(html, /21 contacts/);
  assert.match(html, /Likely area/);
  assert.match(html, /Proposed message/);
  assert.match(html, /Hi &lt;friend&gt;!/);
  assert.match(html, /Recommended channel<\/dt><dd><strong>Text<\/strong>/);
  assert.match(html, /href="sms:\+15125550101"/);
  assert.match(html, /href="mailto:contact@example.com"/);
  assert.match(html, /&lt;private note&gt;/);
  assert.doesNotMatch(html, /Private contact|javascript:alert|another@example.com|example.com\/mutual/);
  assert.match(await (await visit('&id=2')).text(), /No verified route yet/);
  assert.doesNotMatch(await (await visit('&id=private')).text(), /Private draft|Lakeway/);
  assert.doesNotMatch(await (await visit('&id=1', 'another')).text(), /Contact 01|Proposed message/);
  assert.match(await (await visit('&id=private', 'another')).text(), /Private draft/);
});

test('Ei outreach searches, filters, sorts and generates the next page with the same state', async () => {
  const { visit } = fixture();
  const first = await (await visit('&q=prior+coffee&area=Austin&relationship=Reconnect&status=Draft&sort=name&dir=desc')).text();
  assert.match(first, /20 contacts/);
  assert.ok(first.indexOf('Contact 21') < first.indexOf('Contact 20'));
  assert.doesNotMatch(first, /Contact 02/);
  assert.match(first, /aria-sort="descending"/);
  assert.match(first, /data-next-page href="[^"]*q=prior\+coffee[^"]*area=Austin[^"]*dir=desc[^"]*page=1/);
  const second = await (await visit('&q=prior+coffee&area=Austin&sort=name&dir=desc&page=1')).text();
  assert.match(second, /Contact 03/);
  assert.match(second, /Contact 01/);
  assert.doesNotMatch(second, /Contact 04|data-next-page/);
  assert.match(await (await visit('&area=missing')).text(), /No contacts match these filters/);
  assert.equal((await visit('&sort=rank%3Bdrop%20table')).status, 200);
});

test('Ready Room playbook guidance filters both tabs and overlap holds the separate draft', async () => {
  const { visit } = fixture();
  const detail = await (await visit('&id=1&playbook=After+they+reply&q=Example+playbook&sort=playbook')).text();
  assert.match(detail, /1 contact</);
  assert.match(detail, /Ready Room first/);
  assert.match(detail, /Ready Room outreach is marked sent/);
  assert.match(detail, /https:\/\/runreadyroom.com\/room\/example/);
  assert.doesNotMatch(detail, /data-copy-draft/);
  const ruledOut = await (await visit('&id=2&playbook=Unreviewed&q=Contact+02')).text();
  assert.doesNotMatch(ruledOut, /Ready Room first/);
  assert.match(ruledOut, /data-copy-draft/);
  const investor = await (await visit('&playbook=After+they+reply', 'owner', 'GET', 'investors')).text();
  assert.match(investor, /No investors match these filters/);
});

test('Ei outreach detail script matches its content policy and integrity attribute', async () => {
  const { visit } = fixture();
  const asset = await readFile(new URL('../public/_site/ei-outreach.js', import.meta.url));
  const integrity = 'sha256-' + createHash('sha256').update(asset).digest('base64');
  const response = await visit();
  assert.ok(response.headers.get('Content-Security-Policy').includes("'" + integrity + "'"));
  assert.ok((await response.text()).includes('integrity="' + integrity + '"'));
});

test('sent flags persist, filter before paging, and stay within the contact owner',async()=>{
 const {visit,mark}=fixture();
 assert.equal((await mark('1','1')).status,204);
 assert.match(await (await visit()).text(),/data-sent-key="1"[^>]+checked/);
 const hidden=await (await visit('&hideSent=1')).text();
 assert.doesNotMatch(hidden,/data-sent-key="1"/);
 assert.match(hidden,/20 contacts/);
 assert.match(hidden,/data-next-page href="[^"]*hideSent=1/);
 assert.equal((await mark('private','1')).status,404);
 assert.equal((await mark('1','0')).status,204);
 assert.match(await (await visit('&hideSent=1')).text(),/21 contacts/);
});

test('Ei investors filters full round tags, searches introducers and sorts numeric checks', async () => {
  const { visit } = fixture();
  const html = async (params, owner = 'owner') => (await visit(params, owner, 'GET', 'investors')).text();
  const first = await html('&rounds=Seed&q=Example+Person&sort=check_min&dir=desc');
  assert.match(first, /20 investors/);
  assert.ok(first.indexOf('Investor 21') < first.indexOf('Investor 20'));
  assert.doesNotMatch(first, /Investor 02|Investor 01|Private investor/);
  assert.match(first, /data-next-page href="[^"]*rounds=Seed[^"]*page=1/);
  const next = await html('&rounds=Seed&sort=check_min&dir=desc&page=1');
  assert.match(next, /2nd-degree/);
  assert.ok(next.indexOf('Investor 03') < next.indexOf('Investor 01'));
  const detail = await html('&id=1');
  assert.match(detail, /Investor draft for 1/);
  assert.match(detail, /Apple Contacts checked/);
  assert.match(detail, /Firm thesis/);
  assert.match(detail, /LinkedIn message via Example Person/);
  assert.match(detail, /href="https:\/\/example.com\/mutual"/);
  assert.doesNotMatch(detail, /contact@example.com/);
  assert.doesNotMatch(await html('&id=private'), /Private investor draft/);
  assert.doesNotMatch(await html('&id=1', 'another'), /Investor draft for 1/);
  assert.equal((await visit('&id=1', 'non-operator', 'GET', 'investors')).status, 401);
});

test('Ei investor sent flags remain scoped and independent of general outreach', async () => {
  const { mark, visit } = fixture();
  assert.equal((await mark('1', '1', 'owner', 'ei-investors')).status, 204);
  assert.equal((await mark('private', '1', 'owner', 'ei-investors')).status, 404);
  const investors = await (await visit('&hideSent=1', 'owner', 'GET', 'investors')).text();
  assert.match(investors, /20 investors/);
  assert.doesNotMatch(investors, /data-sent-key="1"/);
  assert.match(await (await visit('&hideSent=1')).text(), /21 contacts/);
});
