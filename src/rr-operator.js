import { recordPanel } from './record-panel.js';
import { escape as e } from './dashboard.js';
import { section, link, fields, table, counts } from './workspace.js';
import { socialPostsAction, socialPostsView } from './rr-social-posts.js';
const endpoint = '/admin/ready-room-action';
const tabs = {
  users: 'Ready Room users',
  onboarding: 'Onboarding tests',
  waitlist: 'Ready Room waitlist',
  posts: 'Social posts',
};
const versionPattern = /^v\d{2}\.\d{2}\.\d{2}$/;
// These routes execute inside the Ei Worker. Only the already verified Ei
// principal reaches them, and the UI supplies the path from a fixed set.
export async function runOperator(env, user, path, method = 'GET', body) {
  if (user?.isOperator !== true || !user.accountId)
    return new Response(null, { status: 403 });
  let accountId = 'ei:' + user.accountId;
  if (method !== 'GET') {
    const rows = await env.RR.prepare(
      'SELECT account_id FROM rr_account WHERE email = ? COLLATE NOCASE AND provisional_expires_at IS NULL LIMIT 2',
    )
      .bind(user.email)
      .all();
    if (rows.results.length === 1) accountId = rows.results[0].account_id;
    else if (path.startsWith('/api/operator/waitlist/')) {
      // activated_by references a product account. An Ei-only operator has a
      // separate audit identity. Commit the attribution and transition together.
      const target = decodeURIComponent(path.split('/')[4]);
      const now = new Date().toISOString();
      const [, , update] = await env.RR.batch([
        env.RR.prepare(`CREATE TABLE IF NOT EXISTS ei_waitlist_activation (
          account_id TEXT NOT NULL, activated_at TEXT NOT NULL, ei_account_id TEXT NOT NULL,
          PRIMARY KEY (account_id, activated_at))`),
        env.RR.prepare(
          `INSERT INTO ei_waitlist_activation
          SELECT account_id, ?, ? FROM rr_account WHERE account_id=? AND access='waitlisted'`,
        ).bind(now, user.accountId, target),
        env.RR.prepare(
          `UPDATE rr_account SET access='active', activated_at=?,
          activated_by=NULL, activation_email_pending=1 WHERE account_id=? AND access='waitlisted'`,
        ).bind(now, target),
      ]);
      if (!update.meta.changes && !body?.retryEmail)
        return new Response(null, { status: 409 });
      // The existing domain handler owns delivery and retry state. Its
      // activation update matches zero rows and it sends the pending email.
      body = { retryEmail: true };
    }
  }
  return env.readyRoomOperator.fetch(
    new Request('https://ei.internal' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    }),
    {
      DB: env.RR,
      ORG_JOBS_STORE: env.RR_JOBS,
      EMAIL: env.RR_EMAIL,
      EMAIL_FROM: 'notifications@mail.readyroom.dev',
      APP_ORIGIN:
        env.SITE_HOST === 'emergentinstruments.com'
          ? 'https://readyroom.dev'
          : 'https://staging.readyroom.dev',
      operator: { accountId, isOperator: true },
    },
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
    (controls ? '" class="filterbar">' : '">') +
    hidden +
    controls +
    ' <button>' +
    e(label) +
    '</button></form>'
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
  if (tab === 'posts') return socialPostsAction(f, env, page, fail);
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
  const result = await runOperator(env, user, path, method, body);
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
  if (tab === 'posts') return socialPostsView(request, env);
  const p = new URL(request.url).searchParams,
    target = (params) => e(link('ready-room', tab, params));
  async function get(path) {
    const response = await runOperator(env, user, '/api/operator/' + path);
    if (!response.ok) throw Error('Ready Room operator service unavailable');
    return response.json();
  }
  const listPage = Math.max(0, parseInt(p.get('page'), 10) || 0);
  const batch = 50;
  const visible = (items) =>
    items.slice(listPage * batch, (listPage + 1) * batch);
  const moreLink = (items, params = {}) =>
    items.length > (listPage + 1) * batch
      ? '<a data-next-page href="' +
        target({ ...params, page: listPage + 1 }) +
        '">Load more</a>'
      : '';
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
    let panel = '';
    if (detail)
      panel =
        '<aside aria-labelledby="record-name"><h2 id="record-name" tabindex="-1">' +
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
        '" data-close-outreach>Close details</a></aside>';
    body += recordPanel(panel);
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
          '#outreach-panel" data-open-detail>' +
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
      (hasMore
        ? '<a data-next-page href="' +
          target({ ...filters, page: page + 1 }) +
          '">Load more</a>'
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
        visible(accounts).map((r) => [
          e(r.githubLogin || '—'),
          e(r.email || '—'),
          e(r.access),
          r.access === 'waitlisted'
            ? form(tab, 'activate', 'Activate and email', { id: r.accountId })
            : form(tab, 'retry', 'Retry activation email', { id: r.accountId }),
        ]),
      ) +
      moreLink(accounts);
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
      '<nav class="pager" data-append-list aria-label="Releases">' +
      visible(versions)
        .map((v) => '<a href="' + target({ version: v }) + '">' + e(v) + '</a>')
        .join('') +
      '</nav>' +
      moreLink(versions, { version });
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
