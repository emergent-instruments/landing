import { escape as e } from './dashboard.js';

const destination = '/admin?product=ei&tab=admins';
const notices = {
  granted: 'Admin access granted.',
  revoked: 'Admin access removed.',
  missing:
    'No Ei account has that email. Ask the person to sign in to Blobjot once, then add them here.',
  already: 'That account already has admin access.',
  unchanged: 'Access did not change. Check the current list.',
};

export async function adminsView(db, user, url) {
  const page = Math.max(
    0,
    Math.min(100000, parseInt(url.searchParams.get('page'), 10) || 0),
  );
  const { results } = await db
    .prepare(
      'SELECT account_id,email FROM ei_account WHERE ei_admin=1 ORDER BY email COLLATE NOCASE,account_id LIMIT 51 OFFSET ?',
    )
    .bind(page * 50)
    .all();
  const notice = notices[url.searchParams.get('result')];
  const rows = results.slice(0, 50).map((account) => {
    const action =
      account.account_id === user.accountId
        ? 'Your account'
        : `<form method="post" action="/admin/access"><input type="hidden" name="action" value="revoke"><input type="hidden" name="accountId" value="${e(account.account_id)}"><button aria-label="Remove admin access for ${e(account.email)}">Remove access</button></form>`;
    return `<tr><td>${e(account.email)}</td><td>${action}</td></tr>`;
  });
  return `<section class="admin-card"><h2>Admin access</h2><p>Workbench admins can manage all Ei products and change who has admin access.</p>
    ${typeof notice === 'string' ? '<p role="status">' + e(notice) + '</p>' : ''}
    <form method="post" action="/admin/access" class="filterbar">
      <input type="hidden" name="action" value="grant">
      <label>Ei account email<input name="email" type="email" maxlength="254" required></label>
      <button type="submit">Grant admin access</button>
    </form>
    <div class="scroll-table"><table><thead><tr><th scope="col">Admin email</th><th scope="col">Access</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
    ${results.length > 50 ? '<a data-next-page href="' + destination.replace('&', '&amp;') + '&amp;page=' + (page + 1) + '">Load more</a>' : ''}</section>`;
}

export async function changeAdmin(request, db, user, page) {
  const form = await request.formData();
  const action = form.get('action');
  const redirect = (result) =>
    page(null, 303, { Location: destination + '&result=' + result });
  if (!user.accountId) return page(null, 403);
  // Recheck the acting account in the write itself so concurrent removals cannot lock everyone out.
  const authorized =
    ' AND EXISTS (SELECT 1 FROM ei_account actor WHERE actor.account_id=? AND actor.ei_admin=1)';
  if (action === 'grant') {
    const email = String(form.get('email') || '')
      .trim()
      .toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      return page('Invalid email address.', 400);
    const account = await db
      .prepare(
        'SELECT account_id,ei_admin FROM ei_account WHERE email=? COLLATE NOCASE',
      )
      .bind(email)
      .first();
    if (!account) return redirect('missing');
    if (account.ei_admin) return redirect('already');
    const result = await db
      .prepare(
        'UPDATE ei_account SET ei_admin=1 WHERE account_id=? AND email=? COLLATE NOCASE AND ei_admin=0' +
          authorized,
      )
      .bind(account.account_id, email, user.accountId)
      .run();
    return redirect(result.meta.changes ? 'granted' : 'unchanged');
  }
  if (action === 'revoke') {
    const id = form.get('accountId');
    if (typeof id !== 'string' || !id || id === user.accountId)
      return page('You cannot remove your own admin access.', 400);
    const result = await db
      .prepare(
        'UPDATE ei_account SET ei_admin=0 WHERE account_id=? AND ei_admin=1' +
          authorized,
      )
      .bind(id, user.accountId)
      .run();
    return redirect(result.meta.changes ? 'revoked' : 'unchanged');
  }
  return page('Unknown admin action.', 400);
}
