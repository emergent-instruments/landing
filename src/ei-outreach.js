import {sentBox,hideSentField} from './outreach-sent.js';
import { escape as e } from './dashboard.js';
import { outreachScriptIntegrity } from './admin-brand.js';

const pageSize = 18;
const columns = [
  ['rank', 'Priority'],
  ['name', 'Name'],
  ['area', 'Likely area'],
  ['relationship', 'Relationship'],
  ['status', 'Status'],
];
const tableName = 'ei_outreach_contact';

function select(label, name, value, choices) {
  return `<label>${label}<span class="admin-select"><select name="${name}"><option value="">All</option>${
    choices.map((choice) => `<option${choice === value ? ' selected' : ''}>${e(choice)}</option>`).join('')
  }</select></span></label>`;
}

function profileLink(value) {
  if (!value) return '';
  try {
    const profile = new URL(value);
    if (profile.protocol !== 'https:') return '';
    return `<a href="${e(profile.href)}" target="_blank" rel="noreferrer">Open source</a>`;
  } catch {
    return '';
  }
}

function detail(contact, closeHref) {
  if (!contact) return '';
  return `<aside class="outreach-detail" aria-labelledby="outreach-name">
    <div class="outreach-detail-heading">
      <h2 id="outreach-name" tabindex="-1">${e(contact.name)}</h2>
      <a href="${e(closeHref)}" data-close-outreach>Close<span class="outreach-sr"> details</span></a>
    </div>
    <dl>
      <dt>Likely area</dt><dd><strong>${e(contact.area)}</strong><br>${e(contact.area_note)}</dd>
      <dt>Relationship</dt><dd>${e(contact.context)}</dd>
      <dt>Status</dt><dd>${e(contact.status)}</dd>
      <dt>Conversation angle</dt><dd>${e(contact.angle)}</dd>
    </dl>
    <label for="outreach-draft">Proposed message</label>
    <textarea id="outreach-draft" readonly>${e(contact.proposed_message)}</textarea>
    <div class="actions"><button type="button" data-copy-draft hidden>Copy message</button>${profileLink(contact.profile_url)}</div>
    <span role="status" data-copy-status></span>
  </aside>`;
}

export async function outreachView(url, db, accountId) {
  if (!db || !accountId) return '<p>Outreach contacts are unavailable.</p>';

  const args = url.searchParams;
  const q = (args.get('q') || '').trim().slice(0, 160);
  const area = (args.get('area') || '').slice(0, 100);
  const relationship = (args.get('relationship') || '').slice(0, 100);
  const status = (args.get('status') || '').slice(0, 100);
  const sort = columns.find(([key]) => key === args.get('sort'))?.[0] || 'rank';
  const hideSent = args.get('hideSent') === '1';
  const desc = args.get('dir') === 'desc';
  const page = Math.max(0, Math.min(100000, parseInt(args.get('page'), 10) || 0));
  const id = (args.get('id') || '').slice(0, 100);
  const href = (changes = {}) => {
    const params = new URLSearchParams({
      product: 'ei', tab: 'outreach', hideSent: hideSent ? '1' : '', q, area, relationship, status, sort,
      dir: desc ? 'desc' : '', page: page ? String(page) : '', ...changes,
    });
    for (const [key, value] of [...params]) if (!value) params.delete(key);
    return '/admin?' + params;
  };

  const where = `FROM ${tableName} c LEFT JOIN workbench_outreach_sent s ON s.product='ei' AND s.owner=c.owner_account_id AND s.prospect=c.id WHERE c.owner_account_id = ?
    ${hideSent ? 'AND s.prospect IS NULL' : ''}
    AND (? = '' OR area = ?)
    AND (? = '' OR relationship = ?)
    AND (? = '' OR status = ?)
    AND instr(lower(name || ' ' || area || ' ' || area_note || ' ' || source || ' ' || context || ' ' || angle), lower(?)) > 0`;
  const filters = [accountId, area, area, relationship, relationship, status, status, q];
  const queries = [
    db.prepare(`SELECT COUNT(*) AS total ${where}`).bind(...filters),
    db.prepare(`SELECT id, rank, name, area, relationship, status, s.prospect IS NOT NULL AS sent ${where}
      ORDER BY ${sort} COLLATE NOCASE ${desc ? 'DESC' : 'ASC'}, id
      LIMIT ? OFFSET ?`).bind(...filters, pageSize, page * pageSize),
    db.prepare(`SELECT DISTINCT area, relationship, status FROM ${tableName}
      WHERE owner_account_id = ?`).bind(accountId),
  ];
  if (id) {
    queries.push(db.prepare(`SELECT * FROM ${tableName} WHERE owner_account_id = ? AND id = ?`).bind(accountId, id));
  }
  const [count, list, choices, selected] = await db.batch(queries);
  const total = count.results[0].total;
  const filterValues = (key) => [...new Set(choices.results.map((record) => record[key]))].sort();
  const headers = columns.map(([key, label]) => {
    const current = key === sort;
    const direction = desc ? 'descending' : 'ascending';
    const sortHref = href({ sort: key, dir: current && !desc ? 'desc' : '', page: '' });
    return `<th scope="col"${current ? ` aria-sort="${direction}"` : ''}><a href="${e(sortHref)}">${label}${current ? ` <span aria-hidden="true">${desc ? '↓' : '↑'}</span>` : ''}</a></th>`;
  }).join('');
  const rows = list.results.map((contact) => `<tr>
    <td>${sentBox('ei',contact.id,contact.name,contact.sent)}</td><td>${contact.rank}</td>
    <td><a href="${e(href({ id: contact.id }))}#outreach-panel" data-open-detail data-outreach-contact="${e(contact.id)}"${selected?.results[0]?.id === contact.id ? ' aria-current="true"' : ''}>${e(contact.name)}</a></td>
    <td>${e(contact.area)}</td><td>${e(contact.relationship)}</td><td>${e(contact.status)}</td>
  </tr>`).join('');
  const pager = `<nav class="pager" aria-label="Outreach pages">
    ${page ? `<a href="${e(href({ page: String(page - 1) }))}">Previous page</a>` : ''}
    ${total > (page + 1) * pageSize ? `<a data-next-page href="${e(href({ page: String(page + 1) }))}">Load more</a>` : ''}
  </nav>`;
  return `<div data-ei-outreach>
    <form class="filterbar outreach-filter" method="get" action="/admin">
      <input type="hidden" name="product" value="ei">
      <input type="hidden" name="tab" value="outreach">
      <input type="hidden" name="sort" value="${sort}">
      <input type="hidden" name="dir" value="${desc ? 'desc' : 'asc'}">
      <label>Search <input type="search" name="q" value="${e(q)}" maxlength="160" placeholder="Name, area, or context"></label>
      ${select('Area', 'area', area, filterValues('area'))}
      ${select('Relationship', 'relationship', relationship, filterValues('relationship'))}
      ${select('Status', 'status', status, filterValues('status'))}
      ${hideSentField(hideSent)}
      <button type="submit">Apply</button>
      ${q || area || relationship || status || hideSent ? '<a href="/admin?product=ei&amp;tab=outreach">Clear filters</a>' : ''}
    </form>
    <p class="outreach-count">${total} ${total === 1 ? 'contact' : 'contacts'}</p>
    <div class="outreach-split">
      <div class="outreach-results">
        ${total || page ? `<div class="scroll-table"><table>
          <thead><tr><th scope="col">Sent</th>${headers}</tr></thead><tbody data-append-list>${rows}</tbody>
        </table></div>${pager}` : '<p>No contacts match these filters.</p>'}
      </div>
      <div id="outreach-panel" tabindex="-1" ${selected?.results[0] ? '' : 'hidden'}>${detail(selected?.results[0], href())}</div>
    </div>
  </div>
  <script defer src="/_site/ei-outreach.js" integrity="${outreachScriptIntegrity}"></script>`;
}
