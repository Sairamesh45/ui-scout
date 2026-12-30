const categories=['Navigation bars','Sidebars','Buttons','Cards','Hero sections','Forms','Modals','Pricing sections','Tables','Search interfaces','Charts','Onboarding components','Footer sections','Dashboards','Microinteractions'];
const oldDetail=detail;
detail=function(id){
  oldDetail(id);
  const b=document.createElement('button');b.className='button';b.textContent='Select screenshot region';
  b.onclick=()=>selectRegion(id);$('#modal .analysis-item:last-child .quick').append(b);
};
async function selectRegion(id){
  const img=$('#modal .detail-hero img');await img.decode();
  const panel=$('#modal .modal-inner');panel.innerHTML=`<button class="close" aria-label="Close">×</button><h2>Save screenshot region</h2><p>Drag across the screenshot or enter pixel coordinates below.</p><canvas tabindex="0" style="width:100%;height:auto;touch-action:none;cursor:crosshair"></canvas><div class="quick">${['x','y','w','h'].map(k=>`<label>${k} <input type="number" min="0" data-coordinate="${k}" style="width:6em"></label>`).join('')}</div><label>Category <select>${categories.map(x=>'<option>'+x+'</option>').join('')}</select></label><label>Visual characteristics <input id="characteristics"></label><label>Notes <input id="cropNote"></label><button class="button primary" id="saveRegion">Save region</button><p role="status"></p>`;
  panel.querySelector('.close').onclick=()=>$('#modal').remove();
  const canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d');
  canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
  const inputs=[...panel.querySelectorAll('[data-coordinate]')];
  const region=()=>Object.fromEntries(inputs.map(i=>[i.dataset.coordinate,Number(i.value)]));
  function paint(){const {x,y,w,h}=region();ctx.drawImage(img,0,0);ctx.strokeStyle='#ff6035';ctx.lineWidth=3;ctx.strokeRect(x,y,w,h)}
  function update(x,y,w,h){[x,y,w,h].forEach((v,i)=>inputs[i].value=v);paint()}
  update(0,0,canvas.width,canvas.height);inputs.forEach(i=>i.oninput=paint);
  function point(e){const rect=canvas.getBoundingClientRect();return [Math.max(0,Math.min(canvas.width,Math.round((e.clientX-rect.left)*canvas.width/rect.width))),Math.max(0,Math.min(canvas.height,Math.round((e.clientY-rect.top)*canvas.height/rect.height)))]}
  let anchor;canvas.onpointerdown=e=>{anchor=point(e);canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(!anchor)return;const [x,y]=point(e);update(Math.min(x,anchor[0]),Math.min(y,anchor[1]),Math.abs(x-anchor[0]),Math.abs(y-anchor[1]))};canvas.onpointerup=canvas.onpointercancel=()=>anchor=null;
  $('#saveRegion').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{const r=await post('/api/design/'+id+'/component',{region:region(),component:panel.querySelector('select').value,note:$('#cropNote').value,characteristics:$('#characteristics').value});state.vault=r.vault;$('#modal').remove();go('library');await loadDNA()}catch(err){panel.querySelector('[role=status]').textContent=err.message;b.disabled=false}};
}
function componentCard(c){
  const d=state.designs.find(d=>d.id===c.designId);
  return `<article class="collection"><img style="width:100%;max-height:18rem;object-fit:contain" src="${esc(c.cropUrl||'/media/'+c.designId)}" alt="${esc(c.component)}"><h3>${esc(c.component)}</h3><p>${esc(c.characteristics)}</p><p>${esc(c.note)}</p><button class="button" onclick="detail('${c.designId}')">${esc(d?.title||'Original design')}</button></article>`;
}
const oldLibrary=library;
library=function(){if(!state.vault.componentSaves.length)return oldLibrary();return layout('<h1>Component <em>Library.</em></h1><div class="grid">'+state.vault.componentSaves.map(componentCard).join('')+'</div>')};
collections=function(){
 return layout(`<h1>Collections & <em>moodboards.</em></h1><div class="inputrow"><input id="collectionName" placeholder="Name a project or collection"><button class="button primary" onclick="createCollection()">Create collection</button></div><div class="grid">${state.vault.collections.map(p=>`<section class="collection"><h3>${esc(p.name)}</h3><p>${p.items.length} designs · ${p.componentIds?.length||0} components</p><p>${esc(p.direction||p.note)}</p><div class="tags">${p.items.map(id=>state.designs.find(d=>d.id===id)).filter(Boolean).map(d=>`<span class="tag">${esc(d.title)}</span>`).join('')}</div><button class="button" onclick="editBoard('${p.id}')">Edit moodboard</button> <a class="button" href="/api/projects/${p.id}/brief">Export brief</a></section>`).join('')||'<p>Create a collection to start a project moodboard.</p>'}</div>`);
};
function editBoard(id){
  const p=state.vault.collections.find(x=>x.id===id);
  const approved=state.designs.filter(d=>d.reviewStatus==='approved'||p.items.includes(d.id));
  const keywords=VaultRanking.tokens([p.name,p.direction].join(' '));
  const relevance=d=>[...keywords].filter(k=>JSON.stringify([d.tags,d.analysis]).toLowerCase().includes(k)).length;
  approved.sort((a,b)=>relevance(b)-relevance(a));
  document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="modal"><div class="modal-inner"><button class="close" onclick="$('#modal').remove()">×</button><h2>${esc(p.name)}</h2><label>Design direction<textarea id="direction">${esc(p.direction||p.note)}</textarea></label><label>Constraints and patterns to avoid<textarea id="constraints">${esc(p.constraints)}</textarea></label><h3>Design references</h3>${approved.map(d=>`<label style="display:block"><input name="boardDesign" type="checkbox" value="${esc(d.id)}" ${p.items.includes(d.id)?'checked':''}> ${esc(d.title)} ${d.reviewStatus==='approved'&&relevance(d)?' · recommended':''}</label>`).join('')||'<p>Approve designs to add references.</p>'}<h3>Saved components</h3>${state.vault.componentSaves.map(c=>`<label><input type="checkbox" name="boardComponent" value="${esc(c.id)}" ${p.componentIds?.includes(c.id)?'checked':''}>${esc(c.component)} · ${esc(c.note)}</label>`).join('')}<button class="button primary" id="saveBoard">Save moodboard</button></div></div>`);
  $('#saveBoard').onclick=async()=>{const selected=name=>[...document.querySelectorAll('[name='+name+']:checked')].map(el=>el.value);state.vault=(await post('/api/projects/'+id,{items:selected('boardDesign'),componentIds:selected('boardComponent'),direction:$('#direction').value,constraints:$('#constraints').value})).vault;$('#modal').remove();render()};
}
let searchSequence=0,searchTimer;
const originalExplore=explore;
explore=function(){
  const html=originalExplore().replace('query=this.value;render()','searchVault(this.value)').replace('filter=this.value;render()','filter=this.value;searchVault(query)');
  if(query)queueMicrotask(()=>searchVault(query));
  return html;
};
function searchVault(value){
  query=value;const sequence=++searchSequence;clearTimeout(searchTimer);
  if(!value.trim()){render();$('.search')?.focus();return}
  searchTimer=setTimeout(async()=>{
    if(page!=='explore')return;
    const results=$('.masonry');try{const data=await post('/api/search',{query:value,filter});if(sequence!==searchSequence||!results.isConnected)return;
    results.innerHTML=data.results.map(r=>r.type==='design'?card(state.designs.find(d=>d.id===r.id)):componentCard(state.vault.componentSaves.find(c=>c.id===r.id))).join('')||'<p>No matching references.</p>';results.setAttribute('aria-label',data.mode+' search results');
    }catch{if(sequence===searchSequence)results.innerHTML=filtered().map(card).join('')||'<p>No matching references.</p>'}
  },300);
}
const originalTaste=taste;
taste=function(){
  return originalTaste().replace(/Interpretation uses a conservative local fallback[^<]*/,'Specific feedback is interpreted with the configured model when available.').replace('</main>',`<button class="button" onclick="inspectEvidence()">Inspect feedback evidence</button></main>`);
};
async function inspectEvidence(){
  const data=await api('/api/interpretations');
  document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="modal"><div class="modal-inner"><button class="close" onclick="$('#modal').remove()">×</button><h2>Feedback evidence</h2>${Object.entries(data).reverse().map(([id,e])=>{const raw=state.vault.feedback.find(x=>x.id===id);return `<section><p>${esc(raw?.text||raw?.note)}</p><p>${esc(e.method)} · ${esc(e.model)}</p>${e.items.map(i=>`<p>${esc(i.dimension)} · ${i.sentiment>0?'prefer':'avoid'} ${esc(i.value||i.quote)} ${esc(i.context)}</p>`).join('')}<button class="button" onclick="toggleInterpretation('${id}',${!e.disabled})">${e.disabled?'Restore':'Exclude'} interpretation</button></section>`}).join('')||'<p>No interpreted feedback yet.</p>'}</div></div>`);
}
async function toggleInterpretation(id,disabled){await post('/api/interpretations/'+id,{disabled});$('#modal').remove();await loadDNA();await inspectEvidence()}

let feedTab='Recommended';
const baseFeed=forYou;
forYou=function(){
 const tabs=['Recommended','Latest','Exploratory','Favorites','Approved'];
 if(state.designs.some(d=>Number.isFinite(d.sourceTrend?.score)&&d.sourceTrend?.url))tabs.push('Trending');
 const controls='<div class="quick">'+tabs.map(t=>`<button class="button ${feedTab===t?'primary':''}" onclick="feedTab='${t}';render()">${t}</button>`).join('')+'</div>';
 let html=baseFeed().replace('<div class="section-title">Recommended for you</div>',controls);
 if(feedTab==='Recommended')return html;
 let list=[...state.designs];
 if(feedTab==='Latest')list.sort((a,b)=>Date.parse(b.capturedAt)-Date.parse(a.capturedAt));
 if(feedTab==='Approved')list=list.filter(d=>d.reviewStatus==='approved');
 if(feedTab==='Favorites')list=list.filter(d=>state.vault.favorites.includes(d.id));
 if(feedTab==='Exploratory')list=list.filter(d=>d.reviewStatus==='pending'&&scoreDesign(d).points<=0);
 if(feedTab==='Trending')list=list.filter(d=>Number.isFinite(d.sourceTrend?.score)&&d.sourceTrend.url).sort((a,b)=>b.sourceTrend.score-a.sourceTrend.score);
 return html.slice(0,html.indexOf(controls))+controls+'<div class="masonry">'+(list.map(card).join('')||'<p>No matching designs yet.</p>')+'</div></main></div>';
};
const evidenceTaste=taste;
taste=function(){
 const extra=(dna.learned||[]).map(s=>`<section class="analysis-item"><b>${esc(s.dimension)} · ${esc(s.value)}</b>${esc(s.context||'Across categories')} · ${s.explicit||0} explicit signals${s.conflicting?' · conflicting evidence':''}
 ${(s.evidence||[]).filter(e=>e.at).map(e=>`<div class="meta">${esc(new Date(e.at).toLocaleDateString())} · ${e.delta>0?'+':''}${esc(String(e.delta))}</div>`).join('')}${(s.examples||[]).map(id=>state.designs.find(d=>d.id===id)).filter(Boolean).map(d=>`<button class="button" onclick="detail('${d.id}')">${esc(d.title)} · ${esc(d.reviewStatus)}</button>`).join('')}</section>`).join('');
 return evidenceTaste().replace('</main>',extra+`<p><label>Feedback model <input id="feedbackModel" value="${esc(state.vault.settings.feedbackModel||'openai/gpt-5.6-sol')}"></label> <button class="button" onclick="setFeedbackModel()">Save model</button></p><p class="meta">Use a model available through your configured Codex login, or enter local for deterministic interpretation.</p></main>`);
};
async function setFeedbackModel(){const model=$('#feedbackModel').value.trim();if(!model)return;state.vault=(await post('/api/settings',{feedbackModel:model})).vault;render()}
