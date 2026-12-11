import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';

test('workbench registration displays a secret once and revocation is owner-scoped', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(
    'CREATE TABLE customer_simulation_keys(key_digest TEXT PRIMARY KEY,customer_id TEXT,revoked_at TEXT);CREATE TABLE ei_agent_keys(id TEXT,key_digest TEXT,owner_id TEXT,label TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);CREATE TABLE ei_pools(id TEXT,name TEXT,target INTEGER,qualified INTEGER);CREATE TABLE ei_pool_versions(pool_id TEXT,version TEXT,member_count INTEGER,purpose TEXT)',
  );
  function statement(sql, args = []) {
    const stmt = db.prepare(sql);
    return {
      bind: (...values) => statement(sql, values),
      all: () => ({ results: stmt.all(...args) }),
      run: () => stmt.run(...args),
    };
  }
  const host = 'emergentinstruments.com',
    origin = 'https://' + host;
  const env = {
    SITE_HOST: host,
    CO: { prepare: statement, batch: (qs) => qs.map((q) => q.run()) },
    APP: {
      fetch: (r) => {
        const id = r.headers.get('Cookie').split('=')[1];
        return Response.json({
          accountId: id,
          isOperator: ['alice', 'ben'].includes(id),
        });
      },
    },
  };
  const call = (owner, form, source = origin) =>
    worker.fetch(
      new Request(
        origin +
          (form
            ? '/admin/simulation-key'
            : '/admin?product=ei&tab=simulation-keys'),
        {
          method: form ? 'POST' : 'GET',
          headers: { Cookie: '__Host-ei_operator=' + owner, Origin: source },
          body: form ? new URLSearchParams(form) : undefined,
        },
      ),
      env,
    );
  const form = { action: 'register', label: 'Test agent' };
  assert.equal((await call('guest', form)).status, 401);
  assert.equal(
    (await call('alice', form, 'https://elsewhere.test')).status,
    403,
  );
  const issued = await call('alice', form);
  assert.equal(issued.status, 201);
  assert.match(issued.headers.get('Cache-Control'), /no-store/);
  const key = (await issued.text()).match(/cvk_[A-Za-z0-9_-]{43}/)[0];
  const row = db.prepare('SELECT * FROM ei_agent_keys').get();
  assert.notEqual(row.key_digest, key);
  assert.equal(row.owner_id, 'alice');
  const view = await (await call('alice')).text();
  assert.match(view, /COEVOLENT_API_KEY/);
  assert.ok(!view.includes(key));
  for (const who of ['ben', 'alice']) {
    await call(who, { action: 'revoke', id: row.id });
    assert.equal(
      Boolean(
        db.prepare('SELECT revoked_at FROM customer_simulation_keys').get()
          .revoked_at,
      ),
      who === 'alice',
    );
  }
});
