import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { personaWorkbench } from '../src/persona-library.js';

test('explicit links preserve canonical identity, archive unmatched snapshots and count direct and historical reads', async () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`CREATE TABLE personas(id, name, label, kind, content_json, depth_json, client_id, job_id);
    CREATE TABLE jobs(id, ref); CREATE TABLE clients(id, name); CREATE TABLE simulation_runs(id,title);
    CREATE TABLE simulation_reads(id,persona_id,run_id,read_kind,stimulus,model,outcome,saved_at);
    INSERT INTO personas VALUES ('original','Person A','Buyer','customer','{"interview":["job history"]}',NULL,NULL,'job'),('other','Person B','Owner','client_owner','{}',NULL,NULL,NULL);
    INSERT INTO jobs VALUES ('job','J1');
    INSERT INTO simulation_reads(id,persona_id) VALUES ('r1','original');`);
  function prepare(query,args=[]) {
    const stmt=sql.prepare(query);
    const values=query.includes('?1') ? [{'1':args[0]}] : args;
    return { bind:(...params)=>prepare(query,params), first:()=>stmt.get(...values), all:()=>({results:stmt.all(...values)}) };
  }
  const get = async (id,context) => (await personaWorkbench({prepare},id,context)).json();
  assert.equal((await get()).personas.length,2);
  sql.exec(`CREATE TABLE persona_selections(id,context_id,context_title,name,category,description,location,qualified,words,profile,tags);
    CREATE TABLE persona_snapshot_identity(snapshot_id,canonical_id,archive_group);
    INSERT INTO persona_snapshot_identity VALUES('original','lib_original',NULL);
    INSERT INTO simulation_reads(id,persona_id) VALUES ('direct','lib_original');
    CREATE VIEW persona_bases AS SELECT * FROM persona_selections WHERE context_id='';
    INSERT INTO persona_selections VALUES ('lib_original','','','Person A','buyer','General','','1',5,'{"name":"Person A"}','[]'),('ei-only','','','Person C','buyer','','',1,2,'{}','[]');`);
  assert.deepEqual((await get()).personas.map(p=>p.id), ['archive:other','ei-only','lib_original']);
  const general=await get('original');
  assert.equal(general.persona.id,'lib_original');
  assert.equal(general.reads.length,2);
  assert.equal(general.persona.job_ref,undefined);
  assert.equal(general.content.interview,undefined);
  assert.deepEqual((await get('lib_original','source:original')).content.interview,['job history']);
  assert.equal((await personaWorkbench({prepare},'ei-only','source:original')).status,404);
  sql.exec(`INSERT INTO personas VALUES ('conflict','A different person','legacy','customer','{}',NULL,NULL,NULL);
    INSERT INTO persona_selections VALUES ('lib_conflict','','','Canonical person','buyer','','',1,5,'{}','[]');`);
  assert.equal((await get('conflict')).persona.id,'archive:conflict');
  assert.equal((await personaWorkbench({prepare},'lib_conflict','source:conflict')).status,404);
  sql.close();
});
