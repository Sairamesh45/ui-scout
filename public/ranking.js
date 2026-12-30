(function(global){
const stop=new Set('the and with from this that into your have uses using with its very observed interface design page website layout observed apps app application applications'.split(' '));
function tokens(value){return new Set(String(value||'').toLowerCase().match(/[a-z0-9#]+/g)?.filter(x=>x.length>2&&!stop.has(x))||[])}
function similarity(a,b){let x=tokens(a),y=tokens(b);if(!x.size||!y.size)return 0;let n=0;for(const t of x)if(y.has(t))n++;return n/Math.sqrt(x.size*y.size)}
function field(d,key){let a=d.analysis||{};return ({style:a.style,category:a.category,tags:(d.tags||[]).join(' '),palette:(a.colorPalette||[]).join(' '),typography:a.typography,layout:a.layout,spacing:a.spacingDensity,navigation:a.navigation,components:a.components,animation:a.animationInteraction,radius:a.borderRadius,shadows:a.shadowsElevation,theme:(d.tags||[]).join(' '),minimal:(d.tags||[]).join(' ')})[key]||''}
function applies(d,s){
 if(!s.context)return true;
 const exclude=/^(non[- ]|outside |except )/i.test(s.context);
 const ctx=s.context.replace(/^(non[- ]|outside |except )/i,'');
 return (similarity(ctx,[d.analysis?.category,...(d.tags||[])].join(' '))>0)!==exclude;
}
function rank(d,signals){let score=0,reasons=[];const applicable=(signals||[]).filter(s=>s.score&&s.value&&applies(d,s));for(const s of applicable){if(!s.context&&applicable.some(other=>other.context&&other.dimension===s.dimension&&similarity(other.value,s.value)>.7))continue;let m=similarity(s.value,field(d,s.dimension));if(m<.2)continue;let amount=Math.max(-3,Math.min(3,s.score))*m;score+=amount;reasons.push({dimension:s.dimension,contribution:Math.round(amount*100)/100,confidence:s.confidence,evidenceCount:s.evidenceCount})}return {score:Math.round(score*100)/100,reasons:reasons.sort((a,b)=>Math.abs(b.contribution)-Math.abs(a.contribution)).slice(0,3)}}
const api={tokens,similarity,rank};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.VaultRanking=api;
})(typeof globalThis!=='undefined'?globalThis:this);
