'use strict';
// Flow: sequential text prompts. The model output is never executed.
const assert=require('node:assert/strict');
const {loadAndroid,fakeDocument}=require('./test-helpers');

const ids=['flow-steps','flow-run','flow-stop','flow-status','flow-results'];
const doc=fakeDocument(ids);
const calls=[];
const ctx=loadAndroid('flow.js',{
  document:doc,
  state:{active:'openai',cfg:{openai:{model:'gpt-4o',key:'k'}}},
  window:{confirm:()=>true},
  rtCall:async(provider,cfg,messages)=>{calls.push(messages);return 'wynik '+messages.length;},
});

(async()=>{
  const steps=doc.getElementById('flow-steps'),run=doc.getElementById('flow-run'),
        status=doc.getElementById('flow-status'),results=doc.getElementById('flow-results');

  // Too many steps -> refused, nothing executed.
  steps.value='a\nb\nc\nd\ne\nf';
  await run.fire('click');
  assert.match(status.textContent,/1 do 5 krok/);
  assert.equal(calls.length,0);

  // No provider -> refused.
  steps.value='a';
  ctx.state.active=null;
  await run.fire('click');
  assert.match(status.textContent,/Najpierw podłącz dostawcę/);
  assert.equal(calls.length,0);

  // Normal run -> one call per step, results rendered as text.
  ctx.state.active='openai';
  steps.value='krok jeden\nkrok dwa';
  await run.fire('click');
  assert.equal(calls.length,2);
  assert.equal(results.children.length,2);
  assert.match(results.children[0].textContent,/krok jeden/);
  assert.match(status.textContent,/Zakończono/);

  // The model answer is rendered as text content, never as markup.
  assert.equal(results.children[0].children.length,0);
  console.log('ok - test-flow');
})().catch(e=>{console.error(e);process.exit(1);});
