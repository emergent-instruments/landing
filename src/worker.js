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

export default {
  async fetch(request, env) {
    const legacy = onProductDomain(request,env);
    if (legacy) return legacy;
    const url = new URL(request.url);
    const adminPath = ADMIN_PATHS.has(url.pathname) || url.pathname.startsWith('/admin/tools/') || url.pathname.startsWith('/admin/research/') || url.pathname === '/admin/ready-room-action';
    const audience = proposals.get(url.pathname);
    const own =
      audience || adminPath || OWN.has(url.pathname) || url.pathname.startsWith('/_site/');
    if (!own) return env.APP.fetch(request);

    const production = env.SITE_HOST === 'emergentinstruments.com';

    // Route the public root homepage directly to Ready Room in a single hop,
    // while keeping /admin, unlisted /mueller pages, MCP/OAuth, and APP intact.
    if (url.pathname === '/') {
      if (request.method !== 'GET' && request.method !== 'HEAD')
        return new Response('Method not allowed', {
          status: 405,
          headers: { Allow: 'GET, HEAD' },
        });
      const target = new URL('https://runreadyroom.com/');
      target.search = url.search;
      const headers = new Headers({
        Location: target.href,
        'Cache-Control': 'no-cache',
      });
      if (!production) headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(null, { status: 302, headers });
    }

    // www and the .org domain show non-root owned paths at the one address.
    if (url.hostname !== env.SITE_HOST) {
      url.protocol = 'https:';
      url.host = env.SITE_HOST;
      return Response.redirect(url.href, 301);
    }
    if (adminPath) return admin(request, env);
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
