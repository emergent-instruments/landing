import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

// Exercise the OAuth library, KV and D1 in workerd, with a fixture sign-in service.
for (const selection of ['single', 'several', 'all']) test('operator authorizes ' + selection + ' product access, edits and revokes', async () => {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
 import {workbenchOAuth} from './src/agent/oauth.js'; import worker from './src/worker.js';
 export default {async fetch(request,env,ctx){
 env={...env,prospects:[{channel:"email",name:"Demo"}],rrProspects:[{key:"rr-example",name:"Demo"}]}; const oauth=workbenchOAuth(env);return await oauth.route(request,ctx)||worker.fetch(request,{...env,oauth});
 }}`,
    },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    external: ['cloudflare:workers', 'node:*'],
  });
  const host = 'ei.example.test',
    origin = 'https://' + host,
    resource = origin + '/mcp/workbench';
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: 'ei',
          modules: true,
          script: outputFiles[0].text,
          compatibilityDate: '2026-10-05',
          compatibilityFlags: ['nodejs_compat', 'global_fetch_strictly_public'],
          bindings: { SITE_HOST: host },
          kvNamespaces: ['OAUTH_KV'],
          d1Databases: ['BJ', 'EI_OUTREACH'],
          serviceBindings: {
            APP: async (req) =>
              Response.json({
                isOperator: req.headers.get('cookie') === 'ei_session=fixture',
                accountId: 'owner',
                email: 'owner@example.test',
              }),
          },
        },
      ],
    }),
  );
  try {
    const bj = await mf.getD1Database('BJ'),
      data = await mf.getD1Database('EI_OUTREACH');
    await bj.exec(
      "CREATE TABLE ei_account(account_id TEXT PRIMARY KEY,email TEXT,ei_admin INTEGER); INSERT INTO ei_account VALUES ('owner','owner@example.test',1)",
    );
    for (const f of ['0001_contacts', '0002_sent'])
      await data.exec(
        (
          await readFile(
            new URL('../migrations/ei-outreach/' + f + '.sql', import.meta.url),
            'utf8',
          )
        ).replaceAll('\n', ' '),
      );
    const send = (path, opts = {}) =>
      mf.dispatchFetch(new URL(path, origin).href, {
        redirect: 'manual',
        ...opts,
      });
    const discover = await send(resource);
    assert.equal(discover.status, 401);
    const meta = await (
      await send(
        discover.headers
          .get('WWW-Authenticate')
          .match(/resource_metadata="([^"]+)"/)[1],
      )
    ).json();
    assert.equal(meta.resource, resource);
    const server = await (
      await send('/.well-known/oauth-authorization-server/oauth/workbench')
    ).json();
    const callback = 'http://127.0.0.1:9867/callback';
    const client = await (
      await send(server.registration_endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Fixture agent',
          redirect_uris: [callback],
          token_endpoint_auth_method: 'none',
          grant_types: ['authorization_code', 'refresh_token'],
        }),
      })
    ).json();
    assert.ok(client.client_id);
    const verifier = 'abcXYZ987'.repeat(7),
      params = new URLSearchParams({
        response_type: 'code',
        client_id: client.client_id,
        redirect_uri: callback,
        state: 'opaque',
        scope: 'workbench.edit offline_access',
        resource,
        code_challenge_method: 'S256',
        code_challenge: createHash('sha256')
          .update(verifier)
          .digest('base64url'),
      });
    const start = await send(server.authorization_endpoint + '?' + params);
    const landing = start.headers.get('Location');
    assert.equal((await send(landing)).status, 401);
    const session = '__Host-ei_operator=fixture';
    const consent = await send(landing, { headers: { Cookie: session } });
    const html = await consent.text();
    assert.match(html, /Fixture agent/);
    assert.match(html, /127.0.0.1/);
    const handle = html.match(/name="handle" value="([^"]+)"/)[1];
    const cookies = [
      session,
      ...consent.headers.getSetCookie().map((c) => c.split(';')[0]),
    ].join('; ');
    assert.equal((html.match(/type="checkbox" name="product"/g) || []).length, 4);
    const paramsForConsent = new URLSearchParams({ handle, decision: selection === 'all' ? 'allow-all' : 'allow' });
    if (selection !== 'all') paramsForConsent.append('product', 'ei');
    if (selection === 'several') paramsForConsent.append('product', 'ready-room');
    const allowed = await send('/admin/agent-consent', {
      method: 'POST',
      headers: { Cookie: cookies, Origin: origin },
      body: paramsForConsent,
    });
    assert.equal(allowed.status, 303);
    const code = new URL(allowed.headers.get('Location')).searchParams.get(
      'code',
    );
    assert.ok(code);
    const token = async (fields) =>
      (
        await send(server.token_endpoint, {
          method: 'POST',
          body: new URLSearchParams({
            client_id: client.client_id,
            resource,
            ...fields,
          }),
        })
      ).json();
    const credentials = await token({
      grant_type: 'authorization_code',
      code,
      redirect_uri: callback,
      code_verifier: verifier,
    });
    assert.ok(credentials.access_token);
    assert.ok(credentials.refresh_token);
    const refreshed = await token({
      grant_type: 'refresh_token',
      refresh_token: credentials.refresh_token,
    });
    assert.ok(refreshed.access_token);
    const rpc = (method, params) =>
      send(resource, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + refreshed.access_token,
          Accept: 'application/json, text/event-stream',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
    assert.ok(
      (
        await (
          await rpc('initialize', {
            protocolVersion: '2025-11-25',
            capabilities: {},
            clientInfo: { name: 'fixture', version: '1' },
          })
        ).json()
      ).result.capabilities.tools,
    );
    const names = (await (await rpc('tools/list', {})).json()).result.tools.map(
      (t) => t.name,
    );
    const prefix = selection === 'single' ? '' : 'ei_';
    assert.ok(names.includes(prefix + 'edit_contact'));
    assert.equal(names.includes('ready_room_list_prospects'), selection !== 'single');
    assert.equal(names.includes('blobjot_list_prospects'), selection === 'all');
    assert.equal(names.includes('coevolent_edit_inquiry'), selection === 'all');
    assert.ok(!names.includes('edit_inquiry'));
    const call = async (name, args) =>
      (await (await rpc('tools/call', { name, arguments: args })).json())
        .result;
    const fields = {
      name: 'Example',
      rank: 1,
      area: '',
      area_note: '',
      relationship: '',
      source: '',
      context: '',
      angle: '',
      proposed_message: 'Before',
      status: 'Draft',
      profile_url: null,
    };
    assert.ok(!(await call(prefix + 'create_contact', { id: '1', fields })).isError);
    assert.ok(
      !(
        await call(prefix + 'edit_contact', {
          id: '1',
          fields: { proposed_message: 'After' },
        })
      ).isError,
    );
    assert.equal(
      await data
        .prepare(
          "SELECT proposed_message FROM ei_outreach_contact WHERE owner_account_id='owner' AND id='1'",
        )
        .first('proposed_message'),
      'After',
    );
    assert.ok(
      !(await call(prefix + 'set_outreach_sent', { key: '1', sent: true })).isError,
    );
    if (selection !== 'single') {
      assert.ok(!(await call('ready_room_set_outreach_sent', {key:'rr-example',sent:true})).isError);
      assert.equal(JSON.parse((await call('ready_room_list_prospects', {})).content[0].text)[0].sent, true);
    }
    if (selection === 'all') assert.equal(JSON.parse((await call('blobjot_list_prospects', {})).content[0].text)[0].sent, false);
    await bj.exec('UPDATE ei_account SET ei_admin=0');
    assert.equal((await rpc('tools/list', {})).status, 401);
    await bj.exec('UPDATE ei_account SET ei_admin=1');
    const list = await (
      await send('/admin?product=ei&tab=admins', {
        headers: { Cookie: session },
      })
    ).text();
    assert.match(list, /Fixture agent/);
    assert.match(list, /Copy setup prompt/);
    if (selection !== 'single') assert.match(list, /Fixture agent · Ei, .*Ready Room/);
    const grant = list.match(/name="grant" value="([^"]+)"/)[1];
    assert.equal(
      (
        await send('/admin/agent-revoke', {
          method: 'POST',
          headers: { Cookie: session, Origin: origin },
          body: new URLSearchParams({ grant }),
        })
      ).status,
      303,
    );
    assert.equal((await rpc('tools/list', {})).status, 401);
  } finally {
    await mf.dispose();
  }
});
