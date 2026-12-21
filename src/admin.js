import { keyAction } from './simulation-keys.js';
import { saveSent } from './outreach-sent.js';
import {
  outreachScriptIntegrity,
  rowsScriptIntegrity,
  scrollScriptIntegrity,
  widthScriptIntegrity,
  themeScriptIntegrity,
} from './admin-brand.js';
import { productTool, hasTool } from './product-tools.js';
import { changeAdmin } from './workbench-admins.js';
import { workspace } from './workspace.js';
import { readyRoomAction } from './rr-operator.js';
import { readyRoomMedia } from './rr-social-posts.js';
import { layout, signIn } from './dashboard.js';
import { crudeDirectory, DIRECTORY_BASE } from './crude-directory.js';

const cookieName = '__Host-ei_operator';
const cookieOptions = '; Path=/; HttpOnly; Secure; SameSite=Strict';
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Content-Type': 'text/html; charset=utf-8',
  'X-Robots-Tag': 'noindex, nofollow',
  // Same-origin form navigations need their Origin header for the POST check.
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; script-src '" +
    themeScriptIntegrity + "' '" + widthScriptIntegrity +
    "' '" +
    scrollScriptIntegrity +
    "' '" +
    rowsScriptIntegrity + "' '" + outreachScriptIntegrity +
    "'",
};
function page(html, status = 200, extra = {}) {
  return new Response(html, {
    status,
    headers: { ...privateHeaders, ...extra },
  });
}
function redirect(cookie, location = '/admin') {
  return page(null, 303, { Location: location, 'Set-Cookie': cookie });
}
function auth(env, path, options) {
  const host =
    env.SITE_HOST === 'emergentinstruments.com'
      ? 'blobjot.com'
      : 'staging.blobjot.com';
  return env.APP.fetch(new Request('https://' + host + path, options));
}
async function session(env, value) {
  if (!value) return null;
  const response = await auth(env, '/api/session', {
    headers: { Cookie: 'ei_session=' + value },
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Session lookup failed');
  return response.json();
}
function dashboardDestination(path) {
  if (typeof path !== 'string') return '/admin';
  if (path === DIRECTORY_BASE || path === DIRECTORY_BASE + '/') return DIRECTORY_BASE;
  if (!path.startsWith('/admin?')) return '/admin';
  const params = new URLSearchParams(path.slice(7));
  return '/admin?' + params.toString();
}
async function login(request, env, path) {
  const form = await request.formData();
  const next = dashboardDestination(form.get('next'));
  const email = String(form.get('email') || '')
    .trim()
    .toLowerCase();
  if (!email || email.length > 254)
    return page(signIn('', 'Enter your admin email.', next), 400);
  const verify = path === '/admin/verify';
  const operator = await env.BJ.prepare(
    'SELECT 1 FROM ei_account WHERE email = ? COLLATE NOCASE AND ei_admin = 1',
  )
    .bind(email)
    .first();
  if (operator) {
    const response = await auth(
      env,
      verify ? '/auth/email/verify' : '/auth/email/code',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: String(form.get('code') || '') }),
      },
    );
    if (!verify && !response.ok)
      return page(signIn('', 'Email delivery failed. Try again.', next), 503);
    if (verify && response.ok) {
      const value = response.headers
        .getSetCookie()
        .find((item) => item.startsWith('ei_session='))
        ?.split(';')[0]
        .slice('ei_session='.length);
      if ((await session(env, value))?.isOperator === true)
        return redirect(cookieName + '=' + value + cookieOptions, next);
    }
  }
  return page(
    signIn(email, verify ? 'The code is invalid or expired.' : '', next),
    verify ? 403 : 200,
  );
}
export async function admin(request, env, ctx) {
  const { origin, pathname } = new URL(request.url);
  try {
    if (
      request.method === 'GET' &&
      ['/admin/code', '/admin/verify'].includes(pathname)
    )
      return page(null, 303, { Location: '/admin' });
    if (request.method === 'POST') {
      if (request.headers.get('Origin') !== origin) return page(null, 403);
      if (pathname === '/admin/logout') {
        const result = redirect(
          cookieName + '=' + cookieOptions + '; Max-Age=0',
        );
        result.headers.append(
          'Set-Cookie',
          '__Host-ei_rr_operator=' + cookieOptions + '; Max-Age=0',
        );
        return result;
      }
      if (['/admin/code', '/admin/verify'].includes(pathname))
        return await login(request, env, pathname);
    }
    const directory =
      pathname === DIRECTORY_BASE || pathname.startsWith(DIRECTORY_BASE + '/');
    const rrMedia = pathname.startsWith('/admin/ready-room-media/');
    const research = pathname.startsWith('/admin/research/');
    const access = pathname === '/admin/access';
    const sent = pathname === '/admin/outreach-sent';
    const agentAction=['/admin/agent-consent','/admin/agent-revoke'].includes(pathname);
    const keyRegistration = pathname === "/admin/simulation-key";
    const action = keyRegistration || agentAction || sent || access || pathname === '/admin/ready-room-action';
    const tool = pathname.startsWith('/admin/tools/');
    if (
      !directory &&
      !rrMedia &&
      !tool &&
      !research &&
      !action &&
      !['/admin', '/admin/'].includes(pathname)
    )
      return page(null, 404);
    if (
      !directory &&
      !tool &&
      (action
        ? request.method !== 'POST'
        : request.method !== 'GET' && request.method !== 'HEAD')
    )
      return page(null, 405, { Allow: action ? 'POST' : 'GET, HEAD' });
    const token = request.headers
      .get('Cookie')
      ?.match(/(?:^|;\s*)__Host-ei_operator=([^;]+)/)?.[1];
    const user = await session(env, token);
    if (user?.isOperator !== true) {
      if (directory) {
        const sub = pathname.slice(DIRECTORY_BASE.length) || '/';
        if (sub.startsWith('/api/')) {
          return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: {
              'Cache-Control': 'private, no-store',
              'Content-Type': 'application/json; charset=utf-8',
              'X-Robots-Tag': 'noindex, nofollow, noarchive',
              'Referrer-Policy': 'same-origin',
            },
          });
        }
        if (sub !== '/' && sub !== '/index.html') {
          return new Response(null, {
            status: 401,
            headers: {
              'Cache-Control': 'private, no-store',
              'X-Robots-Tag': 'noindex, nofollow, noarchive',
              'Referrer-Policy': 'same-origin',
            },
          });
        }
        return page(
          request.method === 'HEAD' ? null : signIn('', '', DIRECTORY_BASE),
          401,
          { 'X-Robots-Tag': 'noindex, nofollow, noarchive' },
        );
      }
      return page(
        request.method === 'HEAD'
          ? null
          : signIn(
              '',
              '',
              dashboardDestination(pathname + new URL(request.url).search),
            ),
        401,
      );
    }
    if (directory) return await crudeDirectory(request, env, ctx);
    if (rrMedia) return await readyRoomMedia(request, env, privateHeaders);
    if (pathname==='/admin/agent-revoke')return await env.oauth.revoke(request,user,page);
    const authorizeQuery=new URL(request.url).searchParams.get('agent_authorize');
    if(pathname==='/admin/agent-consent'||(pathname==='/admin' && request.method==='GET' && authorizeQuery))return await env.oauth.consent(request,user,authorizeQuery,page);
    const personaUrl = new URL(request.url);
    if ((['/admin','/admin/'].includes(pathname) && personaUrl.searchParams.get('product') === 'ei' && personaUrl.searchParams.get('tab') === 'personas')) {
      personaUrl.pathname = '/admin';
      personaUrl.searchParams.set('product','coevolent');
      personaUrl.searchParams.set('tab','personas');
      return page(null,302,{Location:personaUrl.pathname + personaUrl.search});
    }
    if (keyRegistration) return await keyAction(request,env,user,page);
    if (tool) return await productTool(request, env, user, token);
    if (sent) return await saveSent(request, env, user, page);
    if (access) return await changeAdmin(request, env.BJ, user, page);
    if (action) return await readyRoomAction(request, env, user, page);
    if (research) {
      const name = pathname.slice('/admin/research/'.length);
      if (
        !/^(?:research\.js|austin-(?:top-100|runners-up|ruled-out)\.csv|room-build-priorities\.csv|outreach\.json|outreach\/preview-images\/ATX-\d+-[a-f0-9]+\.png)$/.test(
          name,
        )
      )
        return page(null, 404);
      const resource = env.research.get(name);
      if (resource === undefined) return page(null, 404);
      const mime = {
        js: 'text/javascript',
        csv: 'text/csv',
        json: 'application/json',
        png: 'image/png',
      };
      return new Response(request.method === 'HEAD' ? null : resource, {
        headers: {
          ...privateHeaders,
          'Content-Type': mime[name.split('.').pop()],
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    if (request.method === 'HEAD') return page(null);
    const html = await workspace(request, env, user);
    if (html === null) return page(null, 404);
    const params = new URL(request.url).searchParams;
    if (hasTool(params.get('product'), params.get('tab') || 'overview'))
      return page(html, 200, {
        'Content-Security-Policy':
          privateHeaders['Content-Security-Policy'] + "; frame-src 'self'",
      });
    return page(
      html,
      200,
      params.get('product') === 'ready-room' && params.get('tab') === 'outreach'
        ? {
            'Content-Security-Policy':
              privateHeaders['Content-Security-Policy'] +
              ' ' +
              origin +
              '/admin/research/research.js',
          }
        : {},
    );
  } catch {
    return page(
      layout(
        'Admin unavailable',
        '<h1>Admin unavailable</h1><p><a href="/admin">Try again</a></p>',
      ),
      503,
    );
  }
}
