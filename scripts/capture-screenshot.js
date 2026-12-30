// Independent raw screenshot capture; never invokes OpenClaw screenshot description.
const {spawnSync}=require('child_process'); const fs=require('fs'); const path=require('path'); const os=require('os');
const url=process.argv[2], name=process.argv[3];
if(!url || !/^https?:\/\//i.test(url) || !/^[a-zA-Z0-9_-]+\.png$/.test(name||'')) throw Error('Usage: node scripts/capture-screenshot.js <http(s) URL> <filename.png>');
const browser='C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe';
if(!fs.existsSync(browser)) throw Error('Brave not found');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'ui-scout-capture-'));
const output=path.join(__dirname,'..','ui-scout','screenshots',name);
try { const result=spawnSync(browser,['--headless=new','--disable-gpu','--no-first-run','--disable-sync',`--user-data-dir=${profile}`,'--window-size=1440,1000','--virtual-time-budget=10000',`--screenshot=${output}`,url],{timeout:60000,windowsHide:true,encoding:'utf8'}); if(result.error||result.status!==0||!fs.existsSync(output)||fs.statSync(output).size<1000) throw Error(result.error?.message||result.stderr||'Capture failed'); console.log(JSON.stringify({url,output,bytes:fs.statSync(output).size})); } finally { try{fs.rmSync(profile,{recursive:true,force:true})}catch{} }
