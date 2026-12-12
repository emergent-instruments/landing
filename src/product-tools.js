import { personaWorkbench } from './persona-library.js';
import { workbenchTypography } from './admin-typography.js';
import { brandHead, workbenchCorners } from './admin-brand.js';
import { escape as e } from './dashboard.js';

export const coViews = [
  'overview',
  'runs',
  'personas',
  'artifacts',
  'outreach',
  'inquiries',
];
export const bjViews = ['activation', 'waitlist'];
export function hasTool(product, view) {
  return (
    (product === 'coevolent' && coViews.includes(view)) ||
    (product === 'blobjot' && bjViews.includes(view))
  );
}
export function toolFrame(product, view, url) {
  const src = '/admin/tools/' + product + '/view/' + view + url.search;
  return (
    '<iframe class="tool-frame" title="' +
    e(product + ' ' + view) +
    '" src="' +
    e(src) +
    '"></iframe>'
  );
}
const documentPolicy =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self'; img-src 'self' data: blob: https://avatars.githubusercontent.com; frame-src 'self' blob:; frame-ancestors 'self'; base-uri 'none'; form-action 'self'";
const theme = `
${workbenchCorners}
.admin-content {--wb-r-sm:var(--ei-radius-sm);--wb-r-md:var(--ei-radius-lg)}
.admin-content :is(.dd-field,.wb-search-input,select,textarea,input:not([type=checkbox],[type=radio],[type=hidden])) {border-radius:var(--ei-radius-sm)}
.wb-table {border-radius:var(--ei-radius-md)}

html {color-scheme:light} html:not([data-theme="light"]) {color-scheme:dark} body {margin:0}
.admin-shell {display:block!important; min-height:0!important}.admin-main{margin:0!important;width:100%!important}
.admin-shell .admin-topbar-meta .pill,.product-layout>.product-header {display:none}
:root,.admin-shell,.product-layout{--bg:#edeae7;--surface:#f7f5f3;--ink:#303030;--accent:#8f5b41;--link:#8f5b41;--border:#d9d4cf}
:root:not([data-theme="light"]),:root:not([data-theme="light"]) :is(.admin-shell,.product-layout){--bg:#303030;--surface:#383736;--ink:#edeae7;--accent:#e6af8b;--link:#e6af8b;--border:#5a5754}
:root[data-admin-theme="dark"] {
  --surface-subtle:#454443; --ink-muted:#c4c0bc; --border-strong:#77716d;
  --accent-hover:#f2c5a7; --accent-soft:#483c35; --accent-line:#886e5d;
}
body,.admin-main,.admin-shell {background:var(--bg);color:var(--ink)}
#product-tool .wb-split.has-panel {grid-template-columns:minmax(0,1fr)}
/* The host column supplies the outer gutter in both embedded clients. */
#product-tool .page {max-width:none;margin-inline:0;padding:8px 0 40px}
#product-tool .admin-topbar {padding-inline:0;background:var(--bg)}
#product-tool .admin-content {padding-inline:0;min-width:0}
#product-tool .pill:has(code) {max-width:100%;min-width:0;white-space:normal;flex-wrap:wrap}
#product-tool .pill code {min-width:0;max-width:100%;overflow-wrap:anywhere;white-space:normal}

`;
const bjPaths = [
  ['GET', /^session$/],
  ['GET', /^operator\/(activation|orgs|waitlist)$/],
  ['POST', /^operator\/waitlist\/[\w-]+\/activate$/],
  ['POST', /^operator\/orgs\/[\w-]+\/complimentary$/],
];
export async function productTool(request, env, user, token) {
  const url = new URL(request.url);
  const [, product, kind, name] =
    url.pathname.match(
      /^\/admin\/tools\/(coevolent|blobjot)\/(api|view|asset)\/(.+)$/,
    ) || [];
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
    'Referrer-Policy': 'same-origin',
  };
  const missing = () => new Response(null, { status: 404, headers });
  if (!product || !user?.isOperator) return missing();
  if (
    !['GET', 'HEAD'].includes(request.method) &&
    request.headers.get('Origin') !== url.origin
  )
    return new Response(null, { status: 403, headers });
  const prefix = '/admin/tools/' + product;
  if (kind === 'view' && request.method === 'GET' && hasTool(product, name)) {
    const html =
      '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      brandHead +
      '<title>' +
      e(product + ' ' + name) +
      '</title><link rel="stylesheet" href="' +
      prefix +
      '/asset/client.css"><style>' +
      theme +
      workbenchTypography +
      '</style><script defer src="/_site/admin-rows.js"></script></head><body><div id="product-tool" data-view="' +
      name +
      '"></div><script defer src="' +
      prefix +
      '/asset/client.js"></script></body></html>';
    return new Response(html, {
      headers: {
        ...headers,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': documentPolicy,
      },
    });
  }
  if (
    kind === 'asset' &&
    request.method === 'GET' &&
    ['client.js', 'client.css'].includes(name)
  )
    return new Response(env.toolAssets[product][name], {
      headers: {
        ...headers,
        'Content-Type': name.endsWith('js') ? 'text/javascript' : 'text/css',
      },
    });
  if (kind !== 'api') return missing();
  let result;
  if (product === 'blobjot') {
    if (
      !bjPaths.some(
        ([method, path]) => method === request.method && path.test(name),
      )
    )
      return missing();
    const origin =
      env.SITE_HOST === 'emergentinstruments.com'
        ? 'https://blobjot.com'
        : 'https://staging.blobjot.com';
    result = await env.APP.fetch(
      new Request(origin + '/api/' + name, {
        method: request.method,
        headers: {
          Cookie: 'ei_session=' + token,
          Origin: origin,
          'Content-Type': 'application/json',
        },
        body: request.body,
        duplex: 'half',
        redirect: 'manual',
      }),
    );
  } else if (request.method === 'GET' && /^personas(?:\/[^/]+)?$/.test(name)) {
    result = await personaWorkbench(env.CO, decodeURIComponent(name.split('/')[1] || ''),
      url.searchParams.get('context'), Number(url.searchParams.get('offset') || 0));
  } else {
    if (!env.CO || !env.CO_FILES)
      return new Response('Coevolent data unavailable', {
        status: 503,
        headers,
      });
    const downstream = new Request(
      'https://internal.invalid/' + name + url.search,
      {
        method: request.method,
        headers: {
          'Content-Type':
            request.headers.get('content-type') || 'application/json',
        },
        body: request.body,
        duplex: 'half',
      },
    );
    result = await env.coAdmin.fetch(downstream, {
      DB: env.CO,
      ARTIFACTS: env.CO_FILES,
      APP_ENV:
        env.SITE_HOST === 'emergentinstruments.com' ? 'production' : 'staging',
      SITE_ORIGIN: 'https://coevolent.com',
      operator: {
        email: user.email,
        sub: user.accountId,
        authMode: 'ei_workspace',
      },
    });
  }
  const output = new Headers(result.headers);
  output.delete('Set-Cookie');
  for (const [key, value] of Object.entries(headers)) output.set(key, value);
  output.set(
    'Content-Security-Policy',
    "sandbox; default-src 'none'; frame-ancestors 'self'",
  );
  return new Response(result.body, { status: result.status, headers: output });
}
