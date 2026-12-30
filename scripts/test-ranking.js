const assert=require('assert'),{rank}=require('../public/ranking');
const signals=[{dimension:'layout',value:'generous grid layout with sidebar',score:3,confidence:'low',evidenceCount:1,examples:['source']}];
const similar={id:'different',analysis:{layout:'generous grid layout with sidebar'},tags:[]},unrelated={id:'other',analysis:{layout:'centered single column hero'},tags:[]};
assert(rank(similar,signals).score>rank(unrelated,signals).score);assert.equal(rank(similar,[]).score,0);assert.equal(rank(similar,signals).reasons[0].dimension,'layout');console.log('PASS: related designs rank higher; empty evidence remains neutral');
const contextual=[{dimension:'animation',value:'spring transition',score:3},{dimension:'animation',value:'spring transition',score:-3,context:'productivity app'}];
assert(rank({tags:['productivity'],analysis:{animationInteraction:'spring transition'}},contextual).score<0);
assert(rank({tags:['entertainment'],analysis:{animationInteraction:'spring transition'}},contextual).score>0);
console.log('PASS: context-specific preference overrides general evidence only for matching designs');
