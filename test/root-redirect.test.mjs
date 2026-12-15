import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../src/worker.js';

const baseEnv = {
  SITE_HOST: 'emergentinstruments.com',
  ASSETS: {
    async fetch() {
      return new Response('asset-body', { status: 200 });
    },
  },
  APP: {
    async fetch(req) {
      return new Response(`app:${new URL(req.url).pathname}`, { status: 200 });
    },
  },
};

test('root homepage redirects directly to runreadyroom.com in one hop across apex, www, and .org', async () => {
  for (const input of [
    'https://emergentinstruments.com/',
    'https://www.emergentinstruments.com/',
    'https://emergentinstruments.org/',
    'https://www.emergentinstruments.org/?utm_source=linkedin',
  ]) {
    const res = await worker.fetch(new Request(input, { method: 'GET' }), baseEnv);
    assert.equal(res.status, 302);
    const expected = input.includes('utm_source=linkedin')
      ? 'https://runreadyroom.com/?utm_source=linkedin'
      : 'https://runreadyroom.com/';
    assert.equal(res.headers.get('location'), expected);
    assert.equal(res.headers.get('cache-control'), 'no-cache');
  }

  const headRes = await worker.fetch(
    new Request('https://emergentinstruments.com/', { method: 'HEAD' }),
    baseEnv,
  );
  assert.equal(headRes.status, 302);
  assert.equal(headRes.headers.get('location'), 'https://runreadyroom.com/');

  const postRes = await worker.fetch(
    new Request('https://emergentinstruments.com/', { method: 'POST' }),
    baseEnv,
  );
  assert.equal(postRes.status, 405);
});

test('staging root redirect sets X-Robots-Tag noindex', async () => {
  const res = await worker.fetch(
    new Request('https://site-staging.emergentinstruments.com/', { method: 'GET' }),
    { ...baseEnv, SITE_HOST: 'site-staging.emergentinstruments.com' },
  );
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://runreadyroom.com/');
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
});

test('unlisted Mueller routes and APP fallback remain intact', async () => {
  const mueller = await worker.fetch(
    new Request('https://emergentinstruments.com/mueller/brief-87d53b69a3'),
    baseEnv,
  );
  assert.equal(mueller.status, 200);
  assert.match(await mueller.text(), /Ready Room/);

  const appFallback = await worker.fetch(
    new Request('https://emergentinstruments.com/api/health'),
    baseEnv,
  );
  assert.equal(appFallback.status, 200);
  assert.equal(await appFallback.text(), 'app:/api/health');
});
