// Conservative, inspectable fallback: only assign sentiment to named attributes.
const dimensions={palette:/\b(colou?rs?|palette|contrast)\b/i,typography:/\b(typography|fonts?|typeface|type hierarchy)\b/i,layout:/\b(layout|composition)\b/i,spacing:/\b(spacing|whitespace|density|clutter(?:ed)?)\b/i,navigation:/\b(navigation|navbar|sidebar|nav)\b/i,components:/\b(components?|buttons?|cards?|forms?|modals?)\b/i,animation:/\b(animation|motion|microinteractions?)\b/i,radius:/\b(radius|rounded|corners?)\b/i,shadows:/\b(shadows?|depth|elevation)\b/i,theme:/\b(dark|light)\b/i,minimal:/\b(minimal(?:ism|ist)?)\b/i};
function concreteTrait(dimension,quote){
  const traits={palette:/\b(?:neutral|muted|saturated|pastel|monochrome|blue|red|green|high contrast|low contrast)\b/i,typography:/\b(?:serif|sans[- ]serif|monospace|grotesk|large type|small type)\b/i,layout:/\b(?:grid|split[- ]screen|two[- ]column|centered|asymmetric)\b/i,spacing:/\b(?:generous|tight|spacious|dense|cluttered|compact)\b/i,navigation:/\b(?:sidebar|navbar|breadcrumb|tab bar)\b/i,components:/\b(?:buttons?|cards?|forms?|modals?)\b/i,theme:/\b(?:dark|light)\b/i,minimal:/\bminimal\w*\b/i,radius:/\b(?:rounded|square|sharp)\b/i,shadows:/\b(?:subtle|soft|flat|deep)\b/i,animation:/\b(?:spring|fade|slide|bounce|subtle motion)\b/i};
  return quote.match(traits[dimension]||/(?!)/)?.[0]||null;
}
function interpret(text){
  const out=[];
  let previous=[];
  for(const raw of String(text||'').split(/\b(?:but|however|whereas|although)\b|[.;!?]/i)){
    const quote=raw.trim().replace(/^,\s*|,\s*$/g,'');
    const negative=/\b(hate|dislike|avoid|bad|distracting|cluttered|too\s+(?:dense|busy|cluttered)|don['’]t like|do not like|not\s+(?:good|great))\b/gi;
    const neg=negative.test(quote);
    const pos=/\b(love|like|amazing|excellent|great|prefer|beautiful|good)\b/i.test(quote.replace(negative,''));
    if(neg===pos)continue;
    const context=(quote.match(/\b(?:in|for)\s+(?:a |an |the )?([\w -]+)$/i)||[])[1]||null;
    let keys=Object.entries(dimensions).filter(([,re])=>re.test(quote)).map(([key])=>key);
    if(!keys.length&&/\b(it|this|that)\b/i.test(quote))keys=previous;
    for(const dimension of keys)out.push({dimension,sentiment:neg?-1:1,context,quote,method:'deterministic',confidence:'low'});
    previous=keys;
  }
  return out;
}
module.exports={interpret,concreteTrait};
