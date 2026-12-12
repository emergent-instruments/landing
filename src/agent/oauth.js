import {
  OAuthAuthorizationServer,
  OAuthResourceServer,
  AuthorizationError,
} from '@cloudflare/workers-oauth-provider';
import { escape as e, layout } from '../dashboard.js';
import { agentMcp } from './tools.js';

export const mcpPath = '/mcp/workbench';
const issuerPath = '/oauth/workbench';
const scope = 'workbench.edit';
const products = new Map([
  ['ei', 'Ei'],
  ['blobjot', 'Blobjot'],
  ['ready-room', 'Ready Room'],
  ['coevolent', 'Coevolent'],
]);
function grantedProducts(grant) {
  const ids = grant?.products ?? [grant?.product];
  if (!Array.isArray(ids) || !ids.length || ids.some(id => !products.has(id))) return [];
  return [...new Set(ids)];
}
const deny = () =>
  new Response('Invalid authorization request.', {
    status: 400,
    headers: { 'Cache-Control': 'no-store' },
  });
export function workbenchOAuth(env) {
  const origin = 'https://' + env.SITE_HOST,
    issuer = origin + issuerPath,
    resource = origin + mcpPath;
  const as = new OAuthAuthorizationServer({
    issuer,
    resources: [resource],
    defaultResource: resource,
    clientRegistrationEndpoint: issuer + '/register',
    scopesSupported: [scope, 'offline_access'],
    clientIdMetadataDocumentEnabled: true,
    accessTokenTTL: 3600,
    refreshTokenTTL: 30 * 86400,
    clientRegistrationTTL: 90 * 86400,
  });
  const api = as.getOAuthApi(env);
  const rs = new OAuthResourceServer({
    resourceMetadata: {
      resource,
      authorization_servers: [issuer],
      resource_name: 'Ei admin workbench',
    },
    requiredScopes: [scope],
    validateToken: () => async (audience, token) => {
      const verified = await as.validateToken(audience, token, env);
      const selected = grantedProducts(verified?.props);
      if (
        !verified ||
        !verified.scope.includes(scope) ||
        !selected.length
      )
        return null;
      const account = await env.BJ.prepare(
        'SELECT account_id,email FROM ei_account WHERE account_id=? AND ei_admin=1',
      )
        .bind(verified.props.accountId)
        .first();
      return account
        ? {
            ...verified,
            props: {
              products: selected,
              accountId: account.account_id,
              email: account.email,
            },
          }
        : null;
    },
    handler: {
      fetch: (request, bindings, ctx) => agentMcp(request, bindings, ctx.props),
    },
  });
  return {
    async route(request, ctx) {
      const url = new URL(request.url);
      if (url.origin !== origin) return null;
      if (url.pathname === issuerPath + '/authorize') {
        if (request.method !== 'GET') return deny();
        const target = new URL('/admin', origin);
        target.searchParams.set('agent_authorize', url.search);
        return Response.redirect(target, 303);
      }
      if (
        url.pathname.startsWith(issuerPath + '/') ||
        url.pathname === '/.well-known/oauth-authorization-server' + issuerPath
      )
        return as.fetch(request, env, ctx);
      if (
        url.pathname === mcpPath ||
        url.pathname === '/.well-known/oauth-protected-resource' + mcpPath
      ) {
        if (
          url.pathname === mcpPath &&
          request.headers.has('Origin') &&
          request.headers.get('Origin') !== origin
        )
          return new Response(null, { status: 403 });
        return rs.fetch(request, env, ctx);
      }
      return null;
    },
    async consent(request, user, query, page) {
      try {
        if (request.method === 'GET') {
          if (!query.startsWith('?') || query.length > 12000) return deny();
          const auth = await api.parseAuthRequest(
            new Request(issuer + '/authorize' + query),
          );
          if (!auth.codeChallenge || auth.codeChallengeMethod !== 'S256')
            return deny();
          const info = await api.describeConsent(auth);
          const tx = await api.beginConsent(auth);
          const body = `<section class="login"><h1>Connect an admin agent</h1>
            <p><strong>${e(info.clientName)}</strong> is requesting permission to read and edit workbench data as ${e(user.email)}.</p>
            <p>Callback destination: ${e(info.redirectHost)}${info.isLoopback ? ' (local application)' : ''}</p>
            <form method="post" action="/admin/agent-consent"><input type="hidden" name="handle" value="${e(tx.handle)}">
            <fieldset class="agent-products"><legend>Choose products</legend>${[...products].map(([id, name]) => `<label><input type="checkbox" name="product" value="${id}"> ${name}</label>`).join('')}</fieldset>
            <p>Allow the checked products, or grant access to all four. You can revoke this connection in the Admins tab of Ei.</p>
            <div class="card-actions"><button class="submit" name="decision" value="allow">Allow selected products</button> <button name="decision" value="allow-all">Allow all four products</button> <button name="decision" value="deny">Decline</button></div></form></section>`;
          const response = page(layout('Connect an admin agent', body));
          for (const [k, v] of tx.headers) response.headers.set(k, v);
          return response;
        }
        const form = await request.formData(),
          handle = String(form.get('handle') || ''),
          decision = form.get('decision');
        if (form.get('decision') === 'deny') {
          const result = await api.denyConsent(request, handle);
          return new Response(null, { status: 303, headers: result.headers });
        }
        if (!['allow', 'allow-all'].includes(decision)) return deny();
        const selected = decision === 'allow-all' ? [...products.keys()] : grantedProducts({ products: form.getAll('product') });
        if (!selected.length) return new Response('Select at least one product. Go back to choose products.', {status:400, headers:{'Cache-Control':'no-store'}});
        const consent = await api.approveConsent(request, handle);
        const info = await api.describeConsent(consent.request);
        const { redirectTo } = await api.completeAuthorization({
          request: consent.request,
          userId: encodeURIComponent(user.accountId),
          scope: [
            scope,
            ...(consent.request.scope.includes('offline_access')
              ? ['offline_access']
              : []),
          ],
          props: { accountId: user.accountId, products: selected },
          metadata: { name: info.clientName, products: selected },
          revokeExistingGrants: false,
        });
        consent.headers.set('Location', redirectTo);
        return new Response(null, { status: 303, headers: consent.headers });
      } catch (error) {
        if (error instanceof AuthorizationError && error.redirectTo)
          return Response.redirect(error.redirectTo, 303);
        return deny();
      }
    },
    async connections(user) {
      const uid = encodeURIComponent(user.accountId);
      const grants = [];
      let cursor;
      do {
        const result = await api.listUserGrants(uid, { cursor });
        grants.push(...result.items);
        cursor = result.cursor;
      } while (cursor);
      return `<section class="admin-card"><h2>Agent connections</h2>
        ${grants.length ? '<ul class="grant-list">' + grants.map((g) => `<li><span>${e(g.metadata?.name || g.clientId)} · ${e(grantedProducts(g.metadata).map(id => products.get(id)).join(', ') || 'Unknown products')}</span> <form method="post" action="/admin/agent-revoke"><input type="hidden" name="grant" value="${e(g.id)}"><button>Revoke connection</button></form></li>`).join('') + '</ul>' : '<p>No connected agents.</p>'}</section>`;
    },
    async revoke(request, user, page) {
      const grant = (await request.formData()).get('grant');
      if (typeof grant !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(grant))
        return deny();
      await api.revokeGrant(grant, encodeURIComponent(user.accountId));
      return page(null, 303, { Location: '/admin?product=ei&tab=admins' });
    },
  };
}
