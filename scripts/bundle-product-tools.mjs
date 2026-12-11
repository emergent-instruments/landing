import { withSentControls } from './coevolent-sent.mjs';
import { pageIndexes, readIndexes } from './page-coevolent-indexes.mjs';
import {
  scrollProductLists,
  scrollRowsSource,
} from './scroll-product-lists.mjs';
// Pin product UI and admin handlers so a product checkout can change independently.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import {
  copyFileSync,
  mkdirSync,
  symlinkSync,
  existsSync,
  readFileSync,
} from 'node:fs';
import { resolve, join } from 'node:path';

const data = resolve('.admin-data');
function snapshot(name, repo, revision, dir, paths) {
  const dst = join(data, 'sources', name, revision);
  mkdirSync(dst, { recursive: true });
  const archive = execFileSync(
    'git',
    ['-C', repo, 'archive', revision, '--', ...paths],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  execFileSync('tar', ['-xf', '-', '-C', dst], { input: archive });
  const root = join(dst, dir);
  if (!existsSync(join(root, 'node_modules')))
    symlinkSync(
      join(repo, dir, 'node_modules'),
      join(root, 'node_modules'),
      'dir',
    );
  return root;
}
const co = snapshot(
  'coevolent',
  resolve(process.env.COE_WORKBENCH_SOURCE || '../../COEVOLENT/coevolent'),
  '153bec35d6c7c7950f83719cd98a1b0d193f3bde',
  '.',
  ['src'],
);
const bj = snapshot(
  'blobjot',
  resolve(process.env.BLOBJOT_APP_SOURCE || '../../bj/blobjot'),
  '00bada7010641835996db12e9aa6f318ea1a560f',
  'app',
  ['app/src'],
);
const { build } = createRequire(join(co, 'package.json'))('esbuild');
const shared = {
  bundle: true,
  minify: true,
  platform: 'browser',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.svg': 'dataurl', '.woff2': 'dataurl' },
};
for (const [name, root] of [
  ['coevolent', co],
  ['blobjot', bj],
]) {
  const contents = readFileSync('src/product-tools/' + name + '.jsx', 'utf8');
  await build({
    ...shared,
    stdin: { contents, resolveDir: root, loader: 'jsx' },
    outfile: join(data, name + '-client.js'),
    plugins: [
      {
        name: 'ei-workspace-links',
        setup(build) {
          build.onResolve({ filter: /^ei-detail-portal$/ }, () => ({ path: 'detail-portal', namespace: 'drawer' }));
          build.onLoad({ filter: /.*/, namespace: 'drawer' }, () => ({
            contents: readFileSync('src/product-tools/detail-portal.jsx','utf8'), loader: 'jsx', resolveDir: root,
          }));
          build.onLoad({ filter: /admin\/shared\.tsx$/ }, (args) => ({
            loader: 'tsx',
            contents: 'import {WorkspaceDetailPortal} from "ei-detail-portal";\n' + readFileSync(args.path,'utf8')
              .replace('<aside className="wb-panel"', '<WorkspaceDetailPortal title={title} onClose={onClose}><aside className="wb-panel"')
              .replace('</aside>', '</aside></WorkspaceDetailPortal>'),
          }));
          build.onLoad({ filter: /Dropdown\.tsx$/ }, (args) => ({
            loader: 'tsx',
            contents: readFileSync(args.path,'utf8')
              .replaceAll('window.innerHeight', 'button.ownerDocument.defaultView!.innerHeight')
              .replaceAll('document.body', '(buttonRef.current?.ownerDocument ?? document).body')
              .replaceAll('document.addEventListener', '(buttonRef.current?.ownerDocument ?? document).addEventListener')
              .replaceAll('document.removeEventListener', '(buttonRef.current?.ownerDocument ?? document).removeEventListener')
              .replaceAll('window.addEventListener', '(buttonRef.current?.ownerDocument.defaultView ?? window).addEventListener')
              .replaceAll('window.removeEventListener', '(buttonRef.current?.ownerDocument.defaultView ?? window).removeEventListener'),
          }));
          build.onResolve({ filter: /^ei-scroll-rows$/ }, () => ({
            path: 'scroll-rows.jsx',
            namespace: 'workspace',
          }));
          build.onLoad({ filter: /.*/, namespace: 'workspace' }, () => ({
            contents: scrollRowsSource,
            loader: 'jsx',
            resolveDir: root,
          }));
          build.onLoad(
            {
              filter:
                /\/(Users|Activation|RunsView|PersonasView|ArtifactsView)\.tsx$/,
            },
            (args) => ({
              loader: 'tsx',
              contents: scrollProductLists(
                readFileSync(args.path.endsWith('/PersonasView.tsx') ? 'src/product-tools/personas.tsx' : args.path, 'utf8'),
                args.path,
                root,
              ).replace('<td onClick={(e) => e.stopPropagation()}>','<td data-independent-cell onClick={(e) => e.stopPropagation()}>'),
            }),
          );
          build.onLoad({ filter: /src\/react-app\/lib\/api\.ts$/ }, (args) => ({
            loader: 'ts',
            contents: readIndexes(readFileSync(args.path, 'utf8'))
              .replace('getPersona: (id: string)', 'getPersona: (id: string, context = "")')
              .replace('/personas/${encodeURIComponent(id)}`','/personas/${encodeURIComponent(id)}${context ? "?context="+encodeURIComponent(context) : ""}`')
              .replaceAll(
              '/api/admin/',
              '/admin/tools/coevolent/api/',
            ),
          }));
          build.onLoad(
            { filter: /src\/react-app\/admin\/OutreachView\.tsx$/ },
            (args) => ({
              loader: 'tsx',
              contents: scrollProductLists(
                withSentControls(readFileSync(args.path, 'utf8')).replace('onClick={()=>{onSelect(null);start("new");}}', 'data-new-message onClick={()=>{onSelect(null);start("new");}}'),
                args.path,
                root,
              ).replace('href={`/r/', 'href={`https://coevolent.com/r/'),
            }),
          );
          build.onLoad(
            { filter: /src\/react-app\/pages\/AdminDashboard\.tsx$/ },
            (args) => {
              let source = readFileSync(args.path, 'utf8');
              const start = source.indexOf('<aside className="admin-sidebar">'),
                end = source.indexOf('</aside>', start);
              if (start < 0 || end < 0)
                throw Error('Unrecognized Coevolent workbench shell');
              source = source.slice(0, start) + source.slice(end + 8);
              // Ei owns the header toggle and sets the embedded client theme.
              source = source.replace('<AdminThemeToggle />', '');
              source = source
                .replace(
                  '<div key={run.id} className="row-between">',
                  '<div key={run.id} className="row-between" data-detail-row>',
                )
                .replace(
                  'onClick={() => nav.openRun(run.id)}',
                  'data-open-detail onClick={() => nav.openRun(run.id)}',
                )
                .replace(
                  'onClick={() => goToJob(job, "runs")}',
                  'data-open-detail onClick={() => goToJob(job, "runs")}',
                );
              // The shared workbench authenticates with the Ei operator session.
              source = source.replace(
                /<span className=\{`pill \$\{me\?\.config\.accessConfigured[\s\S]+?<\/span>/,
                '<span className="pill pill-ok">Ei operator session</span>',
              );
              source = source
                .replace(
                  'window.history.replaceState(null, "", id ? `${base}?id=${encodeURIComponent(id)}` : base);',
                  'window.eiSelect(target,id);',
                )
                .replace(
                  'onNavigate(`/admin/${target}`);\n\t\t\twindow.history.replaceState(null, "", `/admin/${target}?id=${encodeURIComponent(id)}`);',
                  'onNavigate(`/admin/${target}?id=${encodeURIComponent(id)}`);',
                );
              source = source
                .replace(
                  'Object.values(loaders).map((load) => load())',
                  "(section === 'overview' ? ['me','overview','meta'] : ['me',section,...(['runs','artifacts','personas'].includes(section)?['meta']:[])]).map(key=>loaders[key]())",
                )
                .replace('}, [loaders]);', '}, [loaders,section]);');
              return {
                loader: 'tsx',
                contents: scrollProductLists(source, args.path, root),
              };
            },
          );
        },
      },
    ],
  });
}
await build({
  ...shared,
  plugins: [
    {
      name: 'bounded-indexes',
      setup(build) {
        build.onLoad(
          { filter: /worker\/routes\/(admin|workbench)\.ts$/ },
          (args) => ({
            loader: 'ts',
            contents: pageIndexes(readFileSync(args.path, 'utf8')),
          }),
        );
      },
    },
  ],
  format: 'esm',
  stdin: {
    resolveDir: co,
    contents: `
import {Hono} from 'hono';
import {adminRoutes} from './src/worker/routes/admin';
import {workbenchRoutes} from './src/worker/routes/workbench';
import {outreachRoutes} from './src/worker/routes/outreach';
const app=new Hono();
app.use('*',async(c,next)=>{c.set('adminIdentity',c.env.operator);c.set('requestId',crypto.randomUUID());await next()});
app.route('/',adminRoutes);app.route('/',outreachRoutes);app.route('/',workbenchRoutes);
export default app;
`,
  },
  outfile: join(data, 'coevolent-admin.js'),
});

for (const product of ['coevolent', 'blobjot'])
  for (const ext of ['js', 'css']) {
    const p = join(data, product + '-client.' + ext);
    copyFileSync(p, p + '.txt');
  }
