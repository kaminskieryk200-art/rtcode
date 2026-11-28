'use strict';
async function loadSynced(client){
 await client.access();const uid=client.session?.user?.id;if(!uid)throw Error('Brak sesji RT ID.');
 const result=await client.rpc('rt_shared_ai_read',{});
 if(client.session?.user?.id!==uid)throw Error('Konto zmieniło się w trakcie synchronizacji.');
 const p=result?.profile,id=p?.active,c=p?.cfg?.[id];
 if(!['openai','openrouter','anthropic','xai','google','ollama','custom'].includes(id)||!c||typeof c.model!=='string'||!c.model||id!=='ollama'&&!c.key)throw Error('Brak aktywnego dostawcy w RT ID. Zapisz API w RT lub RTcode.');
 return {provider:id,key:c.key||'',model:c.model,url:c.url||''};
}
async function reply(cfg,messages,signal,fetcher=fetch){
 const provider=cfg.provider,model=cfg.model,key=cfg.key||'';let url,headers={'content-type':'application/json'},body;
 if(!model||typeof model!=='string'||model.length>200)throw Error('Brak modelu');
 if(provider==='google'){
  if(!key)throw Error('Brak klucza Gemini');url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent';headers['x-goog-api-key']=key;body={contents:messages.filter(m=>m.role!=='system').map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]}))};
 }else if(provider==='anthropic'){
  if(!key)throw Error('Brak klucza Anthropic');url='https://api.anthropic.com/v1/messages';headers['x-api-key']=key;headers['anthropic-version']='2023-06-01';body={model,max_tokens:1024,messages:messages.filter(m=>m.role!=='system')};
 }else if(provider==='ollama'){
  let base=new URL(cfg.url||'http://localhost:11434');if(!['localhost','127.0.0.1','[::1]'].includes(base.hostname))throw Error('Ollama w CLI musi wskazywać localhost komputera');url=base.href.replace(/\/+$/,'')+'/api/chat';body={model,messages,stream:false};
 }else{
  const fixed={openai:'https://api.openai.com/v1',openrouter:'https://openrouter.ai/api/v1',xai:'https://api.x.ai/v1'};
  let base=fixed[provider];if(provider==='custom'){const u=new URL(cfg.url);if(u.protocol!=='https:'&&!(cfg.manual&&u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw Error('Custom API wymaga HTTPS');base=u.href.replace(/\/+$/,'');}if(!base||!key)throw Error('Nieobsługiwany dostawca lub brak klucza');url=base+'/chat/completions';headers.authorization='Bearer '+key;body={model,messages};
 }
 const r=await fetcher(url,{method:'POST',headers,body:JSON.stringify(body),signal});let data;try{data=await r.json()}catch{throw Error('Nieprawidłowa odpowiedź dostawcy');}if(!r.ok)throw Error('Błąd dostawcy (HTTP '+r.status+')');
 const out=provider==='google'?(data.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join(''):provider==='anthropic'?(data.content||[]).filter(x=>x.type==='text').map(x=>x.text).join(''):provider==='ollama'?data.message?.content:data.choices?.[0]?.message?.content;
 if(typeof out!=='string'||!out)throw Error('Pusta odpowiedź dostawcy');return out;
}
module.exports={loadSynced,reply};
