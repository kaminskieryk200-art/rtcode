/* Server-managed encrypted RT ID provider profile. Not end-to-end encrypted. */
(() => {
 'use strict';
 const OWNER='rtcode-ai-owner-v1',DIRTY='rtcode-ai-unsynced-v1';let owner=null,revision=null,inFlight=null,queued=false,conflicted=false;
 const client=()=>window.rtGetCloudClient?.();
 function scrub(){state.cfg={};state.active=null;persist();renderProviders();}
 function valid(p){return p&&typeof p==='object'&&p.cfg&&typeof p.cfg==='object'&&!Array.isArray(p.cfg)&&(p.active===null||typeof p.active==='string');}
 function snapshot(){return {active:state.active,cfg:JSON.parse(JSON.stringify(state.cfg))};}
 async function session(){const c=client();if(!c)throw Error('Brak sesji RT ID');const {data,error}=await c.auth.getSession();if(error)throw error;return data?.session?.user?.id||null;}
 async function rpc(name,args){const {data,error}=await client().rpc(name,args);if(error)throw error;return data;}
 async function pull(){
  const uid=await session(),old=localStorage.getItem(OWNER);
  if(!uid){owner=null;revision=null;return;}
  if(old&&old!==uid){scrub();localStorage.removeItem(DIRTY);localStorage.removeItem(OWNER);}
  owner=uid;const draft=localStorage.getItem('rtcode-ai-draft-'+uid);if(draft){try{const saved=JSON.parse(draft);if(valid(saved)){state.cfg=saved.cfg;state.active=saved.active;localStorage.setItem(OWNER,uid);localStorage.setItem(DIRTY,'1');persist();renderProviders();}}catch(_){}}const result=await rpc('rt_shared_ai_read');if(await session()!==uid)return;
  if(!result||!Number.isSafeInteger(result.revision)||result.revision<0)throw Error('Błędna odpowiedź magazynu');revision=result.revision;
  if(result.profile!==null){if(!valid(result.profile))throw Error('Błędna konfiguracja w magazynie');
    if(localStorage.getItem(DIRTY)==='1'&&Object.keys(state.cfg).length){toast('Lokalne zmiany API nie zostały zsynchronizowane. Zapisz dostawcę ponownie.');return;}
    state.cfg=result.profile.cfg;state.active=result.profile.active;localStorage.setItem(OWNER,uid);persist();renderProviders();return;
  }
  if(!old&&Object.keys(state.cfg).length){if(!confirm('Czy przypisać klucze API zapisane na tym urządzeniu do obecnie zalogowanego konta RT ID? Będą szyfrowane na serwerze, który technicznie może je odszyfrować.')){scrub();return;}}
  localStorage.setItem(OWNER,uid);if(Object.keys(state.cfg).length)await push();
 }
 async function push(){
  if(!owner||revision===null||await session()!==owner)throw Error('Zaloguj się do RT ID i poczekaj na synchronizację');
  const uid=owner,profile=snapshot(),expected=revision;localStorage.setItem(DIRTY,'1');
  const result=await rpc('rt_shared_ai_write',{p_profile:profile,p_expected_revision:expected});
  if(await session()!==uid)return;
  if(!result?.ok){if(result?.conflict){revision=result.revision;conflicted=true;throw Error('Konfiguracja zmieniła się na innym urządzeniu. Lokalne zmiany zachowano; ponowne zapisanie je nadpisze.');}throw Error('Nie udało się zapisać konfiguracji');}
  revision=result.revision;if(JSON.stringify(profile)===JSON.stringify(snapshot())){localStorage.removeItem(DIRTY);localStorage.removeItem('rtcode-ai-draft-'+uid);}
 }
 function save(){conflicted=false;localStorage.setItem(DIRTY,'1');queued=true;if(inFlight)return inFlight;inFlight=(async()=>{while(queued){queued=false;await push();}})().finally(()=>{inFlight=null});return inFlight;}
 function start(){const c=client();if(!c)return;pull().catch(()=>toast('Synchronizacja kluczy RT ID niedostępna.'));c.auth.onAuthStateChange((ev)=>{setTimeout(()=>{if(ev==='SIGNED_OUT'){if(owner&&localStorage.getItem(DIRTY)==='1'){try{localStorage.setItem('rtcode-ai-draft-'+owner,JSON.stringify(snapshot()));}catch(_){toast('Nie można zabezpieczyć lokalnych zmian API.');return;}}owner=null;revision=null;conflicted=false;localStorage.removeItem(OWNER);localStorage.removeItem(DIRTY);scrub();}else if(ev==='SIGNED_IN')pull().catch(()=>toast('Synchronizacja kluczy RT ID niedostępna.'));},0)});}
 window.rtSharedAI={pull,save};start();function retry(){if(inFlight)return;if(localStorage.getItem(DIRTY)==='1'&&owner&&revision!==null&&!conflicted)save().catch(()=>{});else if(localStorage.getItem(DIRTY)!=='1')pull().catch(()=>{});}setInterval(()=>{if(!document.hidden)retry();},60000);window.addEventListener('online',retry);
})();
