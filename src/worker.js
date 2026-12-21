import {onProductDomain} from './admin-redirects.js';
/**
 * emergentinstruments.com: the parent brand's page.
 *
 * Until 2026-12 this host served the product now called Blobjot. The page
 * owns only the addresses below; every other request goes, unchanged, to the
 * Blobjot Worker through the APP service binding. That Worker redirects old
 * links to blobjot.com and keeps serving what callers configured before the
 * rename (OAuth discovery and token renewal for connected apps, sign-in
 * callbacks, Stripe's webhook, the demo's agent address): see
 * app/src/shared/hosts.ts and KEEP_ON_OLD_HOST in app/src/worker/api.ts.
 */
import { proposals, proposalPage } from './mueller.js';
import { admin } from './admin.js';
import { DIRECTORY_BASE } from './crude-directory.js';

const ADMIN_PATHS = new Set([
  '/admin',
  '/admin/',
  '/admin/code',
  '/admin/verify',
  '/admin/logout',
  '/admin/access',
  '/admin/simulation-key',
  '/admin/agent-consent',
  '/admin/agent-revoke',
  '/admin/outreach-sent',
]);
const OWN = new Set([
  '/',
  '/favicon.ico',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/og-image.png',
  '/robots.txt',
  '/sitemap.xml',
]);

// Nomorum lives at nomorum.org; its files sit under public/nomorum/.
// nomorum.com, the www hosts and the old emergentinstruments.com/nomorum
// address all redirect there. Staging keeps serving /nomorum/ for checks.
const NOMORUM_HOST = 'nomorum.org';
const NOMORUM_ALIASES = new Set(['www.nomorum.org', 'nomorum.com', 'www.nomorum.com']);

function nomorumRedirect(request, env) {
  const url = new URL(request.url);
  let path = null;
  if (NOMORUM_ALIASES.has(url.hostname)) path = url.pathname;
  else if (
    env.SITE_HOST === 'emergentinstruments.com' &&
    (url.pathname === '/nomorum' || url.pathname.startsWith('/nomorum/'))
  )
    path = url.pathname.slice('/nomorum'.length) || '/';
  if (path === null) return null;
  return Response.redirect('https://' + NOMORUM_HOST + path + url.search, 301);
}

async function nomorumPage(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  const url = new URL(request.url);
  const inner = new URL(request.url);
  inner.pathname = '/nomorum' + url.pathname;
  const asset = await env.ASSETS.fetch(new Request(inner, request));
  const headers = new Headers(asset.headers);
  const location = headers.get('Location');
  if (location) {
    const to = new URL(location, inner);
    if (to.pathname.startsWith('/nomorum/')) {
      to.pathname = to.pathname.slice('/nomorum'.length);
      to.host = NOMORUM_HOST;
      to.protocol = 'https:';
      headers.set('Location', to.href);
    }
  }
  return new Response(asset.body, { status: asset.status, headers });
}

export default {
  async fetch(request, env, ctx) {
    const moved = nomorumRedirect(request, env);
    if (moved) return moved;
    if (new URL(request.url).hostname === NOMORUM_HOST) return nomorumPage(request, env);
    const legacy = onProductDomain(request,env);
    if (legacy) return legacy;
    const url = new URL(request.url);
    // Private directory static assets are only served via the authenticated admin handler.
    if (url.pathname === '/_crude-directory' || url.pathname.startsWith('/_crude-directory/')) {
      return new Response('Not found', {
        status: 404,
        headers: {
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow, noarchive',
        },
      });
    }
    const adminPath =
      ADMIN_PATHS.has(url.pathname) ||
      url.pathname === DIRECTORY_BASE ||
      url.pathname.startsWith(DIRECTORY_BASE + '/') ||
      url.pathname.startsWith('/admin/tools/') ||
      url.pathname.startsWith('/admin/research/') ||
      url.pathname.startsWith('/admin/ready-room-media/') ||
      url.pathname === '/admin/ready-room-action';
    const audience = proposals.get(url.pathname);
    // Nomorum pages: /nomorum/ and /nomorum/emissions/ (static, under public/nomorum).
    const nomorum = url.pathname === '/nomorum' || url.pathname.startsWith('/nomorum/');
    const own =
      audience || adminPath || nomorum || OWN.has(url.pathname) || url.pathname.startsWith('/_site/');
    if (!own) return env.APP.fetch(request);

    const production = env.SITE_HOST === 'emergentinstruments.com';

    // www and the .org domain show owned paths at the one canonical address.
    if (url.hostname !== env.SITE_HOST) {
      url.protocol = 'https:';
      url.host = env.SITE_HOST;
      return Response.redirect(url.href, 301);
    }
    if (adminPath) return admin(request, env, ctx);
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response('Method not allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      });

    if (audience) return new Response(request.method === 'HEAD' ? null : proposalPage(audience), {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow, noarchive',
      },
    });
    if (url.pathname === '/robots.txt')
      return new Response(
        production
          ? 'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /mueller\n'
          : 'User-agent: *\nDisallow: /\n',
        { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
      );

    const asset = await env.ASSETS.fetch(request);
    const headers = new Headers(asset.headers);
    if (url.pathname.startsWith('/_site/fonts/'))
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    if (!production) headers.set('X-Robots-Tag', 'noindex, nofollow');
    return new Response(asset.body, { status: asset.status, headers });
  },
};
