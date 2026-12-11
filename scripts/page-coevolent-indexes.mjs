// The pinned workbench sorts and summarizes these indexes locally. Read each
// index in bounded requests, including records beyond the old fixed SQL caps.
const indexes = [
  ['inquiries', 'created_at DESC LIMIT 100', 'created_at DESC, id'],
  [
    'artifacts',
    'a.created_at DESC, a.source_path LIMIT 5000',
    'a.created_at DESC, a.source_path, a.id',
  ],
  [
    'runs',
    'COALESCE(r.started_at, r.created_at) DESC LIMIT 500',
    'COALESCE(r.started_at, r.created_at) DESC, r.id',
  ],
  ['personas', /p\.id\s+LIMIT 2000/, 'p.id'],
];
export function pageIndexes(source) {
  for (const [name, original, order] of indexes) {
    const start = source.indexOf('Routes.get("/' + name + '",');
    if (start < 0) continue;
    const end = source.indexOf('\n});', start);
    const handler = source.slice(start, end);
    const updated = handler
      .replace(original, order + ' LIMIT 500 OFFSET ?')
      .replace(
        'const result =',
        'const offset = Number(c.req.query("offset") || 0); if (!Number.isSafeInteger(offset) || offset < 0) return c.json({error:"Invalid offset"},400);\n const result =',
      )
      .replace(').all', ').bind(offset).all')
      .replace(
        name + ': result.results',
        name +
          ': result.results, nextOffset:result.results.length === 500 ? offset+500 : null',
      );
    if (
      !updated.includes('LIMIT 500 OFFSET ?') ||
      !updated.includes('bind(offset)') ||
      !updated.includes('nextOffset:')
    )
      throw Error('Unrecognized index: ' + name);
    source = source.slice(0, start) + updated + source.slice(end);
  }
  return source;
}
export function readIndexes(source) {
  const marker = 'return (await response.json()) as T;';
  if (!source.includes(marker)) throw Error('Unrecognized workbench API');
  return source.replace(
    marker,
    `const result = await response.json();
    if (result?.nextOffset != null) {
      const url = new URL(input, location.href);
      const name = url.pathname.split('/').pop();
      const records = new Map(result[name].map(row=>[row.id,row]));
      let offset = 0;
      while (result.nextOffset != null) {
        if (result.nextOffset <= offset) throw Error('Invalid index continuation');
        offset = result.nextOffset;
        url.searchParams.set('offset',String(offset));
        const page = await fetch(url,{headers:{Accept:'application/json'},signal:init?.signal});
        if (!page.ok) throw Error('Could not load remaining records');
        const batch = await page.json();
        for(const row of batch[name]) records.set(row.id,row);
        result.nextOffset = batch.nextOffset;
      }
      result[name] = Array.from(records.values());
    }
    return result as T;`,
  );
}
