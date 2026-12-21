import { arrow } from './arrow.js';
import { escape as e } from './dashboard.js';
import { recordPanel } from './record-panel.js';
import { counts, link, section } from './workspace.js';

const idPattern = /^[a-z0-9][a-z0-9_-]{0,119}$/;
const mediaIdPattern = /^[a-z0-9][a-z0-9_-]{0,159}$/;

const findingLabels = {
  discrepancy: 'Discrepancy',
  hidden_sequence: 'Hidden sequence',
  improvement: 'Improvement',
};

// Labels that open each post's first line (in caps), shown as a legend.
const postLabels = [
  [
    'SKILL EXPOSED',
    "Content the skill doesn't advertise: ads, tracking, author upsells, remote instructions.",
  ],
  ['SKILL BUG', 'Contradictions or broken behavior.'],
  ['SKILL FINE PRINT', 'Disclosed, but easy to miss.'],
  ['SKILL DONE RIGHT', "A skill that's smarter than it looks."],
  ['SKILL X-RAY', 'A neutral look inside.'],
];

const postLegend =
  '<section class="rr-post-legend" aria-label="Post labels">' +
  '<h3>Post labels</h3><dl>' +
  postLabels
    .map(
      ([label, meaning]) =>
        '<div><dt>\u2693\ufe0e ' + e(label) + '</dt><dd>' + e(meaning) + '</dd></div>',
    )
    .join('') +
  '</dl></section>';

// A post can be a two-post thread: the first post, then a reply, split by this line.
const replyMarker = '--- reply ---';

function threadParts(body) {
  const parts = [[]];
  for (const line of String(body || '').split('\n')) {
    if (line.trim() === replyMarker) parts.push([]);
    else parts[parts.length - 1].push(line);
  }
  return parts.map((lines) => lines.join('\n').trim());
}

// Post 1 carries the first image, the last post the rest; posts in between
// carry none, so a link in them shows its preview.
function threadMedia(attachments, index, count) {
  if (index === 0) return attachments.slice(0, 1);
  if (index === count - 1) return attachments.slice(1);
  return [];
}

const postStyles = `<style>
.rr-thread-part {
  margin: 1rem 0;
  padding: 0.75rem;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.rr-thread-part h3 {
  margin: 0 0 0.5rem;
  font-size: 0.9rem;
}
.rr-thread-text {
  white-space: pre-wrap;
  font: inherit;
  margin: 0 0 0.5rem;
}
.rr-post-legend {
  margin: 1rem 0;
  padding: 0.75rem 1rem;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.rr-post-legend h3 {
  margin: 0 0 0.5rem;
  font-size: 0.86rem;
  color: var(--ink-2);
}
.rr-post-legend dl {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 0.5rem 1.25rem;
  margin: 0;
}
.rr-post-legend dt {
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--ink);
}
.rr-post-legend dd {
  margin: 0.15rem 0 0;
  font-size: 0.82rem;
  color: var(--ink-2);
}
.rr-post-grid {
  list-style: none;
  margin: 1.25rem 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(18.5rem, 100%), 1fr));
  gap: 1rem;
}
.rr-post-card {
  display: grid;
  align-content: start;
  gap: 0.7rem;
  padding: 0.9rem;
  border: 1px solid var(--line);
  border-radius: var(--ei-radius-md);
  background: var(--surface);
  cursor: pointer;
  transition: border-color 120ms ease;
}
.rr-post-card:hover,
.rr-post-card:has([aria-current="true"]) {
  border-color: var(--accent);
}
.rr-post-thumbs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.45rem;
}
.rr-post-thumbs[data-count="1"] {
  grid-template-columns: 1fr;
}
.rr-post-thumb {
  position: relative;
  display: block;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border-radius: var(--ei-radius-xs);
  border: 1px solid var(--line);
  background: var(--bg);
}
.rr-post-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: top center;
}
.rr-post-badge {
  position: absolute;
  right: 0.35rem;
  bottom: 0.35rem;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  font-size: 0.7rem;
  font-weight: 600;
  background: #181818d9;
  color: #f3f1ee;
  border: 1px solid #ffffff2e;
}
.rr-post-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.rr-post-title-link {
  font-weight: 600;
  text-decoration: none;
}
.rr-post-title-link:hover {
  text-decoration: underline;
}
.rr-post-pills {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.rr-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.15rem 0.55rem;
  border-radius: 99px;
  border: 1px solid var(--line);
  color: var(--ink-2);
  font-size: 0.76rem;
}
.rr-pill[data-posted="true"] {
  border-color: var(--accent);
  color: var(--accent);
}
.rr-post-verdict {
  font-weight: 600;
  line-height: 1.38;
  color: var(--ink);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.rr-post-excerpt {
  color: var(--ink-2);
  font-size: 0.88rem;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.rr-post-footer {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
  padding-top: 0.5rem;
  border-top: 1px solid var(--line);
  color: var(--ink-2);
  font-size: 0.8rem;
}
.rr-panel-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}
.rr-panel-head h2 {
  margin: 0;
}
.rr-panel-repo {
  color: var(--ink-2);
  font-size: 0.84rem;
  margin-bottom: 0.75rem;
}
.rr-copy-form {
  display: grid;
  gap: 0.6rem;
  margin: 1rem 0;
}
.rr-copy-form textarea {
  min-height: 11.5rem;
  line-height: 1.5;
}
.rr-media-list {
  list-style: none;
  margin: 0.75rem 0 0;
  padding: 0;
  display: grid;
  gap: 0.9rem;
}
.rr-media-item {
  display: grid;
  gap: 0.6rem;
  padding: 0.85rem;
  border: 1px solid var(--line);
  border-radius: var(--ei-radius-md);
  background: var(--bg);
}
.rr-media-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
}
.rr-media-frame {
  display: flex;
  justify-content: center;
  max-height: 24rem;
  overflow: hidden;
  border-radius: var(--ei-radius-xs);
  border: 1px solid var(--line);
  background: #0d1117;
}
.rr-media-frame img {
  display: block;
  max-width: 100%;
  max-height: 24rem;
  width: auto;
  height: auto;
  object-fit: contain;
}
.rr-btn-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  min-height: 44px;
  padding: 0.5rem 0.875rem;
  border-radius: var(--ei-radius-sm);
  border: 1px solid var(--ink-2);
  background: var(--surface);
  color: var(--ink) !important;
  text-decoration: none;
}
.rr-btn-link:hover {
  border-color: var(--accent);
}
.rr-source-links {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 1rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--line);
}
.rr-source-links a {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}
</style>`;

function mediaUrl(postId, mediaId) {
  return (
    '/admin/ready-room-media/' +
    encodeURIComponent(postId) +
    '/' +
    encodeURIComponent(mediaId)
  );
}

function storyRemainder(post) {
  const trimmed = String(post.body || '').trim();
  const verdict = String(post.verdict || '').trim();
  if (verdict && trimmed.startsWith(verdict)) {
    const rest = trimmed.slice(verdict.length).trim();
    if (rest) return rest;
  }
  const newline = trimmed.indexOf('\n');
  return newline === -1 ? trimmed : trimmed.slice(newline + 1).trim();
}

function attachmentCountLabel(attachments) {
  if (!attachments.length) return 'No attachments';
  const gifs = attachments.filter((a) => a.contentType === 'image/gif').length;
  const images = attachments.length - gifs;
  const parts = [];
  if (images > 0) parts.push(images + (images === 1 ? ' image' : ' images'));
  if (gifs > 0) parts.push(gifs + (gifs === 1 ? ' GIF' : ' GIFs'));
  return parts.join(', ');
}

function filterRecord(params) {
  const out = {};
  for (const key of ['q', 'finding', 'status']) {
    const val = (params.get(key) || '').trim();
    if (val) out[key] = val;
  }
  return out;
}

export async function readyRoomMedia(request, env, privateHeaders) {
  const url = new URL(request.url);
  const parts = url.pathname.slice('/admin/ready-room-media/'.length).split('/');
  if (parts.length !== 2) return new Response(null, { status: 404 });
  const postId = decodeURIComponent(parts[0]);
  const mediaId = decodeURIComponent(parts[1]);
  if (!idPattern.test(postId) || !mediaIdPattern.test(mediaId))
    return new Response(null, { status: 404 });
  if (!env.RR || !env.RR_FILES) return new Response(null, { status: 404 });

  const row = await env.RR.prepare(
    `SELECT content_type AS contentType, r2_key AS r2Key
     FROM operator_social_post_media
     WHERE post_id = ?1 AND media_id = ?2`,
  )
    .bind(postId, mediaId)
    .first();
  if (!row) return new Response(null, { status: 404 });

  const object = await env.RR_FILES.get(row.r2Key);
  if (!object) return new Response(null, { status: 404 });

  const ext = row.contentType === 'image/gif' ? 'gif' : 'png';
  const headers = new Headers({
    ...privateHeaders,
    'Cache-Control': 'private, max-age=3600',
    'Content-Type': row.contentType,
    'X-Content-Type-Options': 'nosniff',
  });
  if (url.searchParams.get('download') === '1') {
    headers.set(
      'Content-Disposition',
      `attachment; filename="${mediaId}.${ext}"`,
    );
  }
  return new Response(request.method === 'HEAD' ? null : object.body, {
    status: 200,
    headers,
  });
}

export async function socialPostsAction(form, env, page, fail) {
  if (!env.RR) return fail('Ready Room database is unavailable.', 503);
  const action = String(form.get('action') || '');
  const postId = String(form.get('id') || '').trim();
  if (!idPattern.test(postId)) return page(null, 400);

  const filters = {};
  for (const key of ['q', 'finding', 'statusFilter']) {
    const val = String(form.get(key) || '').trim();
    if (val) filters[key === 'statusFilter' ? 'status' : key] = val;
  }
  const now = new Date().toISOString();

  if (action === 'status') {
    const nextStatus = String(form.get('nextStatus') || '');
    if (!['ready', 'posted'].includes(nextStatus)) return page(null, 400);
    const res = await env.RR.prepare(
      'UPDATE operator_social_post SET status = ?1, updated_at = ?2 WHERE post_id = ?3',
    )
      .bind(nextStatus, now, postId)
      .run();
    if (!res?.meta?.changes) return fail('Social post was not found.', 404);
    return page(null, 303, {
      Location: link('ready-room', 'posts', { ...filters, id: postId }),
    });
  }

  if (action === 'save') {
    const body = String(form.get('body') || '').trim();
    if (!body || body.length > 4000)
      return fail('Post text must be between 1 and 4,000 characters.', 400);
    // The hook is the first line after the optional "⚓︎ LABEL" line.
    const hook = body
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('\u2693'));
    const verdict = (hook || body).slice(0, 300);
    const res = await env.RR.prepare(
      'UPDATE operator_social_post SET verdict = ?1, body = ?2, updated_at = ?3 WHERE post_id = ?4',
    )
      .bind(verdict, body, now, postId)
      .run();
    if (!res?.meta?.changes) return fail('Social post was not found.', 404);
    return page(null, 303, {
      Location: link('ready-room', 'posts', { ...filters, id: postId }),
    });
  }

  return page(null, 400);
}

export async function socialPostsView(request, env) {
  if (!env.RR) {
    return section(
      'ready-room',
      'posts',
      'Social posts',
      '<p>No Ready Room database is connected in this environment.</p>',
    );
  }
  const url = new URL(request.url);
  const p = url.searchParams;
  const q = (p.get('q') || '').trim().slice(0, 160);
  const finding = ['discrepancy', 'hidden_sequence', 'improvement'].includes(
    p.get('finding'),
  )
    ? p.get('finding')
    : '';
  const status = ['ready', 'posted'].includes(p.get('status'))
    ? p.get('status')
    : '';
  const selectedId = (p.get('id') || '').trim();
  const filters = filterRecord(
    new URLSearchParams({
      ...(q ? { q } : {}),
      ...(finding ? { finding } : {}),
      ...(status ? { status } : {}),
    }),
  );

  let postRows = [];
  let mediaRows = [];
  try {
    const [postsResult, mediaResult] = await env.RR.batch([
      env.RR.prepare(
        `SELECT post_id AS postId, skill_name AS skillName, skill_repo AS skillRepo,
           finding_kind AS findingKind, verdict, body, playbook_room_id AS playbookRoomId,
           source_url AS sourceUrl, status, position
         FROM operator_social_post
         ORDER BY position ASC, post_id ASC`,
      ),
      env.RR.prepare(
        `SELECT media_id AS mediaId, post_id AS postId, kind, label,
           alt_text AS altText, content_type AS contentType, width, height, position
         FROM operator_social_post_media
         ORDER BY post_id ASC, position ASC, media_id ASC`,
      ),
    ]);
    postRows = postsResult?.results || [];
    mediaRows = mediaResult?.results || [];
  } catch {
    return section(
      'ready-room',
      'posts',
      'Social posts',
      '<p>Social posts table is not initialized in this environment yet.</p>',
    );
  }

  const byPost = new Map();
  for (const row of mediaRows) {
    const list = byPost.get(row.postId) || [];
    list.push({
      ...row,
      url: mediaUrl(row.postId, row.mediaId),
    });
    byPost.set(row.postId, list);
  }

  const allPosts = postRows.map((post) => ({
    ...post,
    attachments: byPost.get(post.postId) || [],
  }));

  const needle = q.toLowerCase();
  const filtered = allPosts.filter((post) => {
    if (finding && post.findingKind !== finding) return false;
    if (status && post.status !== status) return false;
    if (!needle) return true;
    return [post.skillName, post.skillRepo, post.verdict, post.body].some((v) =>
      String(v || '')
        .toLowerCase()
        .includes(needle),
    );
  });

  const options = (values, current) =>
    values
      .map(
        ([v, l]) =>
          '<option value="' +
          e(v) +
          '"' +
          (v === current ? ' selected' : '') +
          '>' +
          e(l) +
          '</option>',
      )
      .join('');

  const readyCount = allPosts.filter((item) => item.status === 'ready').length;
  const postedCount = allPosts.length - readyCount;

  const summary = counts([
    ['Posts', allPosts.length],
    ['Ready', readyCount],
    ['Posted', postedCount],
  ]);

  const filterBar =
    '<form class="filterbar" method="get">' +
    '<input type="hidden" name="product" value="ready-room">' +
    '<input type="hidden" name="tab" value="posts">' +
    '<label>Search <input type="search" name="q" placeholder="Skill, repo, or text" value="' +
    e(q) +
    '"></label>' +
    '<label>Finding <span class="admin-select"><select name="finding">' +
    options(
      [
        ['', 'All findings'],
        ['discrepancy', 'Discrepancy'],
        ['hidden_sequence', 'Hidden sequence'],
        ['improvement', 'Improvement'],
      ],
      finding,
    ) +
    '</select></span></label>' +
    '<label>Status <span class="admin-select"><select name="status">' +
    options(
      [
        ['', 'All posts'],
        ['ready', 'Ready'],
        ['posted', 'Posted'],
      ],
      status,
    ) +
    '</select></span></label>' +
    '<button>Apply</button>' +
    '</form>';

  const selected = allPosts.find((item) => item.postId === selectedId);
  const rrOrigin =
    env.SITE_HOST === 'emergentinstruments.com'
      ? 'https://readyroom.dev'
      : 'https://staging.readyroom.dev';

  const hiddenFilterInputs =
    (q ? '<input type="hidden" name="q" value="' + e(q) + '">' : '') +
    (finding
      ? '<input type="hidden" name="finding" value="' + e(finding) + '">'
      : '') +
    (status
      ? '<input type="hidden" name="statusFilter" value="' + e(status) + '">'
      : '');

  let panel = '';
  if (selected) {
    const stillPng = selected.attachments.find(
      (item) => item.kind === 'diagram_still',
    );
    const mediaCard = (att) => {
        const isGif = att.contentType === 'image/gif';
        const ext = isGif ? 'gif' : 'png';
        const copySource = isGif && stillPng ? stillPng.url : att.url;
        const copyBtn =
          copySource && (!isGif || stillPng)
            ? '<button type="button" data-copy-image="' +
              e(copySource) +
              '">' +
              (isGif ? 'Copy still frame' : 'Copy image') +
              '</button>'
            : '';
        return (
          '<li class="rr-media-item">' +
          '<div class="rr-media-head"><strong>' +
          e(att.label) +
          '</strong><span class="muted">' +
          e(att.width + ' × ' + att.height) +
          '</span></div>' +
          '<div class="rr-media-frame"><img src="' +
          e(att.url) +
          '" alt="' +
          e(att.altText) +
          '"></div>' +
          '<div class="card-actions">' +
          copyBtn +
          '<a class="rr-btn-link" href="' +
          e(att.url + '?download=1') +
          '" download="' +
          e(att.mediaId + '.' + ext) +
          '">' +
          (isGif ? 'Download GIF' : 'Download PNG') +
          '</a>' +
          '<span role="status" class="muted" data-media-status></span>' +
          '</div>' +
          '</li>'
        );
      };
    const mediaList = (items) =>
      items.length
        ? '<ul class="rr-media-list">' + items.map(mediaCard).join('') + '</ul>'
        : '';

    const parts = threadParts(selected.body);
    const threadHtml =
      parts.length > 1
        ? parts
            .map((text, index) => [
              index === 0 ? 'Post 1' : 'Post ' + (index + 1) + ' (reply)',
              text,
              threadMedia(selected.attachments, index, parts.length),
            ])
            .map(
              ([title, text, items]) =>
                '<section class="rr-thread-part"><h3>' +
                e(title) +
                ' <span class="muted">' +
                e(text.length + ' characters · ' + items.length + (items.length === 1 ? ' image' : ' images')) +
                '</span></h3>' +
                '<pre class="rr-thread-text">' +
                e(text) +
                '</pre>' +
                '<div class="card-actions"><button type="button" data-copy-text="' +
                e(text) +
                '">Copy ' +
                e(title.toLowerCase()) +
                ' text</button><span role="status" class="muted" data-media-status></span></div>' +
                mediaList(items) +
                '</section>',
            )
            .join('')
        : '<section><h3>Attachments (' +
          selected.attachments.length +
          ')</h3>' +
          (selected.attachments.length
            ? mediaList(selected.attachments)
            : '<p class="muted">No visual attachments stored for this post.</p>') +
          '</section>';

    const externalIcon = arrow('external');
    const sourceLinks =
      selected.playbookRoomId || selected.sourceUrl
        ? '<div class="rr-source-links">' +
          (selected.playbookRoomId
            ? '<a href="' +
              e(rrOrigin + '/room/' + encodeURIComponent(selected.playbookRoomId)) +
              '" target="_blank" rel="noreferrer">Open playbook ' +
              externalIcon +
              '</a>'
            : '') +
          (selected.sourceUrl
            ? '<a href="' +
              e(selected.sourceUrl) +
              '" target="_blank" rel="noreferrer">Open source file ' +
              externalIcon +
              '</a>'
            : '') +
          '</div>'
        : '';

    panel =
      '<aside aria-labelledby="record-name">' +
      '<div class="rr-panel-head">' +
      '<h2 id="record-name" tabindex="-1">' +
      e(selected.skillName) +
      '</h2>' +
      '<a href="' +
      e(link('ready-room', 'posts', filters)) +
      '" data-close-outreach>Close</a>' +
      '</div>' +
      '<p class="rr-panel-repo">' +
      e(selected.skillRepo) +
      '</p>' +
      '<div class="rr-post-pills">' +
      '<span class="rr-pill">' +
      e(findingLabels[selected.findingKind] || selected.findingKind) +
      '</span>' +
      '<span class="rr-pill" data-posted="' +
      (selected.status === 'posted' ? 'true' : 'false') +
      '">' +
      (selected.status === 'posted' ? 'Posted' : 'Ready') +
      '</span>' +
      '</div>' +
      '<form class="rr-copy-form" method="post" action="/admin/ready-room-action">' +
      '<input type="hidden" name="tab" value="posts">' +
      '<input type="hidden" name="action" value="save">' +
      '<input type="hidden" name="id" value="' +
      e(selected.postId) +
      '">' +
      hiddenFilterInputs +
      '<label for="rr-post-body">Post text (' +
      selected.body.length +
      ' characters)</label>' +
      '<textarea id="rr-post-body" name="body" rows="10">' +
      e(selected.body) +
      '</textarea>' +
      '<div class="card-actions">' +
      '<button type="button" class="submit" data-copy-draft>Copy post text</button>' +
      '<button type="submit">Save text</button>' +
      '<span role="status" class="muted" data-copy-status></span>' +
      '</div>' +
      '</form>' +
      '<form method="post" action="/admin/ready-room-action">' +
      '<input type="hidden" name="tab" value="posts">' +
      '<input type="hidden" name="action" value="status">' +
      '<input type="hidden" name="id" value="' +
      e(selected.postId) +
      '">' +
      '<input type="hidden" name="nextStatus" value="' +
      (selected.status === 'posted' ? 'ready' : 'posted') +
      '">' +
      hiddenFilterInputs +
      '<button type="submit">' +
      (selected.status === 'posted' ? 'Mark as ready' : 'Mark as posted') +
      '</button>' +
      '</form>' +
      threadHtml +
      sourceLinks +
      '</aside>';
  }

  const cardsHtml =
    filtered.length === 0
      ? '<p>' +
        (allPosts.length === 0
          ? 'No prepped social posts yet.'
          : 'No posts match these filters.') +
        '</p>'
      : '<ul class="rr-post-grid" aria-label="Prepped social posts">' +
        filtered
          .map((post) => {
            const previews = post.attachments.slice(0, 2);
            const isCurrent = post.postId === selected?.postId;
            const thumbs = previews.length
              ? '<div class="rr-post-thumbs" data-count="' +
                previews.length +
                '">' +
                previews
                  .map(
                    (att) =>
                      '<span class="rr-post-thumb">' +
                      '<img src="' +
                      e(att.url) +
                      '" alt="' +
                      e(att.altText) +
                      '" loading="lazy">' +
                      (att.contentType === 'image/gif'
                        ? '<span class="rr-post-badge">GIF</span>'
                        : '') +
                      '</span>',
                  )
                  .join('') +
                '</div>'
              : '';
            return (
              '<li class="rr-post-card" data-detail-row>' +
              thumbs +
              '<div class="rr-post-meta">' +
              '<a class="rr-post-title-link" href="' +
              e(link('ready-room', 'posts', { ...filters, id: post.postId })) +
              '#outreach-panel" data-open-detail' +
              (isCurrent ? ' aria-current="true"' : '') +
              '>' +
              e(post.skillName) +
              '</a>' +
              '<span class="rr-post-pills">' +
              '<span class="rr-pill">' +
              e(findingLabels[post.findingKind] || post.findingKind) +
              '</span>' +
              (post.status === 'posted'
                ? '<span class="rr-pill" data-posted="true">Posted</span>'
                : '') +
              '</span>' +
              '</div>' +
              '<strong class="rr-post-verdict">' +
              e(post.verdict) +
              '</strong>' +
              '<p class="rr-post-excerpt">' +
              e(storyRemainder(post)) +
              '</p>' +
              '<div class="rr-post-footer">' +
              '<span>' +
              e(post.skillRepo) +
              '</span>' +
              '<span>' +
              e(attachmentCountLabel(post.attachments)) +
              '</span>' +
              '</div>' +
              '</li>'
            );
          })
          .join('') +
        '</ul>';

  const countLine =
    '<p class="outreach-count">' +
    (filtered.length === allPosts.length
      ? allPosts.length + (allPosts.length === 1 ? ' post' : ' posts')
      : filtered.length + ' of ' + allPosts.length + ' posts') +
    '</p>';

  return section(
    'ready-room',
    'posts',
    'Social posts',
    postStyles +
      summary +
      filterBar +
      postLegend +
      countLine +
      recordPanel(panel) +
      cardsHtml,
  );
}
