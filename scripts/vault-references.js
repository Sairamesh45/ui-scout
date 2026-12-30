const path=require('node:path');
const {spawn}=require('node:child_process');
const {rank}=require('../public/ranking');
const root=path.resolve(__dirname,'..');
function reference(d){return {...d,screenshotPath:path.join(root,'ui-scout','screenshots',path.basename(d.screenshot))}}
function componentReference(c,designs){
  const d=designs.find(x=>x.id===c.designId);
  return {...c,sourceUrl:d?.sourceUrl,attribution:d?.attribution,screenshotPath:d&&reference(d).screenshotPath,cropPath:c.region?path.join(root,'ui-scout','components',c.id+'.png'):null};
}
function projectView(p,designs,components,profile){
  const references=designs.filter(d=>p.items.includes(d.id)&&d.reviewStatus==='approved').map(reference);
  return {...p,references,components:components.filter(c=>p.componentIds?.includes(c.id)).map(c=>componentReference(c,designs)),preferences:profile.learned||[]};
}
function brief(p){
  return ['# '+p.name,'## Design direction',p.direction||'No direction supplied.','## Constraints and patterns to avoid',p.constraints||'No project constraints supplied.','## Approved references',...p.references.map(d=>[d.title,d.sourceUrl,'Creator: '+(d.attribution?.creator||'Unspecified'),d.screenshotPath,...['colorPalette','typography','layout','components','visualHierarchy'].map(k=>k+': '+(d.analysis[k]||'Unspecified'))].join('\n')),'## Saved components',...p.components.map(c=>[c.component,c.sourceUrl,c.attribution?.creator,c.cropPath,c.screenshotPath,c.characteristics,c.note].filter(Boolean).join('\n')),'## Preference evidence',...p.preferences.map(s=>s.dimension+' — '+s.value+' ('+s.score+', '+s.confidence+' confidence'+(s.context?', '+s.context:'')+')')].join('\n\n');
}
function embed(query,documents){
  return new Promise((resolve,reject)=>{
    const proc=spawn('python',[path.join(__dirname,'semantic-search.py')],{windowsHide:true,timeout:15000,stdio:['pipe','pipe','ignore']});
    let out='';proc.stdout.on('data',d=>out+=d);proc.on('error',reject);proc.stdin.on('error',reject);
    proc.on('close',code=>{try{if(code)throw Error('Embedding model unavailable');const scores=JSON.parse(out);if(scores.length!==documents.length||!scores.every(Number.isFinite))throw Error('Invalid scores');resolve(scores)}catch(e){reject(e)}});
    proc.stdin.end(JSON.stringify({query,documents}));
  });
}
async function search(query,designs,components,profile,filter){
  const docs=designs.map(d=>({id:d.id,type:'design',design:d,text:[d.title,...d.tags,d.analysis.category,d.analysis.style,d.analysis.layout,d.analysis.components].join(' ')}));
  for(const c of components){const d=designs.find(x=>x.id===c.designId);if(d)docs.push({id:c.id,type:'component',design:d,text:[c.component,c.note,c.characteristics,d.title,...d.tags].join(' ')})}
  const selected=docs.filter(x=>!filter||filter==='all'||x.design.tags.includes(filter));
  let mode='embedding',scores;
  try{scores=await embed(query,selected.map(x=>x.text))}catch{mode='local';const terms=query.toLowerCase().split(/\s+/).filter(Boolean);scores=selected.map(x=>terms.every(t=>x.text.toLowerCase().includes(t))?1:0)}
  return {mode,results:selected.map((x,i)=>({id:x.id,type:x.type,score:scores[i]+(/usually approve|my taste|my preferences/i.test(query)?rank(x.design,profile.learned).score*.05:0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score)};
}
module.exports={reference,componentReference,projectView,brief,search};

