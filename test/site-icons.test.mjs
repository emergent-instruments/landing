import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('site icons do not depend on platform emoji fonts', () => {
  for (const root of ['src', 'public']) {
    for (const file of readdirSync(root, { recursive: true })) {
      if (!/\.(html|css|jsx?|svg|txt)$/.test(file)) continue;
      const path = root + '/' + file;
      // Copyright in the footer is ordinary text.
      const source = readFileSync(path, 'utf8').replaceAll('©', '');
      assert.doesNotMatch(source, /[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u2190-\u21FF]/u, path);
    }
  }
});
