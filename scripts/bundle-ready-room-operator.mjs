// Compile the shared domain handlers into the Ei Worker, alongside its admin UI.
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { homedir } from 'node:os';
const app = resolve(
  process.env.RR_APP_SOURCE || join(homedir(), 'swabbie/readyroom/app'),
);
const require = createRequire(join(app, 'package.json'));
const { build } = require('esbuild');
await build({
  stdin: {
    resolveDir: app,
    contents: `
      import { Hono } from 'hono';
      import { operatorDashboardRoutes } from './src/worker/ops/operator-dashboard';
      import { waitlistRoutes } from './src/worker/access/waitlist';
      const routes = new Hono();
      routes.use('*', async (c, next) => {
        c.set('session', c.env.operator);
        await next();
      });
      routes.route('/api', waitlistRoutes);
      routes.route('/api', operatorDashboardRoutes);
      export default routes;
    `,
  },
  platform: 'browser',
  format: 'esm',
  bundle: true,
  external: ['cloudflare:workers', 'node:*'],
  outfile: '.admin-data/ready-room-operator.js',
});
