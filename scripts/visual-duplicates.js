const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
function imageTool(request){
  return JSON.parse(execFileSync('python',[path.join(__dirname,'image-tools.py')],{input:JSON.stringify(request),encoding:'utf8',timeout:30000,windowsHide:true}));
}
function similar(a,b){
  let bits=BigInt('0x'+a.hash)^BigInt('0x'+b.hash),distance=0;
  while(bits){bits&=bits-1n;distance++}
  const colorDistance=a.colors.reduce((sum,v,i)=>sum+Math.abs(v-b.colors[i]),0)/a.colors.length;
  return distance<=5 && colorDistance<=12;
}
function checkVisual(image,designs){
  const legacy=designs.filter(d=>!d.visualFingerprint && fs.existsSync(path.join(path.dirname(image),path.basename(d.screenshot))));
  const [candidate,...others]=imageTool({op:'hash',files:[image,...legacy.map(d=>path.join(path.dirname(image),path.basename(d.screenshot)))]});
  const known=new Map(legacy.map((d,i)=>[d.id,others[i]]));
  for(const d of designs){const fingerprint=d.visualFingerprint||known.get(d.id);if(fingerprint&&similar(candidate,fingerprint))throw Error('Visually duplicates '+d.id)}
  return candidate;
}
module.exports={imageTool,checkVisual};

