// Keep job milestones, access changes, billing flags and release checks on the
// existing Ready Room operator API, which verifies its own operator session.
import { escape as e } from './dashboard.js';
import { section, link, fields, table, counts } from './workspace.js';
const endpoint = '/admin/ready-room-action';
const cookie = '__Host-ei_rr_operator';
const attrs = '; Secure; HttpOnly; SameSite=Strict; Path=/';
export const clearRrCookie = cookie + '=' + attrs + '; Max-Age=0';
const tabs = {
  users: 'Ready Room users',
  onboarding: 'Onboarding tests',
  waitlist: 'Ready Room waitlist',
};
const versionPattern = /^v\d{2}\.\d{2}\.\d{2}$/;
function rr(env, path, token, method = 'GET', data) {
  const origin =
    env.SITE_HOST === 'emergentinstruments.com'
      ? 'https://runreadyroom.com'
      : 'https://staging.readyroom.dev';
  return env.RR_APP.fetch(
    new Request(origin + path, {
      method,
      redirect: 'manual',
      headers: {
        ...(token ? { Cookie: 'rr_session=' + token } : {}),
        Origin: origin,
        ...(data ? { 'Content-Type': 'application/json' } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    }),
  );
}
async function operator(request, env, user) {
  const token = request.headers
    .get('Cookie')
    ?.match(/(?:^|;\s*)__Host-ei_rr_operator=([^;]+)/)?.[1];
  if (!token) return null;
  return (await matches(env, token, user)) ? token : null;
}
async function matches(env, token, user) {
  const r = await rr(env, '/api/session', token);
  if (!r.ok) return false;
  const s = await r.json();
  return (
    s.isOperator === true &&
    s.email?.toLowerCase() === user.email?.toLowerCase()
  );
}
function form(tab, action, label, params = {}, controls = '') {
  const hidden = Object.entries({ tab, action, ...params })
    .map(
      ([k, v]) =>
        '<input type="hidden" name="' + e(k) + '" value="' + e(v) + '">',
    )
    .join('');
  return (
    '<form method="post" action="' +
    endpoint +
    '">' +
    hidden +
    controls +
    ' <button>' +
    e(label) +
    '</button></form>'
  );
}
function unlock(tab, user, verify = false) {
  return (
    '<aside><h2>Connect your Ready Room operator account</h2><p>' +
    e(user.email || '') +
    '</p>' +
    form(
      tab,
      verify ? 'verify' : 'code',
      verify ? 'Connect Ready Room' : 'Email a Ready Room sign-in code',
      {},
      verify
        ? '<label>Six-digit code <input name="code" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" required></label>'
        : '',
    ) +
    '</aside>'
  );
}
export async function readyRoomAction(request, env, user, page) {
  const f = await request.formData(),
    tab = f.get('tab'),
    action = f.get('action');
  if (!Object.hasOwn(tabs, tab)) return page(null, 400);
  const target = link('ready-room', tab);
  const fail = (msg, status) =>
    page(
      section(
        'ready-room',
        tab,
        tabs[tab],
        '<p role="alert">' +
          e(msg) +
          '</p><a href="' +
          e(target) +
          '">Return to ' +
          e(tabs[tab]) +
          '</a>',
      ),
      status,
    );
  if (action === 'code' || action === 'verify') {
    if (!user.email) return fail('The Ei session has no email address.', 403);
    const response = await rr(env, '/auth/email/' + action, null, 'POST', {
      email: user.email,
      code: String(f.get('code') || ''),
    });
    if (!response.ok)
      return fail(
        'Ready Room could not complete sign-in. Request a fresh code and try again.',
        response.status,
      );
    if (action === 'code')
      return page(
        section('ready-room', tab, tabs[tab], unlock(tab, user, true)),
      );
    const token = response.headers
      .getSetCookie()
      .find((c) => c.startsWith('rr_session='))
      ?.split(';')[0]
      .slice(11);
    if (!token || !(await matches(env, token, user)))
      return fail('This account needs Ready Room operator access.', 403);
    return page(null, 303, {
      Location: target,
      'Set-Cookie': cookie + '=' + token + attrs,
    });
  }
  const token = await operator(request, env, user);
  if (!token)
    return fail(
      'Connect your Ready Room operator account to make changes.',
      403,
    );
  const version = String(f.get('version') || ''),
    id = String(f.get('id') || ''),
    setup = String(f.get('setup') || '');
  let path,
    method = 'POST',
    body = {},
    location = target;
  if (
    tab === 'onboarding' &&
    versionPattern.test(version) &&
    (action === 'create' ||
      (action === 'check' && /^[a-z0-9-]{1,100}$/.test(setup)))
  ) {
    method = 'PUT';
    path = '/api/operator/dashboard/releases/' + version;
    if (action === 'check') {
      path += '/' + setup;
      body = { tested: f.get('tested') === 'yes' };
    }
    location = link('ready-room', tab, { version });
  } else if (
    tab === 'waitlist' &&
    id &&
    ['activate', 'retry'].includes(action)
  ) {
    path = '/api/operator/waitlist/' + encodeURIComponent(id) + '/activate';
    body = { retryEmail: action === 'retry' };
  } else if (tab === 'users' && id && ['grant', 'revoke'].includes(action)) {
    path = '/api/operator/people/' + encodeURIComponent(id) + '/complimentary';
    body = { enabled: action === 'grant', note: String(f.get('note') || '') };
  } else return page(null, 400);
  const result = await rr(env, path, token, method, body);
  if (!result.ok)
    return fail(
      'Ready Room returned ' +
        result.status +
        '. Review the current record before retrying.',
      result.status,
    );
  return page(null, 303, { Location: location });
}
export async function readyRoomView(request, env, user, tab) {
  const p = new URL(request.url).searchParams,
    target = (params) => e(link('ready-room', tab, params));
  const token = await operator(request, env, user);
  if (!token) return section('ready-room', tab, tabs[tab], unlock(tab, user));
  async function get(path) {
    const response = await rr(env, '/api/operator/' + path, token);
    if (!response.ok) throw Error('Ready Room operator service unavailable');
    return response.json();
  }
  let body = '';
  if (tab === 'users') {
    const q = (p.get('q') || '').slice(0, 160),
      access = ['waitlisted', 'active'].includes(p.get('access'))
        ? p.get('access')
        : '',
      sort = p.get('sort') === 'name' ? 'name' : 'recent',
      page = Math.max(0, Math.min(100000, parseInt(p.get('page')) || 0));
    const filters = { q, access, sort },
      params = { ...filters, page };
    const { people, hasMore } = await get(
      'dashboard/people?' + new URLSearchParams(params),
    );
    const options = (values, current) =>
      values
        .map(
          ([v, l]) =>
            '<option value="' +
            v +
            '"' +
            (v === current ? ' selected' : '') +
            '>' +
            l +
            '</option>',
        )
        .join('');
    body =
      '<form class="filterbar"><input type="hidden" name="product" value="ready-room"><input type="hidden" name="tab" value="users"><label>Search <input name="q" value="' +
      e(q) +
      '" type="search"></label><label>Access <span class="admin-select"><select name="access">' +
      options(
        [
          ['', 'All accounts'],
          ['active', 'Active'],
          ['waitlisted', 'Waitlisted'],
        ],
        access,
      ) +
      '</select></span></label><label>Sort <span class="admin-select"><select name="sort">' +
      options(
        [
          ['recent', 'Newest first'],
          ['name', 'Name'],
        ],
        sort,
      ) +
      '</select></span></label><button>Apply</button></form>';
    const detail = people.find((r) => r.accountId === p.get('id'));
    const milestones = (r) => [
      ['Signed up', r.signedUp],
      ['First room', r.roomMade],
      ['Agent connected', r.connected],
      ['Agent reported', r.reported],
      ['First job', r.firstJobUnavailable ? 'Unavailable' : r.firstJob],
      ['Plan', r.complimentary ? 'Complimentary' : r.paid ? 'Paid' : 'Free'],
    ];
    if (detail)
      body +=
        '<aside id="detail"><h2>' +
        e(detail.name || detail.email || 'Unnamed account') +
        '</h2>' +
        fields([
          ['Email', detail.email],
          ['Access', detail.access],
          ...milestones(detail),
        ]) +
        form(
          tab,
          detail.complimentary ? 'revoke' : 'grant',
          detail.complimentary
            ? 'Remove complimentary access'
            : 'Grant complimentary access',
          { id: detail.accountId },
          '<label>Reason <input name="note"></label>',
        ) +
        '<a href="' +
        target(params) +
        '">Close details</a></aside>';
    body += table(
      [
        'Person',
        'Access',
        'Signed up',
        'First room',
        'Agent connected',
        'Agent reported',
        'First job',
        'Plan',
      ],
      people.map((r) => [
        '<a href="' +
          target({ ...params, id: r.accountId }) +
          '#detail">' +
          e(r.name || r.email || 'Unnamed account') +
          '</a>',
        e(r.access),
        ...milestones(r).map(([, v]) =>
          e(v?.includes('T') ? v.slice(0, 10) : v || '—'),
        ),
      ]),
    );
    body +=
      '<nav class="pager">' +
      (page
        ? '<a href="' +
          target({ ...filters, page: page - 1 }) +
          '">Previous</a>'
        : '') +
      'Page ' +
      (page + 1) +
      (hasMore
        ? '<a href="' + target({ ...filters, page: page + 1 }) + '">Next</a>'
        : '') +
      '</nav><p>Room and job milestones use the personal workspace. Agent milestones reflect current connections.</p>';
  } else if (tab === 'waitlist') {
    const { accounts } = await get('waitlist');
    body =
      counts([
        [
          'Waitlisted',
          accounts.filter((r) => r.access === 'waitlisted').length,
        ],
        [
          'Pending activation email',
          accounts.filter((r) => r.emailPending).length,
        ],
      ]) +
      table(
        ['Account', 'Email', 'Access', 'Action'],
        accounts.map((r) => [
          e(r.githubLogin || '—'),
          e(r.email || '—'),
          e(r.access),
          r.access === 'waitlisted'
            ? form(tab, 'activate', 'Activate and email', { id: r.accountId })
            : form(tab, 'retry', 'Retry activation email', { id: r.accountId }),
        ]),
      );
  } else {
    const { versions } = await get('dashboard/releases'),
      version = p.get('version') || versions[0];
    body =
      form(
        tab,
        'create',
        'Open or create release',
        {},
        '<label>Release <input required name="version" pattern="v[0-9]{2}\\.[0-9]{2}\\.[0-9]{2}" placeholder="v00.00.00"></label>',
      ) +
      '<nav class="pager" aria-label="Releases">' +
      versions
        .map((v) => '<a href="' + target({ version: v }) + '">' + e(v) + '</a>')
        .join('') +
      '</nav>';
    if (version && versions.includes(version) && versionPattern.test(version)) {
      const { checks } = await get('dashboard/releases/' + version);
      body +=
        '<h2>' +
        e(version) +
        '</h2>' +
        counts([
          ['Tested', checks.filter((r) => r.testedAt).length],
          ['Setups', checks.length],
        ]) +
        table(
          ['Setup', 'Scenario', 'Last tested', 'Action'],
          checks.map((r) => [
            e(r.label),
            e(r.scenario),
            e(r.testedAt ? r.testedBy + ' · ' + r.testedAt : 'Untested'),
            form(tab, 'check', r.testedAt ? 'Clear result' : 'Mark tested', {
              version,
              setup: r.id,
              tested: r.testedAt ? 'no' : 'yes',
            }),
          ]),
        );
    } else
      body += '<p>Select or create a release to see its onboarding checks.</p>';
  }
  return section('ready-room', tab, tabs[tab], body);
}
