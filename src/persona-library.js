import {escape as e} from './dashboard.js';

const base = '/admin?product=coevolent&tab=personas';
const label = value => value.replaceAll('_', ' ').replaceAll('-', ' ').replaceAll('/', ' · ');
const paragraphs = value => String(value || '').split(/\n\s*\n/).filter(Boolean).map(p => '<p>' + e(p) + '</p>').join('');

function narrative(value) {
  if (Array.isArray(value)) return value.map(narrative).join('');
  if (value && typeof value === 'object')
    return Object.entries(value).map(([key, v]) => '<div><strong>' + e(label(key)) + '</strong>' + narrative(v) + '</div>').join('');
  return paragraphs(value);
}

function situations(row,contexts,selected){
  if(!contexts.length)return '';
  const href=base+'&id='+encodeURIComponent(row.id);
  const links=contexts.map(c=>'<li><a href="'+e(href+'&context='+encodeURIComponent(c.context_id))+'">'+e(c.context_title)+'</a></li>').join('');
  const body=selected?'<article><h3>'+e(selected.context_title)+'</h3><p>Roster selection: <code>'+e(row.id+'@'+selected.context_id)+'</code></p>'+Object.entries(JSON.parse(selected.profile)).filter(([k,v])=>k!=='name'&&v?.length).map(([k,v])=>'<details><summary>'+e(label(k.replaceAll('_',' ')))+'</summary>'+narrative(v)+'</details>').join('')+'</article>':'';
  return '<section class="admin-card"><h2>Optional situations</h2><p>Select one to include its assumptions and original task in a simulation.</p><ul>'+links+'</ul>'+body+'</section>';
}

function detail(row, contexts, selected) {
  const p = JSON.parse(row.profile);
  const stories = p.purchase_stories.map(({title, when, story, ...other}) =>
    '<article><h3>' + e(title) + '</h3>' + paragraphs(when) + paragraphs(story) + narrative(other) + '</article>').join('');
  const interview = p.interview.map(({q, a, follow_up}) =>
    '<article><h3>' + e(q) + '</h3>' + paragraphs(a) + (follow_up && typeof follow_up !== 'boolean' ? narrative(follow_up) : '') + '</article>').join('');
  const fields = [['Profile ID',row.id],['Category',label(row.category)],['Tags',JSON.parse(row.tags).map(label).join(', ')],['Location',row.location],['Device',p.device],['General-profile words',row.words]];
  return '<a href="' + e(base) + '">All personas</a><section class="admin-card"><h2>' + e(row.name) + '</h2>' + paragraphs(row.description) +
    ('<p>'+(row.qualified?'The general profile can be used on its own.':'The general profile needs more detail to run on its own.')+'</p>') +
    '<dl>' + fields.filter(([,v]) => v).map(([k,v]) => '<dt>' + k + '</dt><dd>' + e(String(v)) + '</dd>').join('') + '</dl></section>' +
    [['Background and circumstances',paragraphs(p.life_and_circumstances)],['Past experiences',stories],['Decision habits',paragraphs(p.how_they_decide)],['Communication style',paragraphs(p.how_they_talk)],['Interview',interview]]
      .filter(([,body])=>body).map(([heading,body]) => '<details class="admin-card"><summary>' + heading + '</summary>' + body + '</details>').join('')+situations(row,contexts,selected);
}

export async function personaLibrary(env,url) {
  const id = url.searchParams.get('id');
  if (id) {
    const row=await env.CO.prepare("SELECT * FROM persona_bases WHERE id IN (?,?) OR id=(SELECT id FROM persona_selections WHERE context_id=?) ORDER BY id=? DESC LIMIT 1").bind(id,'lib_'+id,id,id).first();
    if(!row)return '<p>This profile is unavailable.</p><a href="'+e(base)+'">All personas</a>';
    const contexts=(await env.CO.prepare("SELECT context_id,context_title FROM persona_selections WHERE id=? AND context_id<>'' ORDER BY context_id").bind(row.id).all()).results;
    const selectedId=url.searchParams.get('context');
    const selected=selectedId?await env.CO.prepare('SELECT context_id,context_title,profile FROM persona_selections WHERE id=? AND context_id=?').bind(row.id,selectedId).first():null;
    return detail(row,contexts,selected);
  }
  const term = (url.searchParams.get('q') || '').trim();
  const tag = url.searchParams.get('tag') || '';
  const tags = (await env.CO.prepare('SELECT DISTINCT t.value tag FROM persona_bases p,json_each(p.tags) t ORDER BY tag').all()).results;
  const rows = (await env.CO.prepare("SELECT id,name,description,category,location,qualified FROM persona_bases WHERE (?='' OR EXISTS (SELECT 1 FROM json_each(tags) WHERE value=?)) AND instr(lower(id||' '||name||' '||description||' '||location||' '||replace(category,'_',' ')),lower(?))>0 ORDER BY name COLLATE NOCASE,id")
    .bind(tag,tag,term).all()).results;
  return '<section class="admin-card"><form class="filterbar" method="get"><input type="hidden" name="product" value="coevolent"><input type="hidden" name="tab" value="personas"><label>Name, role or location<input name="q" value="'+e(term)+'"></label><label>Tag<span class="admin-select"><select name="tag"><option value="">All tags</option>'+tags.map(t=>'<option'+(tag===t.tag?' selected':'')+' value="'+e(t.tag)+'">'+e(label(t.tag))+'</option>').join('')+'</select></span></label><button class="submit">Find personas</button></form><p>'+rows.length+' matching profiles</p><div class="scroll-table"><table><thead><tr><th>Persona</th><th>Category and background</th><th>Location</th></tr></thead><tbody>'+rows.map(r=>'<tr><td><a href="'+e(base+'&id='+encodeURIComponent(r.id))+'">'+e(r.name)+'</a><br><code>'+e(r.id)+'</code></td><td>'+e(label(r.category))+'<br>'+e(r.description)+(r.qualified?'':'<br>General profile needs more detail')+'</td><td>'+e(r.location||'—')+'</td></tr>').join('')+'</tbody></table></div></section>';
}
