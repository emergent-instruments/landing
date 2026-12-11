import {recordPanel} from './record-panel.js';
import {escape as e} from './dashboard.js';

const label = value => value.replaceAll('_', ' ').replaceAll('-', ' ').replaceAll('/', ' · ');
const paragraphs = value => String(value || '').split(/\n\s*\n/).filter(Boolean).map(p => '<p>' + e(p) + '</p>').join('');

function narrative(value) {
  if (Array.isArray(value)) return value.map(narrative).join('');
  if (value && typeof value === 'object')
    return Object.entries(value).map(([key, v]) => '<div><strong>' + e(label(key)) + '</strong>' + narrative(v) + '</div>').join('');
  return paragraphs(value);
}

function detail(row, closeUrl) {
  const p = JSON.parse(row.profile);
  const stories = (p.purchase_stories ?? []).map(({title, when, story, ...other}) =>
    '<article><h3>' + e(title) + '</h3>' + paragraphs(when) + paragraphs(story) + narrative(other) + '</article>').join('');
  const interview = (p.interview ?? []).map(({q, a, follow_up}) =>
    '<article><h3>' + e(q) + '</h3>' + paragraphs(a) + (follow_up && typeof follow_up !== 'boolean' ? narrative(follow_up) : '') + '</article>').join('');
  const fields = [['Profile ID',row.id],['Category',label(row.category)],['Tags',JSON.parse(row.tags).map(label).join(', ')],['Location',row.location],['Device',p.device],['Words',row.words]];
  return '<aside aria-labelledby="record-name"><a data-close-outreach href="' + e(closeUrl) + '">Close details</a><section><h2 id="record-name" tabindex="-1">' + e(row.name) + '</h2>' + paragraphs(row.description) +
    (row.scope === 'source-specific' ? '<p>This is a simulated variation on a specific person. Related variations can represent the same individual.</p>' : '') +
    '<dl>' + fields.filter(([,v]) => v).map(([k,v]) => '<dt>' + k + '</dt><dd>' + e(String(v)) + '</dd>').join('') + '</dl></section>' +
    [['Background and circumstances',paragraphs(p.life_and_circumstances)],['Past experiences',stories],['Decision habits',paragraphs(p.how_they_decide)],['Communication style',paragraphs(p.how_they_talk)],['Interview',interview]]
      .map(([heading,body]) => '<details class="admin-card"><summary>' + heading + '</summary>' + body + '</details>').join('') + '</aside>';
}

export async function personaLibrary(env,url) {
  const id = url.searchParams.get('id');
  const listUrl = new URL(url);
  listUrl.searchParams.delete('id');
  listUrl.hash = '';
  let panel = '';
  if (id) {
    const row = await env.CO.prepare('SELECT * FROM persona_catalog WHERE id IN (?,?) ORDER BY id=? DESC LIMIT 1')
      .bind(id,'lib_'+id,id).first();
    panel = row ? detail(row, listUrl) : '<aside><h2>Profile unavailable</h2><a data-close-outreach href="' + e(listUrl) + '">Close details</a></aside>';
  }
  const term = (url.searchParams.get('q') || '').trim();
  const tag = url.searchParams.get('tag') || '';
  const tags = (await env.CO.prepare('SELECT DISTINCT t.value tag FROM persona_catalog p,json_each(p.tags) t ORDER BY tag').all()).results;
  const rows = (await env.CO.prepare("SELECT id,name,description,category,location,scope FROM persona_catalog WHERE (?='' OR EXISTS (SELECT 1 FROM json_each(tags) WHERE value=?)) AND instr(lower(id||' '||name||' '||description||' '||location||' '||replace(category,'_',' ')),lower(?))>0 ORDER BY name COLLATE NOCASE,id")
    .bind(tag,tag,term).all()).results;
  return '<section class="admin-card"><form class="filterbar" method="get"><input type="hidden" name="product" value="coevolent"><input type="hidden" name="tab" value="personas"><label>Name, role or location<input name="q" value="'+e(term)+'"></label><label>Tag<span class="admin-select"><select name="tag"><option value="">All tags</option>'+tags.map(t=>'<option'+(tag===t.tag?' selected':'')+' value="'+e(t.tag)+'">'+e(label(t.tag))+'</option>').join('')+'</select></span></label><button class="submit">Find personas</button></form><p>'+rows.length+' matching profiles</p><div class="scroll-table"><table><thead><tr><th>Persona</th><th>Category and background</th><th>Location</th></tr></thead><tbody>'+rows.map(r=>'<tr><td><a data-open-detail href="'+e(listUrl.pathname+listUrl.search+'&id='+encodeURIComponent(r.id))+'">'+e(r.name)+'</a><br><code>'+e(r.id)+'</code></td><td>'+e(label(r.category))+'<br>'+e(r.description)+(r.scope==='source-specific'?'<br>Simulated variation':'')+'</td><td>'+e(r.location||'—')+'</td></tr>').join('')+'</tbody></table></div></section>'+recordPanel(panel);
}
