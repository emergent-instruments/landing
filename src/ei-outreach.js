import { sentBox, hideSentField } from './outreach-sent.js';
import { escape as e } from './dashboard.js';
import { outreachScriptIntegrity } from './admin-brand.js';

const pageSize = 18;

function select(label, name, value, choices) {
  return `<label>${label}<span class="admin-select"><select name="${name}"><option value="">All</option>${
    choices.map((choice) => `<option${choice === value ? ' selected' : ''}>${e(choice)}</option>`).join('')
  }</select></span></label>`;
}

export function sourceLink(value, label = 'Open source') {
  if (!value) return '';
  try {
    const profile = new URL(value);
    if (profile.protocol !== 'https:') return '';
    return `<a href="${e(profile.href)}" target="_blank" rel="noreferrer">${e(label)}</a>`;
  } catch {
    return '';
  }
}

function channelDestination({ kind, target }) {
  if (kind === 'email' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target) && !/[?#]/.test(target)) {
    return `<a href="mailto:${e(encodeURIComponent(target).replace('%40', '@'))}">${e(target)}</a>`;
  }
  if ((kind === 'text' || kind === 'call') && /^\+?[\d ()-]+$/.test(target) && /\d/.test(target)) {
    const scheme = kind === 'text' ? 'sms' : 'tel';
    return `<a href="${scheme}:${target.replace(/[^+\d]/g, '')}">${e(target)}</a>`;
  }
  return kind === 'web' ? sourceLink(target, 'Open') : '';
}

function outreachChannels(value) {
  const channels = JSON.parse(value);
  if (!channels.length) return '<dt>Recommended channel</dt><dd>No verified route yet</dd>';

  const channelLabel = ({ label, via }) => via ? `${label} via ${via}` : label;
  return `<dt>Recommended channel</dt><dd><strong>${e(channelLabel(channels[0]))}</strong></dd>
    <dt>Outreach channels</dt><dd><ul class="outreach-channels">${channels.map((channel) => {
      const destination = channelDestination(channel);
      return `<li>${e(channelLabel(channel))}${destination ? ` · ${destination}` : ''}
        ${channel.note ? `<br><span>${e(channel.note)}</span>` : ''}</li>`;
    }).join('')}</ul></dd>`;
}

function detail(contact, closeHref, view) {
  if (!contact) return '';
  return `<aside class="outreach-detail" aria-labelledby="outreach-name">
    <div class="outreach-detail-heading">
      <h2 id="outreach-name" tabindex="-1">${e(contact.name)}</h2>
      <a href="${e(closeHref)}" data-close-outreach>Close<span class="outreach-sr"> details</span></a>
    </div>
    <dl>${view.fields(contact).map(([label, value, note]) =>
      `<dt>${e(label)}</dt><dd>${note ? `<strong>${e(value)}</strong><br>${e(note)}` : e(value)}</dd>`
    ).join('')}${outreachChannels(contact.channels)}</dl>
    <label for="outreach-draft">Proposed message</label>
    <textarea id="outreach-draft" readonly>${e(contact.proposed_message)}</textarea>
    <div class="actions"><button type="button" data-copy-draft hidden>Copy message</button>${view.links(contact)}</div>
    <span role="status" data-copy-status></span>
  </aside>`;
}

export async function outreachRecords(url, db, accountId, view) {
  if (!db || !accountId) return `<p>${e(view.unavailable)}</p>`;

  const args = url.searchParams;
  const q = (args.get('q') || '').trim().slice(0, 160);
  const values = Object.fromEntries(view.filters.map(([key]) => [key, (args.get(key) || '').slice(0, 100)]));
  const [sort, , , nullLast] = view.columns.find(([key]) => key === args.get('sort')) || [view.defaultSort];
  const hideSent = args.get('hideSent') === '1';
  const desc = args.get('dir') === 'desc';
  const page = Math.max(0, Math.min(100000, parseInt(args.get('page'), 10) || 0));
  const id = (args.get('id') || '').slice(0, 100);
  const href = (changes = {}) => {
    const params = new URLSearchParams({
      product: 'ei', tab: view.tab, hideSent: hideSent ? '1' : '', q, ...values, sort,
      dir: desc ? 'desc' : '', page: page ? String(page) : '', ...changes,
    });
    for (const [key, value] of [...params]) if (!value) params.delete(key);
    return '/admin?' + params;
  };

  const conditions = view.filters.map(([key, , tags]) => tags
    ? `AND (? = '' OR instr('|' || c.${key} || '|', '|' || ? || '|') > 0)`
    : `AND (? = '' OR c.${key} = ?)`).join('\n');
  const where = `FROM ${view.table} c
    LEFT JOIN workbench_outreach_sent s ON s.product = '${view.sentProduct}' AND s.owner = c.owner_account_id AND s.prospect = c.id
    WHERE c.owner_account_id = ?
    ${hideSent ? 'AND s.prospect IS NULL' : ''}
    ${conditions}
    AND instr(lower(${view.searchFields.map((field) => 'c.' + field).join(" || ' ' || ")}), lower(?)) > 0`;
  const filters = [accountId, ...Object.values(values).flatMap((value) => [value, value]), q];
  const listFields = ['id', ...view.columns.map(([key, , value]) => value || key)];
  const queries = [
    db.prepare(`SELECT COUNT(*) AS total ${where}`).bind(...filters),
    db.prepare(`SELECT ${listFields.map((field) => 'c.' + field).join(', ')}, s.prospect IS NOT NULL AS sent ${where}
      ORDER BY ${nullLast ? `c.${sort} IS NULL, ` : ''}c.${sort} COLLATE NOCASE ${desc ? 'DESC' : 'ASC'}, c.id
      LIMIT ? OFFSET ?`).bind(...filters, pageSize, page * pageSize),
    db.prepare(`SELECT DISTINCT ${view.filters.map(([key]) => key).join(', ')} FROM ${view.table}
      WHERE owner_account_id = ?`).bind(accountId),
  ];
  if (id) {
    queries.push(db.prepare(`SELECT c.*, COALESCE(ch.channels, '[]') AS channels
      FROM ${view.table} c
      LEFT JOIN ei_outreach_channels ch ON ch.owner_account_id = c.owner_account_id AND ch.tab = ? AND ch.record_id = c.id
      WHERE c.owner_account_id = ? AND c.id = ?`).bind(view.tab, accountId, id));
  }
  const [count, list, choices, details] = await db.batch(queries);
  const selected = details?.results[0];
  const total = count.results[0].total;
  const filterValues = (key, tags) => [...new Set(choices.results.flatMap((record) =>
    tags ? record[key].split('|').filter(Boolean) : [record[key]]))].sort();
  const headers = view.columns.map(([key, label]) => {
    const current = key === sort;
    const direction = desc ? 'descending' : 'ascending';
    const sortHref = href({ sort: key, dir: current && !desc ? 'desc' : '', page: '' });
    return `<th scope="col"${current ? ` aria-sort="${direction}"` : ''}><a href="${e(sortHref)}">${e(label)}${current ? ` <span aria-hidden="true">${desc ? '↓' : '↑'}</span>` : ''}</a></th>`;
  }).join('');
  const rows = list.results.map((contact) => `<tr>
    <td>${sentBox(view.sentProduct, contact.id, contact.name, contact.sent)}</td>
    ${view.columns.map(([key, , value]) => key === 'name'
      ? `<td><a href="${e(href({ id: contact.id }))}#outreach-panel" data-open-detail data-outreach-contact="${e(contact.id)}"${selected?.id === contact.id ? ' aria-current="true"' : ''}>${e(contact.name)}</a></td>`
      : `<td>${e(view.display?.(key, contact[value || key]) ?? contact[value || key])}</td>`).join('')}
  </tr>`).join('');
  const pager = `<nav class="pager" aria-label="${e(view.plural)} pages">
    ${page ? `<a href="${e(href({ page: String(page - 1) }))}">Previous page</a>` : ''}
    ${total > (page + 1) * pageSize ? `<a data-next-page href="${e(href({ page: String(page + 1) }))}">Load more</a>` : ''}
  </nav>`;
  return `<div data-ei-outreach>
    <form class="filterbar outreach-filter" method="get" action="/admin">
      <input type="hidden" name="product" value="ei">
      <input type="hidden" name="tab" value="${view.tab}">
      <input type="hidden" name="sort" value="${sort}">
      <input type="hidden" name="dir" value="${desc ? 'desc' : 'asc'}">
      <label>Search <input type="search" name="q" value="${e(q)}" maxlength="160" placeholder="${e(view.placeholder)}"></label>
      ${view.filters.map(([key, label, tags]) => select(label, key, values[key], filterValues(key, tags))).join('')}
      ${hideSentField(hideSent)}
      <button type="submit">Apply</button>
      ${q || Object.values(values).some(Boolean) || hideSent ? `<a href="/admin?product=ei&amp;tab=${view.tab}">Clear filters</a>` : ''}
    </form>
    <p class="outreach-count">${total} ${e(total === 1 ? view.singular : view.plural)}</p>
    <div class="outreach-split">
      <div class="outreach-results">
        ${total || page ? `<div class="scroll-table"><table>
          <thead><tr><th scope="col">Sent</th>${headers}</tr></thead><tbody data-append-list>${rows}</tbody>
        </table></div>${pager}` : `<p>No ${e(view.plural)} match these filters.</p>`}
      </div>
      <div id="outreach-panel" tabindex="-1" ${selected ? '' : 'hidden'}>${detail(selected, href(), view)}</div>
    </div>
  </div>
  <script defer src="/_site/ei-outreach.js" integrity="${outreachScriptIntegrity}"></script>`;
}

const contacts = {
  tab: 'outreach',
  table: 'ei_outreach_contact',
  sentProduct: 'ei',
  defaultSort: 'rank',
  singular: 'contact',
  plural: 'contacts',
  unavailable: 'Outreach contacts are unavailable.',
  placeholder: 'Name, area, or context',
  columns: [
    ['rank', 'Priority'], ['name', 'Name'], ['area', 'Likely area'],
    ['relationship', 'Relationship'], ['status', 'Status'],
  ],
  filters: [['area', 'Area'], ['relationship', 'Relationship'], ['status', 'Status']],
  searchFields: ['name', 'area', 'area_note', 'source', 'context', 'angle'],
  fields: (contact) => [
    ['Likely area', contact.area, contact.area_note],
    ['Relationship', contact.context],
    ['Status', contact.status],
    ['Conversation angle', contact.angle],
  ],
  links: (contact) => sourceLink(contact.profile_url),
};

export function outreachView(url, db, accountId) {
  return outreachRecords(url, db, accountId, contacts);
}
