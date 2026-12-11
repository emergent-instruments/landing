import {escape as e} from './dashboard.js';
const base='/admin?product=ei&tab=personas';
export async function personaLibrary(env,url){
  const id=url.searchParams.get('id');
  if(id){
    const row=await env.CO.prepare("SELECT * FROM persona_catalog WHERE scope='shared' AND id=?").bind(id).first();
    if(!row)return '<p>This persona is unavailable.</p>';
    const profile=JSON.parse(row.profile);
    return '<a href="'+e(base)+'">Back to library</a><section class="admin-card"><h2>'+e(row.name)+'</h2><p>'+e(row.description)+'</p><p>'+e(JSON.parse(row.tags).join(' · '))+'</p><code>'+e(row.id)+'</code><p>'+e(profile.life_and_circumstances)+'</p>'+
     ['purchase_stories','how_they_decide','how_they_talk','interview'].map(k=>'<details><summary>'+e(k.replaceAll('_',' '))+'</summary>'+ (Array.isArray(profile[k])?profile[k].map(item=>'<p>'+e(Object.values(item).filter(x=>typeof x==='string').join(' · '))+'</p>').join(''):'<p>'+e(profile[k])+'</p>')+'</details>').join('')+'</section>';
  }
  const term=(url.searchParams.get('q')||'').trim(),tag=url.searchParams.get('tag')||'';
  const tags=(await env.CO.prepare("SELECT DISTINCT t.value tag FROM persona_catalog p,json_each(p.tags) t WHERE scope='shared' ORDER BY tag").all()).results;
  const rows=(await env.CO.prepare("SELECT id,name,description,category,location,words FROM persona_catalog WHERE scope='shared' AND (?='' OR EXISTS (SELECT 1 FROM json_each(tags) WHERE value=?)) AND instr(lower(name||' '||description||' '||location||' '||category),lower(?))>0 ORDER BY category,id").bind(tag,tag,term).all()).results;
  return '<section class="admin-card"><form class="filterbar" method="get"><input type="hidden" name="product" value="ei"><input type="hidden" name="tab" value="personas"><label>Role, location or audience<input name="q" value="'+e(term)+'"></label><label>Tag<select name="tag"><option value="">All tags</option>'+tags.map(t=>'<option'+(tag===t.tag?' selected':'')+' value="'+e(t.tag)+'">'+e(t.tag)+'</option>').join('')+'</select></label><button class="submit">Find personas</button></form><p>'+rows.length+' matching profiles</p><div class="scroll-table"><table><thead><tr><th>Persona</th><th>Category and context</th><th>Location</th><th>Words</th></tr></thead><tbody>'+rows.map(r=>'<tr><td><a href="'+e(base+'&id='+encodeURIComponent(r.id))+'">'+e(r.name)+'</a><br><code>'+e(r.id)+'</code></td><td>'+e(r.category.replaceAll('_',' '))+'<br>'+e(r.description)+'</td><td>'+e(r.location)+'</td><td>'+Number(r.words)+'</td></tr>').join('')+'</tbody></table></div></section>';
}
