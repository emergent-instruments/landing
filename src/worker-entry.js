import { WorkerEntrypoint } from 'cloudflare:workers';
export class SimulationKeyAccess extends WorkerEntrypoint {
  async active(accountId) {
    return Boolean(await this.env.BJ.prepare('SELECT 1 FROM ei_account WHERE account_id=? AND ei_admin=1').bind(accountId).first());
  }
}
import { workbenchOAuth } from './agent/oauth.js';
import rrProspects from '../.admin-data/rr-prospects.js';
import coAdmin from '../.admin-data/coevolent-admin.js';
import coevolentjs from '../.admin-data/coevolent-client.js.txt';
import coevolentcss from '../.admin-data/coevolent-client.css.txt';
import blobjotjs from '../.admin-data/blobjot-client.js.txt';
import blobjotcss from '../.admin-data/blobjot-client.css.txt';
import readyRoomOperator from '../.admin-data/ready-room-operator.js';
import worker from './worker.js';
import campaigns from '../.admin-data/research.js';
import prospects from '../.admin-data/blobjot-prospects.js';
import view from './outreach/view.txt';
import script from './outreach/research.js.txt';
import styles from './outreach/research.css.txt';

const toolAssets = {
  coevolent: { 'client.js': coevolentjs, 'client.css': coevolentcss },
  blobjot: { 'client.js': blobjotjs, 'client.css': blobjotcss },
};
const research = new Map([
  ...campaigns,
  ['view.txt', view],
  ['research.js', script],
  ['research.css', styles],
]);
export default {
  async fetch(request, env, ctx) {
    const bindings = {
      ...env,
      research,
      prospects,
      rrProspects,
      readyRoomOperator,
      coAdmin,
      toolAssets,
    };
    const url = new URL(request.url);
    if (url.hostname === 'site-staging.emergentinstruments.com' &&
        env.SITE_HOST === 'staging.emergentinstruments.com') {
      url.hostname = env.SITE_HOST;
      return Response.redirect(url.href, 308);
    }
    const agentRoute =
      url.pathname === '/mcp/workbench' ||
      url.pathname.startsWith('/oauth/workbench/') ||
      url.pathname ===
        '/.well-known/oauth-authorization-server/oauth/workbench' ||
      url.pathname === '/.well-known/oauth-protected-resource/mcp/workbench' ||
      ['/admin/agent-revoke', '/admin/agent-consent'].includes(url.pathname) ||
      (['/admin', '/admin/'].includes(url.pathname) &&
        (url.searchParams.has('agent_authorize') ||
          url.searchParams.get('tab') === 'admins'));
    if (!agentRoute) return worker.fetch(request, bindings, ctx);
    const oauth = workbenchOAuth(bindings);
    return (
      (await oauth.route(request, ctx)) ||
      worker.fetch(request, { ...bindings, oauth }, ctx)
    );
  },
};
