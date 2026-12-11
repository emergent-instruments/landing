// Adapt list renderers in the pinned product components while keeping their
// original filtering, sorting, totals, row actions, and detail renderers.
import { createRequire } from 'node:module';
import { basename, resolve } from 'node:path';
import { readFileSync } from 'node:fs';

const lists = {
  'Users.tsx': ['list', 'orgs'],
  'Activation.tsx': [
    'stuck',
    'shownOrgs',
    'feedList',
    '[...groups.keys()].sort()',
  ],
  'RunsView.tsx': ['sorted', 'data.personas', 'reads', 'list'],
  'PersonasView.tsx': ['paged.rows', 'data.reads'],
  'ArtifactsView.tsx': ['rows', 'data.runs'],
  'OutreachView.tsx': ['sorted', 'selected.history'],
  'AdminDashboard.tsx': ['jobs', 'inquiries'],
};
export function scrollProductLists(source, path, root) {
  const names = lists[basename(path)];
  if (!names) return source;
  const ts = createRequire(resolve(root, 'package.json'))('typescript');
  // Leave only the status control interactive inside its cell. Clicking the
  // surrounding padding should still open the run.
  if (basename(path) === 'RunsView.tsx')
    source = source.replace(
      '<td onClick={(e) => e.stopPropagation()}>',
      '<td onClick={(e) => {if(e.target !== e.currentTarget && e.target.closest("button,input,select,[role=option],[role=listbox]")) e.stopPropagation()}}>',
    );
  source = source
    .replace('feedList.slice(0, feedLimit).map', 'feedList.map')
    .replace(/\{feedRest > 0 && \([\s\S]*?<\/div>\s*\)\}/, '')
    .replace(
      'const paged = usePaged(sorted);',
      'const paged = {rows: sorted, setPage: () => {}};',
    )
    .replace(/<Pager page=\{paged\.page\}[^>]*\/>/g, '');
  const file = ts.createSourceFile(
    path,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const edits = [],
    seen = new Set();
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'map'
    ) {
      const list = node.expression.expression.getText(file);
      if (names.includes(list) && ts.isJsxExpression(node.parent)) {
        let parent = node.parent.parent;
        while (parent && !ts.isJsxElement(parent)) parent = parent.parent;
        const tag = parent?.openingElement.tagName.getText(file) || 'div';
        edits.push([
          node.getStart(file),
          node.end,
          'scrollRows(' +
            list +
            ',' +
            node.arguments[0].getText(file) +
            ',' +
            JSON.stringify(tag) +
            ')',
        ]);
        seen.add(list);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  if (names.some((n) => !seen.has(n)))
    throw Error(
      'Missing workbench list in ' +
        path +
        ': ' +
        names.filter((n) => !seen.has(n)),
    );
  for (const [a, b, value] of edits.reverse())
    source = source.slice(0, a) + value + source.slice(b);
  return "import {scrollRows} from 'ei-scroll-rows';\n" + source;
}
export const scrollRowsSource = readFileSync(
  'src/product-tools/scroll-rows.jsx',
  'utf8',
);
