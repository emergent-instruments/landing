import { recordPanel } from './record-panel.js';
import { keyView } from './simulation-keys.js';
import {sentBox,hideSentField,sentKeys} from './outreach-sent.js';
import { adminsView } from './workbench-admins.js';
import { hasTool, toolFrame } from './product-tools.js';
import { dashboard, layout, escape as e } from './dashboard.js';
import { loadMetrics } from './metrics.js';
import { outreachView } from './ei-outreach.js';
import { investorsView } from './ei-investors.js';

import { readyRoomView } from './rr-operator.js';
import { DIRECTORY_BASE } from './crude-directory.js';

const products = new Map([
  ['ei', 'Ei'],
  ['ready-room', 'Ready Room'],
  ['blobjot', 'Blobjot'],
  ['coevolent', 'Coevolent'],
]);
export function link(product, tab, params = {}) {
  return '/admin?' + new URLSearchParams({ product, tab, ...params });
}
function workbench(product, tab, content) {
  const item = (href, label, active) =>
    '<a href="' +
    e(href) +
    '"' +
    (active ? ' aria-current="page"' : '') +
    '>' +
    e(label) +
    '</a>';
  const links = [...products].map(([id, name]) =>
    item(link(id, id === 'ei' ? 'outreach' : 'overview'), name, id === product),
  );
  const top =
    '<nav class="workspace-nav" aria-label="Products">' +
    [item('/admin', 'All products', !product), ...links].join('') +
    '</nav>';
  if (!product) return top + content;
  const views = product === 'ei' ? [['outreach', 'Outreach'], ['investors', 'Investors'], ['admins', 'Admins'], ['simulation-keys','Simulation API keys']] : [
    ['overview', 'Overview'],
    ['users', 'Users'],
    ['outreach', 'Outreach'],
  ];
  if (product === 'ready-room')
    views.push(
      ['onboarding', 'Onboarding tests'],
      ['waitlist', 'Waitlist'],
      ['posts', 'Social posts'],
    );
  if (product === 'blobjot')
    views.push(
      ['activation', 'Activation'],
      ['waitlist', 'Waitlist and access'],
    );
  if (product === 'coevolent')
    views.push(
      ['inquiries', 'Inquiries'],
      ['runs', 'Simulation runs'],
      ['personas', 'Personas'],
      ['artifacts', 'Artifacts'],
    );
  const viewLinks =
    '<nav class="view-nav" aria-label="' +
    products.get(product) +
    ' views">' +
    views
      .map(([id, name]) => item(link(product, id), name, id === tab))
      .join('') +
    (product === 'ei' ? item(DIRECTORY_BASE, 'Crude Oil Directory', false) : '') +
    '</nav>';
  const current = views.find(([id]) => id === tab)[1];
  return (
    top +
    '<div class="workbench"><aside class="workbench-sidebar">' +
    '<div class="desktop-views">' +
    viewLinks +
    '</div>' +
    '<details class="mobile-views"><summary>Workbench views · ' +
    current +
    '</summary>' +
    viewLinks +
    '</details>' +
    '</aside><div class="workbench-content">' +
    content +
    '</div></div>'
  );
}
export function section(product, tab, heading, body) {
  return layout(
    products.get(product) + ' · ' + heading,
    workbench(
      product,
      tab,
      '<section class="work"><h1>' + e(heading) + '</h1>' + body + '</section>',
    ),
    true,
  );
}
export function counts(items) {
  return (
    '<dl class="counts">' +
    items
      .map(
        ([label, n]) =>
          '<div><dt>' + e(label) + '</dt><dd>' + e(n) + '</dd></div>',
      )
      .join('') +
    '</dl>'
  );
}
export function fields(items) {
  return (
    '<dl>' +
    items
      .map(
        ([label, value]) =>
          '<dt>' + e(label) + '</dt><dd>' + e(value ?? '—') + '</dd>',
      )
      .join('') +
    '</dl>'
  );
}
export function table(labels, rows) {
  return (
    '<div class="scroll-table"><table><thead><tr>' +
    labels.map((label) => '<th scope="col">' + e(label) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (cells) =>
          '<tr>' +
          cells.map((cell) => '<td>' + cell + '</td>').join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table></div>'
  );
}
function emailAction(email) {
  return email
    ? '<a href="mailto:' + e(encodeURIComponent(email)) + '">Compose email</a>'
    : '';
}
const sources = {
  bjUsers:
    "SELECT account_id id, coalesce(nullif(github_login,''),email) name, email, access status, created_at created FROM ei_account",
  coUsers:
    'SELECT id,name,contact_email email,segment status,created_at created FROM clients',
  coOutreach:
    'SELECT id,name,email,status,created_at created,company,notes,target_url FROM inquiries',
};
async function records(product, tab, env, url) {
  const p = url.searchParams,
    outreach = tab === 'outreach',
    bj = product === 'blobjot',
    staticList = bj && outreach;
  const db = bj ? env.BJ : env.CO;
  const heading = outreach
    ? bj
      ? 'Blobjot prospects'
      : 'Coevolent inquiries'
    : bj
      ? 'Blobjot users'
      : 'Coevolent client organizations';
  if (!staticList && !db)
    return section(
      product,
      tab,
      heading,
      '<p>No data source is connected in this environment.</p>',
    );
  const q = (p.get('q') || '').trim().slice(0, 160),
    page = Math.max(0, Math.min(100000, parseInt(p.get('page'), 10) || 0)),
    size = 25;
  const hideSent = staticList && p.get('hideSent') === '1';
  const urlFor = (params) =>
    e(link(product, tab, { q, ...(hideSent?{hideSent:'1'}:{}), page: String(page), ...params }));
  const filter = (r) =>
    [r.name, r.channel, r.tier, r.context].some((v) =>
      v?.toLowerCase().includes(q.toLowerCase()),
    );
  let rows, total, metrics, selected;
  if (staticList) {
    const prospects = env.prospects;
    const sent = new Set(await sentKeys(env.EI_OUTREACH,'blobjot'));
    const all = prospects
      .map((r, i) => ({ ...r, id: String(i + 1), status: r.tier, sent: sent.has(r.channel+':'+r.name) }))
      .filter(r => filter(r) && !(hideSent && r.sent));
    total = all.length;
    rows = all.slice(size * page, size * (page + 1));
    selected = all.find((r) => r.id === p.get('id'));
    metrics = counts([
      ['Prospects', prospects.length],
      ...['Farcaster', 'LinkedIn'].map((c) => [
        c,
        prospects.filter((r) => r.channel === c).length,
      ]),
    ]);
  } else {
    const sql = outreach
      ? sources.coOutreach
      : bj
        ? sources.bjUsers
        : sources.coUsers;
    const base =
      ' FROM (' +
      sql +
      ") WHERE instr(lower(coalesce(name,'') || ' ' || coalesce(email,'') || ' ' || coalesce(status,'')),lower(?))>0";
    const result = await db.batch([
      db.prepare('SELECT count(*) n' + base).bind(q),
      db
        .prepare(
          'SELECT *' + base + ' ORDER BY created DESC,id LIMIT ? OFFSET ?',
        )
        .bind(q, size, page * size),
    ]);
    total = result[0].results[0].n;
    rows = result[1].results;
    selected = rows.find((r) => r.id === p.get('id'));
    metrics = '';
    if (outreach) {
      const statuses = await db
        .prepare(
          'SELECT status,count(*) n FROM inquiries GROUP BY status ORDER BY status',
        )
        .all();
      metrics = counts([
        ['Inquiries', statuses.results.reduce((n, r) => n + r.n, 0)],
        ...statuses.results.map((r) => [r.status, r.n]),
      ]);
    }
  }
  const filterForm =
    '<form class="filterbar" method="get"><input type="hidden" name="product" value="' +
    product +
    '"><input type="hidden" name="tab" value="' +
    tab +
    '"><label>Search <input type="search" name="q" value="' +
    e(q) +
    '"></label>' + (staticList ? hideSentField(hideSent) : '') + '<button>Search</button></form>';
  const contact =
    staticList && selected
      ? selected.channel === 'Farcaster' && /^@[\w.-]+$/.test(selected.name)
        ? '<a href="https://farcaster.xyz/' +
          e(selected.name.slice(1)) +
          '">Open Farcaster profile</a>'
        : selected.channel === 'LinkedIn'
          ? '<a href="https://www.linkedin.com/search/results/people/?keywords=' +
            e(encodeURIComponent(selected.name)) +
            '">Find on LinkedIn</a>'
          : ''
      : emailAction(selected?.email);
  const detail = selected
    ? '<aside aria-labelledby="record-name"><h2 id="record-name" tabindex="-1">' +
      e(selected.name) +
      '</h2>' +
      fields(
        staticList
          ? [
              ['Channel', selected.channel],
              ['Priority', selected.tier],
              ['Context', selected.context],
              ['Pitch angle', selected.angle || '—'],
            ]
          : [
              ['Email', selected.email],
              ['Status', selected.status],
              ['Created', selected.created],
              ...(outreach
                ? [
                    ['Company', selected.company],
                    ['Inquiry', selected.notes],
                    ['Target', selected.target_url],
                  ]
                : []),
            ],
      ) +
      '<div class="actions">' +
      contact +
      '<a href="' +
      urlFor({}) +
      '" data-close-outreach>Close details</a></div></aside>'
    : '';
  const list = table(
    [
      ...(staticList?['Sent']:[]),
      'Name',
      staticList ? 'Channel' : 'Email',
      staticList ? 'Priority' : outreach || bj ? 'Status' : 'Segment',
    ],
    rows.map((r) => [
      ...(staticList?[sentBox('blobjot',r.channel+':'+r.name,r.name,r.sent)]:[]),
      '<a href="' +
        urlFor({ id: r.id }) +
        '#outreach-panel" data-open-detail>' +
        e(r.name || 'Unnamed') +
        '</a>',
      e((staticList ? r.channel : r.email) || '—'),
      e(r.status || '—'),
    ]),
  );
  const pager =
    '<nav class="pager" aria-label="Pages">' +
    (page ? '<a href="' + urlFor({ page: page - 1 }) + '">Previous</a>' : '') +
    (total > (page + 1) * size
      ? '<a data-next-page href="' +
        urlFor({ page: page + 1 }) +
        '">Load more</a>'
      : '') +
    '</nav>';
  return section(
    product,
    tab,
    heading,
    metrics +
      filterForm +
      '<p>' +
      total +
      ' matching records</p>' +
      recordPanel(detail) +
      list +
      pager,
  );
}
function directoryCard() {
  return `<section class="admin-card"><h2>Crude Oil Directory</h2><p>2014 crude oil directory explorer with outreach tracking, tailored follow-up drafts, and map trip planner.</p><div class="card-actions"><a class="submit" href="${DIRECTORY_BASE}">Open Crude Oil Directory</a></div></section>`;
}
function agentSetup(origin) {
  const endpoint = origin + '/mcp/workbench';
  const prompt = `Connect to the Emergent Instruments admin workbench at ${endpoint} using Streamable HTTP and OAuth. Give me the authorization link so I can sign in and choose which products you can access. Once connected, list the workbench tools available to you.`;
  return `<section class="admin-card agent-setup"><h2>Connect an AI agent</h2><p>Paste this prompt into your agent. Sign in to Ei and choose one, several, or all products for this connection.</p>
    <p class="setup-prompt" id="agent-prompt">${e(prompt)}</p>
    <div class="card-actions"><button class="submit" type="button" id="copy-agent-prompt">Copy setup prompt</button> <span role="status" id="agent-copy-status"></span></div></section>`;
}
export async function workspace(request, env, user) {
  const url = new URL(request.url),
    product = url.searchParams.get('product'),
    tab = url.searchParams.get('tab') || (product === 'ei' ? 'outreach' : 'overview');
  const now = new Date();
  if (!product)
    return layout(
      'Product activity',
      workbench(null, null, dashboard(await loadMetrics(env, now), now) + directoryCard() + agentSetup(url.origin)),
      true,
    );
  if (!products.has(product)) return null;
  if (product === 'ei') {
    if (tab === 'simulation-keys') return section(product,tab,'Simulation API keys',await keyView(env,user));
    if (tab === 'investors')
      return section(product, tab, 'Austin investor connections', await investorsView(url, env.EI_OUTREACH, user.accountId, env.rrProspects));
    if (tab === 'admins') return section(product, tab, 'Workbench admins', agentSetup(url.origin) + (await adminsView(env.BJ, user, url)) + (env.oauth ? await env.oauth.connections(user) : ''));
    if (tab !== 'outreach') return null;
    return section(
      product, tab, 'Outreach', await outreachView(url, env.EI_OUTREACH, user.accountId, env.rrProspects),
    );
  }
  if (hasTool(product, tab))
    return layout(
      products.get(product) + ' · ' + tab,
      workbench(product, tab, toolFrame(product, tab, url)),
      true,
    );
  if (tab === 'overview') {
    const heading = products.get(product) + ' overview';
    const content = dashboard(
      await loadMetrics(env, now, products.get(product)),
      now,
      heading,
    );
    return layout(heading, workbench(product, tab, content), true);
  }
  if (product === 'ready-room') {
    if (tab === 'outreach') {
      const body = env.research.get('view.txt'),
        css = env.research.get('research.css');
      return layout(
        'Ready Room outreach',
        workbench(
          product,
          tab,
          '<style>' +
            css +
            '</style><div class="research" data-sent-keys="' + e(JSON.stringify(await sentKeys(env.EI_OUTREACH,'ready-room'))) + '">' +
            body +
            '</div><script src="/admin/research/research.js" defer></script>',
        ),
        true,
      );
    }
    if (['users', 'waitlist', 'onboarding', 'posts'].includes(tab))
      return readyRoomView(request, env, user, tab);
  } else if (['users', 'outreach'].includes(tab))
    return records(product, tab, env, url);
  return null;
}
