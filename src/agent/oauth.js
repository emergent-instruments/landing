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
      if (
        !verified ||
        !verified.scope.includes(scope) ||
        !products.has(verified.props?.product)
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
              product: verified.props.product,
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
            <label>Product access<select name="product">${[...products].map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>
            <p>You can revoke this connection under Ei → Admins.</p>
            <button name="decision" value="allow">Allow access</button> <button name="decision" value="deny">Decline</button></form></section>`;
          const response = page(layout('Connect an admin agent', body));
          for (const [k, v] of tx.headers) response.headers.set(k, v);
          return response;
        }
        const form = await request.formData(),
          handle = String(form.get('handle') || ''),
          product = form.get('product');
        if (form.get('decision') === 'deny') {
          const result = await api.denyConsent(request, handle);
          return new Response(null, { status: 303, headers: result.headers });
        }
        if (form.get('decision') !== 'allow' || !products.has(product))
          return deny();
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
          props: { accountId: user.accountId, product },
          metadata: { name: info.clientName, product },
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
      return `<section><h2>Agent connections</h2><p>Add this MCP server to your agent and sign in with OAuth.</p><code>${resource}</code>
        ${grants.length ? '<ul>' + grants.map((g) => `<li>${e(g.metadata?.name || g.clientId)} · ${e(products.get(g.metadata?.product) || 'Workbench')} <form method="post" action="/admin/agent-revoke"><input type="hidden" name="grant" value="${e(g.id)}"><button>Revoke connection</button></form></li>`).join('') + '</ul>' : '<p>No connected agents.</p>'}</section>`;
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
