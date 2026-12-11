// Job snapshots can share a slot number without describing the same character.
const aliases = `aliases AS (
 SELECT id AS alias,id FROM persona_bases UNION SELECT context_id,id FROM persona_selections WHERE context_id<>''
), history AS (
 SELECT p.id,coalesce(m.canonical_id,'archive:'||coalesce(m.archive_group,p.id)) AS person
 FROM personas p LEFT JOIN persona_snapshot_identity m ON m.snapshot_id=p.id
), people AS (SELECT id FROM persona_bases UNION SELECT person FROM history),
read_ids AS (SELECT id,person FROM history UNION SELECT id,id FROM persona_bases)`;

const rows = `SELECT people.id,coalesce(b.name,p.name) AS name,coalesce(p.kind,'customer') AS kind,
  coalesce(b.category,p.label,'') AS label,coalesce(b.description,'') AS summary,
  coalesce(b.location,'') AS location,coalesce(b.tags,'[]') AS tags,b.qualified,b.words AS word_count,
  (SELECT count(*) FROM history h WHERE h.person=people.id) AS snapshots,
  (SELECT count(*) FROM simulation_reads r JOIN read_ids h ON h.id=r.persona_id WHERE h.person=people.id) AS read_count
  FROM people LEFT JOIN persona_bases b ON people.id=b.id
  LEFT JOIN personas p ON p.id=(SELECT min(h.id) FROM history h WHERE h.person=people.id)`;

export async function personaWorkbench(db, id, context, offset = 0) {
  // Older Coevolent deployments have job snapshots only.
  const editionsEnabled = await db.prepare("SELECT 1 FROM sqlite_master WHERE name='persona_bases'").first();
  const hasLinks=await db.prepare("SELECT 1 FROM sqlite_master WHERE name='persona_snapshot_identity'").first();
  const placeholders=[];
  if(!editionsEnabled)placeholders.push("persona_selections AS (SELECT NULL id,NULL context_id,NULL context_title,NULL name,NULL category,NULL description,NULL location,NULL qualified,NULL words,NULL profile,NULL tags WHERE 0)","persona_bases AS (SELECT * FROM persona_selections)");
  if(!hasLinks)placeholders.push("persona_snapshot_identity AS (SELECT NULL snapshot_id,NULL canonical_id,NULL archive_group WHERE 0)");
  const identities='WITH '+[...placeholders,aliases].join(',');
  if (!id) {
    if (!Number.isSafeInteger(offset) || offset < 0) return Response.json({error:'Invalid offset'},{status:400});
    const {results} = await db.prepare(identities + rows + ' ORDER BY people.id LIMIT 500 OFFSET ?').bind(offset).all();
    return Response.json({personas:results.map(row=>({...row,tags:JSON.parse(row.tags)})), nextOffset:results.length === 500 ? offset+500 : null});
  }
  const person = await db.prepare(identities + rows + ` WHERE people.id=coalesce(
    (SELECT id FROM people WHERE id=?1),(SELECT person FROM history WHERE id=?1),
    (SELECT id FROM aliases WHERE alias=?1))`).bind(id).first();
  if (!person) return Response.json({error:'Persona unavailable'},{status:404});
  const [base, editions, originals, reads] = await Promise.all([
    editionsEnabled ? db.prepare('SELECT * FROM persona_bases WHERE id=?').bind(person.id).first() : null,
    editionsEnabled ? db.prepare("SELECT context_id,context_title FROM persona_selections WHERE id=? AND context_id<>'' ORDER BY context_id").bind(person.id).all() : {results:[]},
    db.prepare(identities + ` SELECT p.id,p.label,p.name,j.ref AS job_ref FROM history h JOIN personas p ON p.id=h.id LEFT JOIN jobs j ON j.id=p.job_id WHERE h.person=? ORDER BY p.id`).bind(person.id).all(),
    db.prepare(identities + ` SELECT r.id,r.run_id,r.read_kind,r.stimulus,r.model,r.outcome,r.saved_at,s.title AS run_title FROM read_ids h JOIN simulation_reads r ON r.persona_id=h.id LEFT JOIN simulation_runs s ON s.id=r.run_id WHERE h.person=? ORDER BY r.saved_at,r.id`).bind(person.id).all(),
  ]);
  const situations = [
    ...editions.results.map(s=>({value:s.context_id,label:s.context_title})),
    ...originals.results.map(s=>({value:'source:'+s.id,label:[s.job_ref,s.id,s.label].filter(Boolean).join(' · ')})),
  ];
  let content = base ? {...JSON.parse(base.profile),location:base.location,tags:JSON.parse(base.tags)} : {name:person.name,role:person.label};
  if (!base && !context) {
    const source = await db.prepare('SELECT content_json FROM personas WHERE id=?').bind(originals.results[0].id).first();
    const saved = JSON.parse(source.content_json);
    // Only stable character fields carry over by default. The entire source
    // profile remains available when its situation is explicitly selected.
    for (const key of ['temperament','technical_comfort']) {
      if (saved[key] != null) content[key] = saved[key];
    }
  }
  let depth = null;
  if (context) {
    if (!situations.some(s=>s.value===context)) return Response.json({error:'Situation unavailable'},{status:404});
    if (context.startsWith('source:')) {
      const source = await db.prepare(`SELECT p.*,c.name AS client_name,j.ref AS job_ref FROM personas p LEFT JOIN clients c ON p.client_id=c.id LEFT JOIN jobs j ON j.id=p.job_id WHERE p.id=?`).bind(context.slice(7)).first();
      const {content_json,depth_json,...fields} = source;
      Object.assign(person,{...fields,id:person.id,name:person.name});
      content = JSON.parse(content_json);
      depth = JSON.parse(depth_json || 'null');
    } else {
      const edition = await db.prepare('SELECT profile FROM persona_selections WHERE id=? AND context_id=?').bind(person.id,context).first();
      content = {...content,selected_situation:JSON.parse(edition.profile)};
    }
  }
  return Response.json({persona:person,content,depth,reads:reads.results,situations});
}
