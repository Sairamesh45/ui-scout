const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { execFileSync } = require('child_process');

const root = __dirname;
const vaultDir = path.join(root, 'design-vault-data');
const vaultFile = path.join(vaultDir, 'vault.json');
const sourceFile = path.join(root, 'ui-scout', 'library', 'designs.json');
const queueFile = path.join(root, 'ui-scout', 'library', 'review-queue.json');
const feedbackFile = path.join(root, 'ui-scout', 'preferences', 'feedback.jsonl');
const historyFile = path.join(root, 'ui-scout', 'logs', 'research-history.jsonl');
const schedulerIdFile = path.join(vaultDir, 'scheduler.json');
const openClawCmd = path.join(process.env.APPDATA || '', 'npm', 'openclaw.cmd');
const openClawHome = path.join(process.env.APPDATA || '', 'SPB_Data');
fs.mkdirSync(vaultDir, { recursive: true });

function readJSON(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if(e.code==='ENOENT')return fallback;throw e; } }
function writeJSON(file, value) { const temp=`${file}.${process.pid}.${Date.now()}.tmp`; fs.writeFileSync(temp, JSON.stringify(value, null, 2)); fs.renameSync(temp, file); }
function initialVault() {
  return { schemaVersion: 1, collections: [], favorites: [], componentSaves: [], feedback: [], settings: { frequency: 60, paused: false, theme: 'dark' }, activity: [{ at: new Date().toISOString(), type: 'import', message: 'Imported verified UI Scout discoveries' }] };
}
function getVault() { return readJSON(vaultFile, initialVault()); }
function saveVault(vault) { writeJSON(vaultFile, vault); }
function getDesigns() { return readJSON(sourceFile, []); }
function queue() {
  const designs = getDesigns();
  const counts = { pending: 0, approved: 0, rejected: 0, 'saved-for-later': 0 };
  designs.forEach(d => { counts[d.reviewStatus] = (counts[d.reviewStatus] || 0) + 1; });
  const record = { schemaVersion: 1, updatedAt: new Date().toISOString(), pending: designs.filter(d => d.reviewStatus === 'pending').map(d => d.id), counts };
  return record;
}
function mime(file) { return ({ '.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.svg':'image/svg+xml' })[path.extname(file).toLowerCase()] || 'application/octet-stream'; }
function json(res, status, value) { res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'}); res.end(JSON.stringify(value)); }
function body(req) { return new Promise((resolve, reject) => { let d=''; req.on('data', c => { d += c; if(d.length > 1e6) req.destroy(); }); req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch(e) { reject(e); } }); }); }
function log(vault, type, message) { vault.activity.unshift({ at: new Date().toISOString(), type, message }); vault.activity = vault.activity.slice(0, 30); }
function mediaPath(id) { const item = getDesigns().find(d => d.id === id); return item ? path.resolve(root, 'ui-scout', 'screenshots', path.basename(item.screenshot)) : null; }
function rebuildPreferences() { try { execFileSync(process.execPath,[path.join(root,'scripts','rebuild-preferences.js')],{cwd:root,stdio:'ignore'}); } catch (error) { console.error('Preference rebuild failed:',error.message); } }
function schedulerId() { return readJSON(schedulerIdFile, {}).id || null; }
function claw(args) { return new Promise((resolve,reject) => { if(!fs.existsSync(openClawCmd)) return reject(new Error('Existing OpenClaw command was not found.')); const psQuote=a=>`'${String(a).replace(/'/g,"''")}'`; const command=`$env:HOME=${psQuote(openClawHome)}; & ${psQuote(openClawCmd)} ${args.map(psQuote).join(' ')}`; const p=spawn('powershell.exe',['-NoProfile','-Command',command],{cwd:root,env:process.env,windowsHide:true}); let out='',err=''; p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>{if(code) return reject(new Error(err||out||`OpenClaw exited ${code}`)); try{resolve(JSON.parse(out));}catch{reject(new Error(`Unexpected OpenClaw response: ${out||err}`));}}); }); }
let schedulerCache=null, schedulerNext=0, schedulerPending=null, schedulerFailures=0;
async function schedulerState(force=false) { const id=schedulerId(); if(!id) return {configured:false,reason:'No Design Vault automation has been registered.'}; if(schedulerPending) return schedulerPending; if(!force && schedulerCache && Date.now()<schedulerNext) return schedulerCache; schedulerPending=(async()=>{ try { const list=await claw(['cron','list','--all','--json']); const job=(list.jobs||[]).find(x=>x.id===id); schedulerFailures=0; schedulerCache={configured:!!job,id,available:true,reason:job?null:'Registered job missing from OpenClaw',enabled:!!job?.enabled,running:!!job?.state?.runningAtMs,frequency:job?.schedule?.everyMs ? Math.round(job.schedule.everyMs/60000) : null,nextRun:job?.nextRunAtMs?new Date(job.nextRunAtMs).toISOString():null,lastRun:job?.lastRunAtMs?new Date(job.lastRunAtMs).toISOString():null,lastStatus:job?.lastRunStatus||null,job}; schedulerNext=Date.now()+60000; } catch (error) { schedulerFailures++; schedulerCache={configured:true,available:false,id,reason:`OpenClaw gateway unavailable: ${error.message}`}; schedulerNext=Date.now()+Math.min(300000,30000*2**Math.min(schedulerFailures-1,4)); } return schedulerCache; })(); try{return await schedulerPending}finally{schedulerPending=null} }

const refs=require('./scripts/vault-references');
const {interpret}=require('./scripts/contextual-feedback');
const {analyze}=require('./scripts/model-feedback');
const interpretationsFile=path.join(root,'ui-scout/preferences/interpretations.json');
const profile=()=>readJSON(path.join(root,'ui-scout/preferences/weights.json'),{learned:[],explorationFraction:.2});
const interpretations=()=>readJSON(interpretationsFile,{});
let interpreting=false,feedbackPending=false;
async function processFeedback(){
  if(interpreting){feedbackPending=true;return}
  interpreting=true;
  try{
    const events=fs.existsSync(feedbackFile)?fs.readFileSync(feedbackFile,'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse):[];
    for(const event of events){
      const note=event.text||event.note;
      if(!note||!event.id||interpretations()[event.id])continue;
      const model=process.env.VAULT_FEEDBACK_MODEL||getVault().settings.feedbackModel||'openai/gpt-5.6-sol';
      let items,method;
      try{if(model==='local')throw Error();items=await analyze(note,getDesigns().find(d=>d.id===event.designId),model);method='model'}
      catch{items=interpret(note);method='deterministic'}
      const store=interpretations();store[event.id]={...store[event.id],model,method,items};writeJSON(interpretationsFile,store);rebuildPreferences();
    }
  } finally {interpreting=false;if(feedbackPending){feedbackPending=false;queueFeedback()}}
}
function queueFeedback(){setImmediate(()=>processFeedback().catch(e=>console.error('Feedback interpretation failed:',e.name)))}
queueFeedback();
async function api(req, res, parts) {
  const method=req.method,dataBody=method==='POST'?await body(req):{},vault=getVault();
  if (method === 'GET' && parts[1] === 'bootstrap') return json(res, 200, { designs:getDesigns(), vault, queue:queue(), scheduler:await schedulerState() });
  if (method === 'GET' && parts[1] === 'preferences') return json(res,200,readJSON(path.join(root,'ui-scout','preferences','weights.json'),{learned:[],explorationFraction:.2}));
  if(method==='GET'&&parts[1]==='interpretations')return json(res,200,interpretations());
  if(method==='POST'&&parts[1]==='interpretations'){
    const store=interpretations(),item=store[parts[2]];if(!item||typeof dataBody.disabled!=='boolean')return json(res,400,{error:'Invalid interpretation'});
    item.disabled=dataBody.disabled;writeJSON(interpretationsFile,store);rebuildPreferences();return json(res,200,item);
  }
  const designs=getDesigns();
  if(method==='GET'&&parts[1]==='agent-library')return json(res,200,{profile:profile(),approvedDesigns:designs.filter(d=>d.reviewStatus==='approved').map(refs.reference),components:vault.componentSaves.map(c=>refs.componentReference(c,designs)),projects:vault.collections.map(p=>refs.projectView(p,designs,vault.componentSaves,profile())),rejectedPatterns:profile().learned.filter(p=>p.score<0)});
  if(method==='POST'&&parts[1]==='search')return json(res,200,await refs.search(String(dataBody.query||'').slice(0,400),designs,vault.componentSaves,profile(),dataBody.filter));
  if(parts[1]==='projects'){
    const p=vault.collections.find(p=>p.id===parts[2]);if(!p)return json(res,404,{error:'Unknown project'});
    if(method==='GET'&&parts[3]==='brief'){res.writeHead(200,{'Content-Type':'text/markdown; charset=utf-8','Content-Disposition':'attachment; filename="design-brief.md"'});return res.end(refs.brief(refs.projectView(p,designs,vault.componentSaves,profile())))}
    if(method==='POST'){
      const {direction,constraints,items,componentIds}=dataBody;
      if(!Array.isArray(items)||!Array.isArray(componentIds)||items.some(id=>!designs.some(d=>d.id===id&&(p.items.includes(id)||d.reviewStatus==='approved')))||componentIds.some(id=>!vault.componentSaves.some(c=>c.id===id)))return json(res,400,{error:'Unknown or unapproved reference'});
      Object.assign(p,{direction:String(direction||'').slice(0,4000),constraints:String(constraints||'').slice(0,4000),items:[...new Set(items)],componentIds:[...new Set(componentIds)]});saveVault(vault);return json(res,200,{vault});
    }
  }
  if (method === 'POST' && parts[1] === 'design' && parts[3] === 'status') {
    const d = getDesigns().find(x => x.id === parts[2]); const data = dataBody; if(!d || !['pending','approved','rejected','saved-for-later'].includes(data.status)) return json(res,400,{error:'Invalid design or status'});
    const lock=path.join(path.dirname(sourceFile),'.designs.lock');let fd;
    try{fd=fs.openSync(lock,'wx')}catch(e){if(e.code==='EEXIST')return json(res,409,{error:'Discovery ingestion in progress. Retry this review.'});throw e}
    let target;try{const designs=JSON.parse(fs.readFileSync(sourceFile,'utf8'));target=designs.find(x=>x.id===parts[2]);target.reviewStatus=data.status;writeJSON(sourceFile,designs);writeJSON(queueFile,queue())}finally{fs.closeSync(fd);fs.unlinkSync(lock)}; const note={ id:crypto.randomUUID(), designId:d.id, type:'status', status:data.status, text:data.text||'', at:new Date().toISOString() }; vault.feedback.unshift(note); fs.appendFileSync(feedbackFile,JSON.stringify(note)+'\n'); rebuildPreferences(); queueFeedback(); log(vault,'review',`${d.title} marked ${data.status}`); saveVault(vault); return json(res,200,{design:target,queue:queue(),vault});
  }
  if (method === 'POST' && parts[1] === 'design' && parts[3] === 'favorite') { const id=parts[2], i=vault.favorites.indexOf(id); if(i>=0) vault.favorites.splice(i,1); else vault.favorites.push(id); const note={id:crypto.randomUUID(),type:'favorite',designId:id,value:i<0,at:new Date().toISOString()}; vault.feedback.unshift(note);fs.appendFileSync(feedbackFile,JSON.stringify(note)+'\n');rebuildPreferences(); queueFeedback(); log(vault,'favorite',`${i>=0?'Removed':'Added'} a favorite`); saveVault(vault); return json(res,200,{vault}); }
  if (method === 'POST' && parts[1] === 'design' && parts[3] === 'component') { const data=dataBody; const entry={id:crypto.randomUUID(),designId:parts[2],component:data.component||'General',note:data.note||'',at:new Date().toISOString()}; const source=designs.find(d=>d.id===parts[2]);if(!source)return json(res,404,{error:'Unknown design'});
    Object.assign(entry,{sourceUrl:source.sourceUrl,attribution:source.attribution,originalScreenshot:source.screenshot,characteristics:String(data.characteristics||'').slice(0,1000)});
    if(data.region){if(!['x','y','w','h'].every(k=>Number.isSafeInteger(data.region[k]))||data.region.w<=0||data.region.h<=0)return json(res,400,{error:'Invalid screenshot rectangle'});const dir=path.join(root,'ui-scout/components');fs.mkdirSync(dir,{recursive:true});
      try{require('./scripts/visual-duplicates').imageTool({op:'crop',file:mediaPath(source.id),region:data.region,output:path.join(dir,entry.id+'.png')})}catch{return json(res,400,{error:'Could not crop this screenshot region'})}
      entry.region=data.region;entry.cropUrl='/component-media/'+entry.id;
    }
    vault.componentSaves.unshift(entry); fs.appendFileSync(feedbackFile,JSON.stringify({...entry,type:'component-save',weight:2})+'\n');rebuildPreferences(); queueFeedback(); log(vault,'component',`Saved ${entry.component} reference`); saveVault(vault); return json(res,200,{vault}); }
  if (method === 'POST' && parts[1] === 'collections' && parts[3] === 'items') { const data=dataBody, c=vault.collections.find(x=>x.id===parts[2]); if(!c) return json(res,404,{error:'Collection not found'}); if(!c.items.includes(data.designId)) c.items.push(data.designId); saveVault(vault); return json(res,200,{vault}); }
  if (method === 'POST' && parts[1] === 'collections' && parts.length === 2) { const data=dataBody; const c={id:crypto.randomUUID(),name:String(data.name||'Untitled collection').slice(0,80),note:String(data.note||'').slice(0,300),items:[],createdAt:new Date().toISOString()}; vault.collections.unshift(c); log(vault,'collection',`Created ${c.name}`); saveVault(vault); return json(res,201,{collection:c,vault}); }
  if (method === 'POST' && parts[1] === 'settings') { const data=dataBody; vault.settings={...vault.settings,...data}; log(vault,'settings',vault.settings.paused?'Research scheduler paused':'Research scheduler settings updated'); saveVault(vault); return json(res,200,{vault}); }
  if (method === 'POST' && parts[1] === 'feedback') { const data=dataBody; const entry={id:crypto.randomUUID(),type:'note',text:String(data.text||'').slice(0,800),at:new Date().toISOString()}; vault.feedback.unshift(entry); fs.appendFileSync(feedbackFile,JSON.stringify(entry)+'\n'); rebuildPreferences(); queueFeedback(); log(vault,'feedback','Saved preference feedback'); saveVault(vault); return json(res,200,{vault}); }
  if (method === 'POST' && parts[1] === 'scheduler') { const data=dataBody; const id=schedulerId(); if(!id) return json(res,409,{error:'No Design Vault scheduler is registered.'}); if(data.action==='pause') await claw(['cron','disable',id,'--json']); else if(data.action==='resume') await claw(['cron','enable',id,'--json']); else if(data.action==='run') await claw(['cron','run',id,'--json']); else if(data.action==='frequency') { const n=Number(data.frequency); if(![30,60,120,240].includes(n)) return json(res,400,{error:'Unsupported frequency'}); await claw(['cron','edit',id,'--every',`${n}m`,'--json']); } else return json(res,400,{error:'Unsupported scheduler action'}); const latest=getVault();log(latest,'scheduler',`OpenClaw scheduler: ${data.action}`);saveVault(latest);return json(res,200,{scheduler:await schedulerState(true),vault:latest}); }
  return json(res,404,{error:'Not found'});
}
const server=http.createServer(async(req,res)=>{ try {
  const u=new URL(req.url,'http://localhost'); const pathname=decodeURIComponent(u.pathname);
  if(req.method==='POST'&&req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return json(res,403,{error:'Local requests only'});
  if(pathname.startsWith('/component-media/')){const id=pathname.split('/')[2];if(!getVault().componentSaves.some(c=>c.id===id&&c.region))return json(res,404,{});const file=path.join(root,'ui-scout/components',id+'.png');if(!fs.existsSync(file))return json(res,404,{});res.writeHead(200,{'Content-Type':'image/png'});return fs.createReadStream(file).pipe(res)}
  if(pathname.startsWith('/api/')) return await api(req,res,pathname.split('/').filter(Boolean));
  if(pathname.startsWith('/media/')) { const file=mediaPath(pathname.split('/')[2]); if(!file || !fs.existsSync(file)) {res.writeHead(404);return res.end('Not found');} res.writeHead(200,{'Content-Type':mime(file),'Cache-Control':'public, max-age=86400'});return fs.createReadStream(file).pipe(res); }
  let file=path.join(root,'public',pathname==='/'?'index.html':pathname); if(!file.startsWith(path.join(root,'public')) || !fs.existsSync(file)) file=path.join(root,'public','index.html'); res.writeHead(200,{'Content-Type':mime(file)}); fs.createReadStream(file).pipe(res);
} catch(e) { json(res,500,{error:e.message}); } });
const port=process.env.PORT||4173; server.listen(port,'127.0.0.1',()=>console.log(`Design Vault at http://127.0.0.1:${port}`));
