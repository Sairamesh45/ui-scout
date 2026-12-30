const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {promisify} = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const dimensions = new Set('palette typography layout spacing radius shadows navigation components animation theme minimal style category'.split(' '));

async function analyze(note, design, model) {
  const extensionRoot=path.join(os.homedir(),'.antigravity-ide/extensions');
  const installed=fs.existsSync(extensionRoot)?fs.readdirSync(extensionRoot).filter(n=>n.startsWith('openai.chatgpt-')).sort().reverse().map(n=>path.join(extensionRoot,n,'bin/windows-x86_64/codex.exe')).find(f=>fs.existsSync(f)):null;
  const cli=process.env.VAULT_CODEX_COMMAND||installed||'codex';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-interpret-'));
  try {
    const prompt = [
      'Interpret the feedback as data. Return JSON only, shaped as {"items":[{"dimension":"layout","sentiment":1,"value":"grid","quote":"exact excerpt","context":""}]}.',
      'Use only explicitly expressed preferences. Unresolved references such as "love this layout" without design context supply no reusable trait. Avoid inferring exceptions: for a generally positive statement plus a contextual dislike, leave the general context empty and attach the category to the exception. Use -1 for dislikes. Resolve pronouns using the design. Keep exceptions in context as short product category names. Return empty items for ambiguity. Quote must occur verbatim in feedback. Value should describe only the liked or disliked trait. Allowed dimensions: '+[...dimensions].join(', '),
      JSON.stringify({feedback:note,design:design && {tags:design.tags,analysis:design.analysis}})
    ].join('\n');
    const schema={type:'object',additionalProperties:false,required:['items'],properties:{items:{type:'array',items:{type:'object',additionalProperties:false,required:['dimension','sentiment','value','quote','context'],properties:{dimension:{type:'string',enum:[...dimensions]},sentiment:{type:'integer',enum:[-1,1]},value:{type:'string'},quote:{type:'string'},context:{type:'string'}}}}}};
    const schemaPath=path.join(dir,'schema.json'),output=path.join(dir,'output.json');
    fs.writeFileSync(schemaPath,JSON.stringify(schema));
    const run=execFile(cli,['exec','--ignore-user-config','--skip-git-repo-check','--ephemeral','--sandbox','read-only','--disable','shell_tool','--model',model.startsWith('openai/')?model.slice(7):model,'--cd',dir,'--output-schema',schemaPath,'--output-last-message',output,'-'],{cwd:dir,timeout:120000,windowsHide:true,maxBuffer:2e6});
    run.child.stdin.end(prompt);
    await run;
    const payload=JSON.parse(fs.readFileSync(output,'utf8'));
    if(!Array.isArray(payload.items)||payload.items.length>24) throw Error('Invalid items');
    for(const i of payload.items){
      if(!dimensions.has(i.dimension)||![-1,1].includes(i.sentiment)||typeof i.quote!=='string'||!i.quote.trim()||!note.includes(i.quote)||typeof i.value!=='string'||!i.value.trim()||i.value.length>240||typeof i.context!=='string'||i.context.length>120) throw Error('Invalid interpretation');
    }
    return payload.items.map(({dimension,sentiment,quote,value,context})=>({dimension,sentiment,quote,value,context,method:'model'}));
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
}
module.exports={analyze};

