import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../src/worker.js';

const origin = 'https://emergentinstruments.com';
function environment(operator = true) {
  const db = {
    prepare() {
      return {
        bind() {
          return this;
        },
        async first() {
          return { found: 1 };
        },
      };
    },
    async batch() {
      return [
        { results: [{ n0: 12, n1: 6, n2: 4, n3: 1, n4: 0 }] },
        { results: [] },
      ];
    },
  };
  return {
    SITE_HOST: 'emergentinstruments.com',
    EI_OUTREACH:{prepare:()=>({bind:()=>({all:()=>({results:[]})})})},
    prospects: [],
    RR: db,
    BJ: db,
    CO: db,
    APP: {
      async fetch(req) {
        const path = new URL(req.url).pathname;
        if (path === '/auth/email/verify')
          return new Response('{}', {
            headers: { 'Set-Cookie': 'ei_session=sample; HttpOnly; Secure' },
          });
        if (
          path === '/api/session' &&
          req.headers.get('Cookie') === 'ei_session=sample'
        )
          return Response.json({ isOperator: operator });
        return new Response(null, { status: 401 });
      },
    },
  };
}
function visit(env, path = '/admin', options = {}) {
  return worker.fetch(new Request(origin + path, options), env);
}
test('requires the operator role before reading statistics', async () => {
  const env = environment(false);
  env.RR = {
    prepare() {
      assert.fail('Unexpected statistics query');
    },
  };
  for (const headers of [{}, { Cookie: '__Host-ei_operator=sample' }]) {
    const response = await visit(env, '/admin', { headers });
    assert.equal(response.status, 401);
    assert.match(response.headers.get('Cache-Control'), /no-store/);
    assert.doesNotMatch(await response.text(), /Client organizations/);
  }
});
test('verified code opens the dashboard and one unavailable database leaves the others visible', async () => {
  const env = environment();
  env.CO = {
    batch() {
      throw Error('source unavailable');
    },
    prepare() {
      return {
        bind() {
          return this;
        },
      };
    },
  };
  const verify = await visit(env, '/admin/verify', {
    method: 'POST',
    headers: { Origin: origin },
    body: new URLSearchParams({
      email: 'operator@example.test',
      code: '123456',
    }),
  });
  assert.equal(verify.status, 303);
  const cookie = verify.headers.get('Set-Cookie');
  assert.match(cookie, /HttpOnly; Secure/);
  const response = await visit(env, '/admin', {
    headers: { Cookie: cookie.split(';')[0] },
  });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Registered accounts/);
  assert.match(html, /Statistics unavailable/);
  const logout = await visit(env, '/admin/logout', {
    method: 'POST',
    headers: { Origin: origin },
  });
  assert.match(logout.headers.get('Set-Cookie'), /Max-Age=0/);
});
test('rejects cross-origin sign-in submissions', async () => {
  assert.equal(
    (
      await visit(environment(), '/admin/code', {
        method: 'POST',
        headers: { Origin: 'https://other.example' },
      })
    ).status,
    403,
  );
});

test('sign-in pages preserve the origin on same-site form posts', async () => {
  const response = await visit(environment());
  assert.equal(response.headers.get('Referrer-Policy'), 'same-origin');
  const reopened = await visit(environment(), '/admin/code');
  assert.equal(reopened.status, 303);
  assert.equal(reopened.headers.get('Location'), '/admin');
});

const operatorHeaders = { Cookie: '__Host-ei_operator=sample' };
test('research material is operator-only, including image URLs', async () => {
  const path =
    '/admin/research/outreach/preview-images/ATX-01-de0b925fe9a4.png';
  const env = environment();
  env.research = new Map([
    [path.slice('/admin/research/'.length), new Uint8Array([137, 80, 78, 71])],
  ]);
  assert.equal((await visit(env, path)).status, 401);
  const image = await visit(env, path, { headers: operatorHeaders });
  assert.equal(image.headers.get('Content-Type'), 'image/png');
  assert.match(image.headers.get('Cache-Control'), /private/);
  assert.equal(
    (await visit(env, '/admin/research/view.txt', { headers: operatorHeaders }))
      .status,
    404,
  );
});
test('product navigation and outreach are isolated', async () => {
  const env = environment();
  const html = await (
    await visit(env, '/admin?product=blobjot&tab=outreach', {
      headers: operatorHeaders,
    })
  ).text();
  assert.match(html, /Blobjot prospects/);
  assert.doesNotMatch(html, /Austin top 100/);
  const overview = await (
    await visit(env, '/admin?product=ready-room&tab=overview', {
      headers: operatorHeaders,
    })
  ).text();
  assert.match(overview, /Onboarding tests/);
  assert.doesNotMatch(overview, /Products created/);
});
test('Ei sessions open Ready Room data and authorize native actions', async () => {
  const env = environment();
  env.APP.fetch = async () =>
    Response.json({
      isOperator: true,
      accountId: 'ei-test',
      email: 'operator@example.test',
    });
  env.RR.prepare = () => ({
    bind() {
      return this;
    },
    async all() {
      return { results: [] };
    },
  });
  const calls = [];
  env.readyRoomOperator = {
    fetch: async (req, bindings) => {
      const path = new URL(req.url).pathname;
      assert.equal(req.headers.has('Cookie'), false);
      assert.equal(bindings.DB, env.RR);
      assert.equal(bindings.operator.accountId, 'ei:ei-test');
      calls.push([req.method, path]);
      if (path.endsWith('/releases'))
        return Response.json({ versions: ['v00.27.00'] });
      if (req.method === 'PUT') {
        assert.deepEqual(await req.json(), { tested: true });
        return Response.json({});
      }
      return Response.json({
        checks: [
          {
            id: 'free-chat',
            label: 'Free chat',
            scenario: 'Connect an assistant',
          },
        ],
      });
    },
  };
  const headers = { ...operatorHeaders, Origin: origin };
  const html = await (
    await visit(env, '/admin?product=ready-room&tab=onboarding', { headers })
  ).text();
  assert.match(html, /Free chat/);
  assert.doesNotMatch(html, /sign-in code/i);
  const submit = () =>
    visit(env, '/admin/ready-room-action', {
      method: 'POST',
      headers,
      body: new URLSearchParams({
        tab: 'onboarding',
        action: 'check',
        version: 'v00.27.00',
        setup: 'free-chat',
        tested: 'yes',
      }),
    });
  assert.equal((await submit()).status, 303);
  assert.deepEqual(calls.at(-1), [
    'PUT',
    '/api/operator/dashboard/releases/v00.27.00/free-chat',
  ]);
  const before = calls.length;
  env.APP.fetch = async () => Response.json({ isOperator: false });
  assert.equal((await submit()).status, 401);
  assert.equal(calls.length, before);
});

test('sign-in returns to the selected dashboard tab and rejects external destinations', async () => {
  const env = environment(),
    path = '/admin?product=ready-room&tab=onboarding';
  assert.match(
    await (await visit(env, path)).text(),
    /name="next" value="\/admin\?product=ready-room&amp;tab=onboarding"/,
  );
  for (const [next, expected] of [
    [path, path],
    ['https://elsewhere.example', '/admin'],
  ]) {
    const result = await visit(env, '/admin/verify', {
      method: 'POST',
      headers: { Origin: origin },
      body: new URLSearchParams({
        email: 'user@example.test',
        code: '123456',
        next,
      }),
    });
    assert.equal(result.headers.get('Location'), expected);
  }
});

test('legacy dashboard addresses preserve product, view and selected records', async () => {
  for (const [source, dest] of [
    [
      'https://coevolent.com/admin/runs?id=sample',
      'coevolent&tab=runs&id=sample',
    ],
    ['https://coevolent.com/admin/panels', 'coevolent&tab=personas'],
    ['https://blobjot.com/operator', 'blobjot&tab=activation'],
    ['https://blobjot.com/operator/users', 'blobjot&tab=waitlist'],
    ['https://blobjot.com/operator/waitlist', 'blobjot&tab=waitlist'],
    [
      'https://runreadyroom.com/admin?tab=onboarding&version=v00.01.00',
      'ready-room&tab=onboarding&version=v00.01.00',
    ],
    [
      'https://readyroom.dev/admin?tab=posts&id=sample-post',
      'ready-room&tab=posts&id=sample-post',
    ],
  ]) {
    const r = await worker.fetch(new Request(source), environment());
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('Location'), origin + '/admin?product=' + dest);
  }
});

test('Ready Room Social posts tab appears in sidebar, renders grid and copy panel, and protects R2 media', async () => {
  const env = environment();
  const samplePost = {
    postId: 'sample-post',
    skillName: 'sample-skill',
    skillRepo: 'example/sample-skill',
    findingKind: 'discrepancy',
    verdict: 'sample-skill declares a dry run that still writes local state.',
    body: 'sample-skill declares a dry run that still writes local state.\n\nMapping the workflow exposes the write step.',
    playbookRoomId: 'room-123',
    sourceUrl: 'https://example.test/SKILL.md',
    status: 'ready',
    position: 0,
  };
  const sampleMedia = [
    {
      mediaId: 'sample-skill-mobile',
      postId: 'sample-post',
      kind: 'skill_mobile',
      label: 'Rendered SKILL.md (mobile)',
      altText: 'Mobile view of SKILL.md',
      contentType: 'image/png',
      r2Key: 'operator/social-posts/sample-post/sample-skill-mobile.png',
      width: 780,
      height: 1360,
      position: 0,
    },
    {
      mediaId: 'sample-diagram-gif',
      postId: 'sample-post',
      kind: 'diagram_gif',
      label: 'Ready Room workflow generation (GIF)',
      altText: 'Animated workflow diagram',
      contentType: 'image/gif',
      r2Key: 'operator/social-posts/sample-post/sample-diagram-gif.gif',
      width: 880,
      height: 1100,
      position: 1,
    },
    {
      mediaId: 'sample-diagram-still',
      postId: 'sample-post',
      kind: 'diagram_still',
      label: 'Ready Room workflow diagram (PNG)',
      altText: 'Workflow diagram still',
      contentType: 'image/png',
      r2Key: 'operator/social-posts/sample-post/sample-diagram-still.png',
      width: 1200,
      height: 1500,
      position: 2,
    },
  ];
  env.RR = {
    prepare(sql) {
      return {
        args: [],
        bind(...args) {
          this.args = args;
          return this;
        },
        async first() {
          if (sql.includes('FROM operator_social_post_media')) {
            const hit = sampleMedia.find(
              (m) => m.postId === this.args[0] && m.mediaId === this.args[1],
            );
            return hit
              ? { contentType: hit.contentType, r2Key: hit.r2Key }
              : null;
          }
          return { found: 1 };
        },
        async run() {
          if (sql.includes('SET status')) samplePost.status = this.args[0];
          if (sql.includes('SET verdict')) {
            samplePost.verdict = this.args[0];
            samplePost.body = this.args[1];
          }
          return { meta: { changes: 1 } };
        },
      };
    },
    async batch(queries) {
      if (queries.length === 2) {
        return [{ results: [samplePost] }, { results: sampleMedia }];
      }
      return [
        { results: [{ n0: 12, n1: 6, n2: 4, n3: 1, n4: 0 }] },
        { results: [] },
      ];
    },
  };
  env.RR_FILES = {
    async get(key) {
      if (key.endsWith('.gif'))
        return { body: new Uint8Array([71, 73, 70, 56, 57, 97]) };
      if (key.endsWith('.png'))
        return { body: new Uint8Array([137, 80, 78, 71]) };
      return null;
    },
  };

  const overview = await (
    await visit(env, '/admin?product=ready-room&tab=overview', {
      headers: operatorHeaders,
    })
  ).text();
  assert.match(overview, /Social posts<\/a>/);

  const pageHtml = await (
    await visit(env, '/admin?product=ready-room&tab=posts&id=sample-post', {
      headers: operatorHeaders,
    })
  ).text();
  assert.match(pageHtml, /Prepped social posts/);
  assert.match(pageHtml, /2 images, 1 GIF/);
  assert.match(pageHtml, /Copy post text/);
  assert.match(pageHtml, /Copy still frame/);
  assert.match(pageHtml, /Download GIF/);

  const mediaPath = '/admin/ready-room-media/sample-post/sample-diagram-gif';
  assert.equal((await visit(env, mediaPath)).status, 401);
  const mediaRes = await visit(env, mediaPath + '?download=1', {
    headers: operatorHeaders,
  });
  assert.equal(mediaRes.status, 200);
  assert.equal(mediaRes.headers.get('Content-Type'), 'image/gif');
  assert.equal(
    mediaRes.headers.get('Content-Disposition'),
    'attachment; filename="sample-diagram-gif.gif"',
  );

  const statusUpdate = await visit(env, '/admin/ready-room-action', {
    method: 'POST',
    headers: { ...operatorHeaders, Origin: origin },
    body: new URLSearchParams({
      tab: 'posts',
      action: 'status',
      id: 'sample-post',
      nextStatus: 'posted',
    }),
  });
  assert.equal(statusUpdate.status, 303);
  assert.equal(samplePost.status, 'posted');
});
test('migrated API mutations require an Ei operator and a same-origin request', async () => {
  for (const product of ['blobjot', 'coevolent']) {
    const route =
      '/admin/tools/' +
      product +
      '/api/' +
      (product === 'blobjot' ? 'operator/waitlist/test/activate' : 'runs');
    const opts = { method: 'POST', headers: { Origin: origin }, body: '{}' };
    assert.equal((await visit(environment(false), route, opts)).status, 401);
    assert.equal(
      (
        await visit(environment(), route, {
          ...opts,
          headers: { ...operatorHeaders, Origin: 'https://other.example' },
        })
      ).status,
      403,
    );
  }
});

for (const scriptName of ['theme', 'admin-width', 'admin-scroll', 'admin-rows'])
  test(
    scriptName + ' matches the integrity attribute and content policy',
    async () => {
      const { readFile } = await import('node:fs/promises');
      const { createHash } = await import('node:crypto');
      const script = await readFile(
        new URL('../public/_site/' + scriptName + '.js', import.meta.url),
      );
      const integrity =
        'sha256-' + createHash('sha256').update(script).digest('base64');
      const result = await visit(environment(), '/admin', {
        headers: operatorHeaders,
      });
      const html = await result.text();
      assert.ok(html.includes('integrity="' + integrity + '"'));
      assert.ok(
        result.headers
          .get('Content-Security-Policy')
          .includes("'" + integrity + "'"),
      );
      assert.match(html, /rel="icon" href="\/favicon.svg/);
      assert.match(html, /id="workspace-width"/);
    },
  );
