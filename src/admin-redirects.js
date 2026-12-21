const products = new Map([
  ['readyroom.dev', 'ready-room'],
  ['runreadyroom.com', 'ready-room'],
  ['staging.readyroom.dev', 'ready-room'],
  ['blobjot.com', 'blobjot'],
  ['staging.blobjot.com', 'blobjot'],
  ['coevolent.com', 'coevolent'],
  ['www.coevolent.com', 'coevolent'],
]);
const coTabs = new Set([
  'overview',
  'runs',
  'artifacts',
  'personas',
  'inquiries',
  'outreach',
]);
export function onProductDomain(request, env) {
  const url = new URL(request.url),
    product = products.get(url.hostname);
  if (!product) return null;
  const path = url.pathname.replace(/\/$/, '');
  let tab;
  if (product === 'ready-room') {
    if (path === '/admin') {
      const requested = url.searchParams.get('tab');
      tab = ['overview', 'onboarding', 'posts', 'outreach'].includes(requested)
        ? requested
        : 'users';
    }
    if (path === '/operator/waitlist') tab = 'waitlist';
  } else if (product === 'blobjot') {
    if (['/operator', '/operator/activation'].includes(path))
      tab = 'activation';
    if (['/operator/users', '/operator/waitlist'].includes(path))
      tab = 'waitlist';
  } else {
    const section =
      path === '/admin' ? 'overview' : path.match(/^\/admin\/([^/]+)$/)?.[1];
    if (coTabs.has(section)) tab = section;
    if (section === 'panels') tab = 'personas';
  }
  if (!tab) return fetch(request);
  if (!['GET', 'HEAD'].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  const destination = new URL('/admin', 'https://' + env.SITE_HOST);
  destination.searchParams.set('product', product);
  destination.searchParams.set('tab', tab);
  for (const key of [
    'id',
    'version',
    'q',
    'access',
    'page',
    'sort',
    'finding',
    'status',
  ]) {
    if (url.searchParams.has(key))
      destination.searchParams.set(key, url.searchParams.get(key));
  }
  return new Response(null, {
    status: 302,
    headers: { Location: destination.href, 'Cache-Control': 'no-store' },
  });
}
