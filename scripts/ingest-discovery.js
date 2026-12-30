/*
 * The only supported writer for new UI Scout discoveries.
 * Usage: node scripts/ingest-discovery.js path\to\discovery.json
 * The screenshot must already exist in ui-scout/screenshots and the record's
 * screenshot value must be ../screenshots/<filename>.
 */
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const library = path.join(root, 'ui-scout', 'library', 'designs.json');
const queue = path.join(root, 'ui-scout', 'library', 'review-queue.json');
const lock = path.join(root, 'ui-scout', 'library', '.designs.lock');
const input = process.argv[2];
if (!input) throw new Error('Usage: node scripts/ingest-discovery.js <record.json>');
function read(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
function atomic(file, data) { const temp = `${file}.${process.pid}.${Date.now()}.tmp`; fs.writeFileSync(temp, JSON.stringify(data, null, 2)); fs.renameSync(temp, file); }
function acquire() { for (let i=0;i<100;i++) { try { return fs.openSync(lock, 'wx'); } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,100); } } throw new Error('Design library is busy; do not run concurrent research sessions.'); }
const fd=acquire();
try {
  const record=read(path.resolve(input));
  const required=['id','title','sourceUrl','sourceType','attribution','capturedAt','screenshot','reviewStatus','tags','analysis'];
  const missing=required.filter(k=>record[k]===undefined || record[k]===null); if(missing.length) throw new Error(`Missing fields: ${missing.join(', ')}`);
  if(record.reviewStatus!=='pending') throw new Error('New discoveries must enter the review queue as pending.');
  const image=path.resolve(root,'ui-scout','screenshots',path.basename(record.screenshot));
  if(!image.startsWith(path.join(root,'ui-scout','screenshots')) || !fs.existsSync(image) || fs.statSync(image).size===0) throw new Error('Verified screenshot is required before ingestion.');
  const designs=JSON.parse(fs.readFileSync(library,'utf8')); const normalized=record.sourceUrl.replace(/\/$/,'').toLowerCase();
  if(designs.some(d=>d.id===record.id || d.sourceUrl.replace(/\/$/,'').toLowerCase()===normalized)) throw new Error('Duplicate ID or source URL; record was not ingested.');
  record.visualFingerprint=require('./visual-duplicates').checkVisual(image,designs);
  designs.push(record); atomic(library,designs);
  const counts={pending:0,approved:0,rejected:0,'saved-for-later':0}; designs.forEach(d=>counts[d.reviewStatus]=(counts[d.reviewStatus]||0)+1);
  atomic(queue,{schemaVersion:1,updatedAt:new Date().toISOString(),pending:designs.filter(d=>d.reviewStatus==='pending').map(d=>d.id),counts});
  console.log(JSON.stringify({ok:true,id:record.id,designs:designs.length,pending:counts.pending}));
} finally { fs.closeSync(fd); try { fs.unlinkSync(lock); } catch {} }
