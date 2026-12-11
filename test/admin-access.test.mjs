import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';

test('Ei admins manage access through the workbench', async () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(
    "CREATE TABLE ei_account(account_id TEXT PRIMARY KEY,email TEXT UNIQUE,ei_admin INTEGER); INSERT INTO ei_account VALUES ('a','first@example.test',1),('b','second@example.test',0)",
  );
  const origin = 'https://emergentinstruments.com';
  const env = {
    SITE_HOST: 'emergentinstruments.com',
    BJ: {
      prepare(query) {
        return {
          bind(...args) {
            const stmt = sql.prepare(query);
            return {
              all: () => ({ results: stmt.all(...args) }),
              first: () => stmt.get(...args),
              run: () => ({ meta: stmt.run(...args) }),
            };
          },
        };
      },
    },
    APP: {
      fetch(request) {
        const id = request.headers.get('Cookie').split('=')[1];
        return Response.json({
          accountId: id,
          isOperator:
            sql
              .prepare('SELECT ei_admin FROM ei_account WHERE account_id=?')
              .get(id)?.ei_admin === 1,
        });
      },
    },
  };
  const visit = (id, form, source = origin) =>
    worker.fetch(
      new Request(
        origin + (form ? '/admin/access' : '/admin?product=ei&tab=admins'),
        {
          method: form ? 'POST' : 'GET',
          headers: { Cookie: '__Host-ei_operator=' + id, Origin: source },
          body: form ? new URLSearchParams(form) : undefined,
        },
      ),
      env,
    );
  const grant = { action: 'grant', email: ' SECOND@example.test ' };
  assert.equal((await visit('b', grant)).status, 401);
  assert.equal((await visit('a', grant, 'https://elsewhere.test')).status, 403);
  assert.match(await (await visit('a')).text(), /Your account/);
  assert.match(
    (await visit('a', grant)).headers.get('Location'),
    /result=granted$/,
  );
  assert.match(
    (await visit('a', grant)).headers.get('Location'),
    /result=already$/,
  );
  assert.match(await (await visit('b')).text(), /second@example.test/);
  assert.equal(
    (await visit('b', { action: 'revoke', accountId: 'b' })).status,
    400,
  );
  assert.match(
    (await visit('a', { action: 'revoke', accountId: 'b' })).headers.get(
      'Location',
    ),
    /result=revoked$/,
  );
  assert.equal((await visit('b')).status, 401);
  assert.match(
    (
      await visit('a', { action: 'grant', email: 'new@example.test' })
    ).headers.get('Location'),
    /result=missing$/,
  );
});
