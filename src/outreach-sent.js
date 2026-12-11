import { escape as e } from './dashboard.js';

export function sentBox(product, key, name, checked) {
  return `<input type="checkbox" data-sent-product="${product}" data-sent-key="${e(key)}" aria-label="Outreach sent to ${e(name)}"${checked ? ' checked' : ''}>`;
}
export function hideSentField(hidden) {
  return `<label class="sent-filter"><input type="checkbox" name="hideSent" value="1"${hidden ? ' checked' : ''}> Hide sent</label>`;
}
export async function sentKeys(db, product) {
  const rows = await db
    .prepare(
      "SELECT prospect FROM workbench_outreach_sent WHERE product=? AND owner=''",
    )
    .bind(product)
    .all();
  return rows.results.map((row) => row.prospect);
}
export async function saveSent(request, env, user, page) {
  const form = await request.formData();
  const product = form.get('product'),
    key = form.get('key'),
    sent = form.get('sent');
  if (
    !['ei', 'ei-investors', 'ready-room', 'blobjot'].includes(product) ||
    typeof key !== 'string' ||
    !key ||
    key.length > 500 ||
    !['1', '0'].includes(sent)
  )
    return page(null, 400);
  const table = product === 'ei-investors' ? 'ei_outreach_investor'
    : product === 'ei' ? 'ei_outreach_contact' : null;
  const db = env.EI_OUTREACH,
    owner = table ? user.accountId : '';
  if (table) {
    if (!owner) return page(null, 403);
    if (
      !(await db
        .prepare(
          'SELECT 1 FROM ' + table + ' WHERE owner_account_id=? AND id=?',
        )
        .bind(owner, key)
        .first())
    )
      return page(null, 404);
  }
  await db
    .prepare(
      sent === '1'
        ? 'INSERT OR IGNORE INTO workbench_outreach_sent(product,owner,prospect) VALUES (?,?,?)'
        : 'DELETE FROM workbench_outreach_sent WHERE product=? AND owner=? AND prospect=?',
    )
    .bind(product, owner, key)
    .run();
  return page(null, 204);
}
