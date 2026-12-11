import { escape as e, layout } from './dashboard.js';

const back = '/admin?product=ei&tab=simulation-keys';
const endpoint = 'https://coevolent.com/api/v1/simulations';
const instructions = `Configure Coevolent for my Ei outreach work. Read COEVOLENT_API_KEY from your secret store. Keep the token out of chat, URLs and Ready Room. When using Ready Room, choose “Compare page or message versions” and include the same outreach object on the provider request. Use Authorization: Bearer on calls to ${endpoint} only.

GET /pools under that endpoint. Match the decision and intended audience to the eligibility screen. Select an available poolId and exact rosterVersion. Use "full" for full-roster studies. A "seed" version is a pilot: ask me before using it. If no suitable version exists, report the missing roster. Never substitute preview buyers. A prospect's customers and the recipient of our pitch can be different audiences.

POST to the endpoint with requestKey (a new UUID, retained for retries), title, targetUrl (HTTPS), brief, and outreach: {poolId, rosterVersion, purpose, channel, variants, control}. Use channel "email", "dm", or "inmail". Supply two actual variants in order, each with {preview, body}. The preview is the subject or inbox snippet visible before opening. Supply an unpersuasive calibration control in the same format and on the same topic. The target URL is context, never opened by this text-only study. Use only approved message copy.

Save the returned reference. Poll /{reference}/completed respecting Retry-After. A pending response can include operator review. After release, report simulated responses, denominators, calibration and independent-check limitations. Show me the findings and draft before sending anything.`;
export async function keyView(env, user) {
  const { results } = await env.CO.prepare(
    'SELECT a.id,a.label,a.created_at,k.revoked_at FROM ei_agent_keys a JOIN customer_simulation_keys k USING(key_digest) WHERE owner_id=? ORDER BY created_at DESC',
  )
    .bind(user.accountId)
    .all();
  const { results: pools } = await env.CO.prepare(
    'SELECT id,name,target FROM ei_pools WHERE qualified=1 ORDER BY name',
  ).all();
  const { results: versions } = await env.CO.prepare(
    'SELECT p.name,v.version,v.member_count,v.purpose,p.target FROM ei_pool_versions v JOIN ei_pools p ON p.id=v.pool_id WHERE p.qualified=1 ORDER BY p.name,v.version',
  ).all();
  const keys = results.map(r => `<tr><td>${e(r.label)}</td><td>${e(r.created_at)} UTC</td><td>${r.revoked_at ? 'Revoked' : 'Active'}</td><td>${r.revoked_at ? '' : `<form method="post" action="/admin/simulation-key"><input type="hidden" name="id" value="${e(r.id)}"><button name="action" value="revoke" aria-label="Revoke ${e(r.label)}">Revoke</button></form>`}</td></tr>`).join('');
  const rosters = versions.map(v => `<tr><td>${e(v.name)}</td><td>${e(v.purpose)}</td><td>${Number(v.member_count)}${v.target ? ' / ' + Number(v.target) : ''}</td><td><code>${e(v.version)}</code></td></tr>`).join('');
  return `<section class="admin-card"><h2>Agent keys</h2>
    <p>Register one key per agent. Ei agents share access to Ei study references.</p>
    <form class="filterbar" method="post" action="/admin/simulation-key"><label>Agent name<input name="label" required maxlength="80"></label><button class="submit" name="action" value="register">Register API key</button></form>
    ${keys ? `<div class="scroll-table"><table><thead><tr><th>Agent</th><th>Registered</th><th>Status</th><th>Action</th></tr></thead><tbody>${keys}</tbody></table></div>` : '<p>No agents registered yet.</p>'}
  </section>
  <section class="admin-card agent-setup"><h2>Agent setup prompt</h2><p>Save the key in your agent’s secret store, then copy this prompt.</p>
    <div class="card-actions"><button class="submit" type="button" id="copy-agent-prompt">Copy setup prompt</button><span role="status" id="agent-copy-status"></span></div>
    <p class="setup-prompt simulation-prompt" tabindex="0" id="agent-prompt">${e(instructions)}</p>
  </section>
  <section class="admin-card"><h2>Available rosters</h2>
    ${rosters ? `<div class="scroll-table"><table><thead><tr><th>Customer pool</th><th>Study type</th><th>Buyers / target</th><th>Roster version</th></tr></thead><tbody>${rosters}</tbody></table></div>` : '<p>No published rosters yet.</p>'}
    <details class="simulation-details"><summary>Publish an approved full roster</summary>
      <form class="roster-form" method="post" action="/admin/simulation-key"><label>Customer pool<select name="poolId" required>${pools.map(p => `<option value="${e(p.id)}">${e(p.name)}${p.target ? ' · '+Number(p.target)+' required' : ''}</option>`).join('')}</select></label>
      <label>Approved roster JSON<textarea required rows="5" name="members" placeholder='[{"id":"C01","name":"…","background":"…"}]'></textarea></label>
      <label class="roster-confirm"><input type="checkbox" required name="approved" value="yes"> I verified eligibility, distinct personas, and permission to use this roster for Ei outreach.</label>
      <div class="card-actions"><button name="action" value="publish">Publish immutable roster version</button></div></form></details>
  </section>`;
}
export async function keyAction(request, env, user, page) {
  const data = await request.formData();
  if (data.get('action') === 'publish') {
    const pool = await env.CO.prepare(
      'SELECT id,target FROM ei_pools WHERE qualified=1 AND id=?',
    )
      .bind(String(data.get('poolId')))
      .first();
    if (!pool || data.get('approved') !== 'yes')
      return page(
        'Select a qualified pool and confirm its roster approval.',
        400,
      );
    let members;
    try {
      members = JSON.parse(String(data.get('members')));
    } catch {
      return page('Invalid roster JSON.', 400);
    }
    if (
      !Array.isArray(members) ||
      members.length < 1 ||
      (pool.target && members.length !== pool.target) ||
      members.length > 2000 ||
      members.some(
        (m) =>
          !m ||
          typeof m.id !== 'string' ||
          !/^[a-zA-Z0-9_-]{1,100}$/.test(m.id) ||
          typeof m.name !== 'string' ||
          !m.name.trim() ||
          typeof m.background !== 'string' ||
          !m.background.trim(),
      ) ||
      new Set(members.map((m) => m.id)).size !== members.length
    )
      return page(
        'Use the approved number of unique profiles, each with an id, name and background.',
        400,
      );
    members.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const json = JSON.stringify(members);
    if (new TextEncoder().encode(json).length > 750000)
      return page('Roster exceeds the supported document size.', 413);
    const hash = Array.from(
      new Uint8Array(
        await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json)),
      ),
      (v) => v.toString(16).padStart(2, '0'),
    ).join('');
    await env.CO.prepare(
      "INSERT OR IGNORE INTO ei_pool_versions(pool_id,version,purpose,member_count,members) VALUES(?,?,'full',?,?)",
    )
      .bind(pool.id, 'approved-' + hash.slice(0, 24), members.length, json)
      .run();
    return page(null, 303, { Location: back });
  }
  if (data.get('action') === 'revoke') {
    await env.CO.prepare(
      'UPDATE customer_simulation_keys SET revoked_at=CURRENT_TIMESTAMP WHERE revoked_at IS NULL AND key_digest IN (SELECT key_digest FROM ei_agent_keys WHERE id=? AND owner_id=?)',
    )
      .bind(String(data.get('id')), user.accountId)
      .run();
    return page(null, 303, { Location: back });
  }
  const label = String(data.get('label') || '').trim();
  if (data.get('action') !== 'register' || !label || label.length > 80)
    return page('Enter an agent name.', 400);
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const key =
    'cvk_' +
    btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', '');
  const digest = Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)),
    ),
    (v) => v.toString(16).padStart(2, '0'),
  ).join('');
  await env.CO.batch([
    env.CO.prepare(
      "INSERT INTO customer_simulation_keys(key_digest,customer_id) VALUES(?,'ei-outreach')",
    ).bind(digest),
    env.CO.prepare(
      'INSERT INTO ei_agent_keys(id,key_digest,owner_id,label) VALUES(?,?,?,?)',
    ).bind(crypto.randomUUID(), digest, user.accountId, label),
  ]);
  return page(
    layout(
      'Coevolent API key',
      `<section class="work"><div class="admin-card"><h1>Key for ${e(label)}</h1><p>Save this one-time value in your agent’s secret store as <code>COEVOLENT_API_KEY</code>.</p><input aria-label="One-time API key" readonly value="${key}" style="width:100%"><p><a href="${e(back)}">Return to keys and agent setup</a></p></div></section>`,
      true,
    ),
    201,
  );
}
