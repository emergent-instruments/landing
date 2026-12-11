const roomScope = 'org_id IS NOT NULL AND demo = 0';
const productScope = 'demo = 0';
const products = [
  {
    name: 'Ready Room',
    binding: 'RR',
    series: 'Rooms created',
    source: 'org_room',
    filter: roomScope,
    metrics: [
      [
        'Registered accounts',
        'count(*) FROM rr_account WHERE provisional_expires_at IS NULL',
      ],
      [
        'New accounts, 7 days',
        'count(*) FROM rr_account WHERE provisional_expires_at IS NULL AND coalesce(claimed_at, created_at) >= ?',
      ],
      [
        'Current rooms',
        'count(*) FROM org_room WHERE ' +
          roomScope +
          ' AND archived_at IS NULL',
      ],
      [
        'Registered agents',
        'count(*) FROM room_agent WHERE removed_at IS NULL',
      ],
    ],
  },
  {
    name: 'Blobjot',
    binding: 'BJ',
    series: 'Products created',
    source: 'org_product',
    filter: productScope,
    metrics: [
      ['Registered accounts', 'count(*) FROM ei_account'],
      [
        'New accounts, 7 days',
        'count(*) FROM ei_account WHERE created_at >= ?',
      ],
      [
        'Current products',
        'count(*) FROM org_product WHERE demo = 0 AND archived_at IS NULL',
      ],
      [
        'Open questions',
        'coalesce(sum(open_questions), 0) FROM org_product WHERE demo = 0 AND archived_at IS NULL',
      ],
      [
        'Pending proposals',
        'coalesce(sum(pending_proposals), 0) FROM org_product WHERE demo = 0 AND archived_at IS NULL',
      ],
    ],
  },
  {
    name: 'Coevolent',
    binding: 'CO',
    series: 'Simulation runs created',
    source: 'simulation_runs',
    filter: '1',
    metrics: [
      ['Client organizations', 'count(*) FROM clients'],
      ['New clients, 7 days', 'count(*) FROM clients WHERE created_at >= ?'],
      ['Inquiries', 'count(*) FROM inquiries'],
      ['Total simulation runs', 'count(*) FROM simulation_runs'],
      ['Artifacts', 'count(*) FROM artifacts'],
    ],
  },
];

export async function loadMetrics(env, now, productName) {
  const days = Array.from({ length: 7 }, (_, index) =>
    new Date(now.getTime() - (6 - index) * 86400000).toISOString().slice(0, 10),
  );
  return Promise.all(
    products.filter(p => !productName || p.name === productName).map(async ({ name, binding, source, filter, metrics, series }) => {
      try {
        const db = env[binding];
        if (
          !db &&
          binding === 'CO' &&
          env.SITE_HOST === 'site-staging.emergentinstruments.com'
        )
          return { name, error: 'No staging data source.' };
        const totals = metrics
          .map(([, sql], i) => '(SELECT ' + sql + ') AS n' + i)
          .join(', ');
        const [snapshot, activity] = await db.batch([
          db.prepare('SELECT ' + totals).bind(days[0]),
          db
            .prepare(
              `SELECT date(created_at) AS day, count(*) AS n FROM ${source}
          WHERE ${filter} AND created_at >= ? AND date(created_at) <= ? GROUP BY day`,
            )
            .bind(days[0], days[6]),
        ]);
        const values = new Map(activity.results.map((row) => [row.day, row.n]));
        return {
          name,
          series,
          metrics: metrics.map(([label], i) => [
            label,
            snapshot.results[0]['n' + i],
          ]),
          days: days.map((day) => ({ day, n: values.get(day) ?? 0 })),
        };
      } catch {
        console.error('Admin statistics unavailable', binding);
        return { name, error: 'Statistics unavailable. Reload to retry.' };
      }
    }),
  );
}
