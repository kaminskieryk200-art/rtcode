const app = document.getElementById('app');
const LOGO = 'assets/rt-logo.png';
const SYSTEM = 'You are RTcode, a concise mobile coding assistant. Reply in the user\'s language. Keep answers short and show code in fenced blocks.';

/* state (persisted on-device; real app uses encrypted Keystore) */
const state = { cfg:{}, active:null, theme:'light' };
try { Object.assign(state, JSON.parse(localStorage.getItem('rtcode')||'{}')); } catch {}
function persist(){ try{ localStorage.setItem('rtcode', JSON.stringify({cfg:state.cfg,active:state.active,theme:state.theme})); }catch{} }

/* ---------- navigation ---------- */
function show(id){
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('is-active'));
  const el=document.getElementById(id); if(el) el.classList.add('is-active'); closeDrawer();
}
function openDrawer(){ app.classList.add('drawer-open'); }
function closeDrawer(){ app.classList.remove('drawer-open'); }

/* ---------- toast / modal ---------- */
let toastT;
function toast(msg){ const t=document.getElementById('toast'); t.textContent=msg; t.classList.add('show');
  clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove('show'),2200); }
function openModal(html){ document.getElementById('modal').innerHTML=html; app.classList.add('modal-open'); }
function closeModal(){ const key=document.getElementById('f-key');if(key){key.value='';key.type='password';}app.classList.remove('modal-open'); }
document.getElementById('modal-scrim').addEventListener('click', closeModal);

/* ---------- providers UI ---------- */
function isConnected(id){ return !!state.cfg[id]; }
function renderProviders(){
  const wrap=document.getElementById('prov-list');
  wrap.innerHTML = RT_PROVIDERS.map((p,i)=>`
    ${i?'<div class="divider"></div>':''}
    <button class="row prov" data-prov="${p.id}">
      <span class="prov-badge" style="background:${p.color}">${p.badge}</span>
      <span class="prov-main"><span class="row-label">${p.name}${state.active===p.id?' <span class="badge badge-new">active</span>':''}</span>
        <span class="prov-sub">${isConnected(p.id)?('Model: '+escapeHtml(state.cfg[p.id].model)):(p.local?p.urlHint:(p.keyHint||''))}</span></span>
      <span class="pill-soft ${isConnected(p.id)?'done':''}">${isConnected(p.id)?'Connected':(p.custom?'Add':'Connect')}</span>
    </button>`).join('');
  updateStatuses();
}
function updateStatuses(){
  const ids=Object.keys(state.cfg); const n=ids.length;
  const a=state.active&&RT_PROV[state.active];
  document.getElementById('prov-status').textContent = n?(a?a.name.split(' — ')[0]:`${n} connected`):'Not connected';
  document.getElementById('account-line').textContent = n?`Using your own keys · ${n} provider${n>1?'s':''}`:'Not signed in · using your own keys';
  const mv=document.getElementById('model-val'); if(mv) mv.textContent = a?state.cfg[state.active].model:'—';
}
function connectProvider(id){
  const p=RT_PROV[id], cur=state.cfg[id]||{};
  const modelOptions = (p.models||[]).map(m=>`<option>${escapeHtml(m)}</option>`).join('');
  openModal(`
    <h3>${isConnected(id)?'Edit':'Connect'} ${p.name}</h3>
    <p class="m-sub">${p.local?'Wskaż lokalny serwer Ollama. Bez klucza API.':'Wklej swój klucz API'+(p.custom?' i base URL':'')+'. Klucz jest zapisany na tym urządzeniu; w tej wersji może być też synchronizowany zaszyfrowany do sparowanego CLI.'}</p>
    ${(p.local||p.custom)?`<input class="field" id="f-url" placeholder="${p.urlHint}" />`:''}
    ${p.local?'':`<input class="field" id="f-key" type="password" placeholder="${p.keyHint||'API key'}" autocomplete="off" spellcheck="false" />
      <button class="btn-block ghost" type="button" id="toggle-provider-key" aria-pressed="false">Pokaż klucz</button>`}
    ${(p.models&&p.models.length)?`<select class="field" id="f-model">${modelOptions}</select>`
       :`<input class="field" id="f-model" placeholder="model" />`}
    <div class="m-actions">
      <button class="btn-block primary" data-save="${id}">${p.local?'Connect':'Save key'}</button>
      ${id==='xai'?'<button class="btn-block ghost" data-check-model>Sprawdź dostęp do modelu</button><p class="m-sub" id="model-check-result" role="status"></p>':''}
      <button class="btn-block ghost" data-close>Cancel</button>
    </div>`);
  const key=document.getElementById('f-key'),url=document.getElementById('f-url'),model=document.getElementById('f-model'),toggle=document.getElementById('toggle-provider-key');
  if(key)key.value=cur.key||'';
  if(url)url.value=cur.url||(p.local?p.urlHint:'');
  if(model)model.value=cur.model||p.defaultModel||'';
  if(toggle)toggle.addEventListener('click',()=>{const shown=key.type==='password';key.type=shown?'text':'password';toggle.textContent=shown?'Ukryj klucz':'Pokaż klucz';toggle.setAttribute('aria-pressed',String(shown));});
}
async function checkSelectedModel(){
  const out=document.getElementById('model-check-result'); const btn=document.querySelector('[data-check-model]');
  if(!out||!btn)return; btn.disabled=true; out.textContent='Sprawdzanie dostępu…';
  try{const r=await rtCheckModelAccess('xai',{key:document.getElementById('f-key').value.trim(),model:document.getElementById('f-model').value.trim()});out.textContent=r.message;}
  catch(e){out.textContent='Nie udało się sprawdzić dostępu: '+(e.status?'HTTP '+e.status:'błąd połączenia');}
  finally{btn.disabled=false;}
}
function saveProvider(id){
  const p=RT_PROV[id];
  const key=(document.getElementById('f-key')?.value||'').trim();
  const url=(document.getElementById('f-url')?.value||'').trim();
  const model=(document.getElementById('f-model')?.value||p.defaultModel||'').trim();
  if(!p.local && !key){ toast('Podaj klucz API'); return; }
  if(!p.local && p.warn){ const w=p.warn(key); if(w && !p.validate(key)){ toast(w); } }
  state.cfg[id]={ key, url, model }; state.active=id; persist();
  window.rtSyncProviders?.().catch(()=>toast('Nie udało się zsynchronizować konfiguracji CLI.')); 
  renderProviders(); closeModal();
  toast('Połączono: '+p.name.split(' — ')[0]+' ✓');
}

/* ---------- conversation ---------- */
let chatMode='chat';
let convo=[];
let chatId=null, chatBusy=false, activeJob=null;
const HISTORY_KEY='rtcode.history.v1';
function readHistory(){ try { const v=JSON.parse(localStorage.getItem(HISTORY_KEY)||'[]'); return Array.isArray(v)?v:[]; } catch { return []; } }
function saveHistory(){
  if(!chatId || !convo.length) return;
  const chats=readHistory().filter(c=>c.id!==chatId);
  chats.unshift({id:chatId,title:document.getElementById('conv-title').textContent,updated:Date.now(),messages:convo});
  try { localStorage.setItem(HISTORY_KEY,JSON.stringify(chats)); renderRecents(); }
  catch { toast('Nie udało się zapisać historii — sprawdź wolne miejsce.'); }
}
function renderRecents(){
  const target=document.getElementById('recents-list'); if(!target)return;
  target.replaceChildren(); const chats=readHistory();
  if(!chats.length){const p=document.createElement('span');p.className='prov-sub';p.textContent='Brak zapisanych rozmów';target.appendChild(p);return;}
  for(const c of chats){const b=document.createElement('button');b.className='rec';b.textContent=c.title||'Rozmowa';b.addEventListener('click',()=>loadChat(c.id));target.appendChild(b);}
}
function loadChat(id){
  if(chatBusy){toast('Poczekaj na zakończenie odpowiedzi');return;}
  const c=readHistory().find(x=>x.id===id);if(!c)return;
  chatId=c.id;convo=Array.isArray(c.messages)?c.messages:[]; chatMode=(c.title||'').startsWith('RT Claw · ')?'claw':(c.title||'').startsWith('Agent · ')?'agent':'chat'; updateChatModes();
  document.getElementById('messages').innerHTML='';document.getElementById('conv-title').textContent=c.title||'Rozmowa';
  for(const m of convo){ if(m.role==='assistant')addMessage('ai',renderMd(m.content));else if(m.role==='user')addMessage(m.content.startsWith('[wynik `')?'tool':'me',renderMd(m.content)); }
  closeModal();show('screen-conv');
}
function newChat(){ if(chatBusy){toast('Poczekaj na zakończenie odpowiedzi');return;} chatId=null; convo=[]; chatMode='chat'; document.getElementById('messages').innerHTML='';
  document.getElementById('conv-title').textContent='New chat'; document.querySelector('.hero-title').textContent='How can I help you build?'; updateChatModes();
  document.getElementById('input-conv').value=''; show('screen-chat'); closeModal(); }
function updateChatModes(){document.querySelectorAll('[data-chat-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.chatMode===chatMode)));}
function switchChatMode(mode){
  if(!['chat','agent'].includes(mode)||chatBusy){if(chatBusy)toast('Poczekaj na zakończenie odpowiedzi');return;}
  if(mode===chatMode)return;
  if(chatId && !window.confirm('Zmiana trybu otworzy nową rozmowę. Obecna pozostanie w historii. Kontynuować?'))return;
  newChat();chatMode=mode;updateChatModes();
  document.querySelector('.hero-title').textContent=mode==='agent'?'Agent':'How can I help you build?';
}
function newChatUuid(){
  const c=globalThis.crypto;if(!c||!c.getRandomValues)throw Error('Brak bezpiecznego generatora identyfikatorów.');
  if(typeof c.randomUUID==='function')return c.randomUUID();
  const b=new Uint8Array(16);c.getRandomValues(b);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
function startConversation(text,title){
  if(!window.rtCloudReady){toast('Zaloguj się do RT ID lub poczekaj na chmurę');return false;}
  if(chatBusy){toast('Poczekaj na zakończenie odpowiedzi');return false;}
  chatId=newChatUuid(); convo=[]; document.getElementById('messages').innerHTML='';
  document.getElementById('conv-title').textContent = (chatMode==='claw'?'RT Claw · ':chatMode==='agent'?'Agent · ':'')+(title||(text.length>26?text.slice(0,26)+'…':text));
  show('screen-conv'); return pushUser(text);
}
function pushUser(text){ if(!window.rtCloudReady){toast('Zaloguj się do RT ID lub poczekaj na chmurę');return false;} if(chatBusy){toast('Poczekaj na odpowiedź');return false;} addMessage('me', renderMd(text)); convo.push({role:'user',content:text}); saveHistory(); aiReply(); return true; }
function addMessage(role,html){
  const box=document.getElementById('messages');
  const el=document.createElement('div'); el.className='msg '+role;
  el.innerHTML=(role==='ai'?`<img class="ava" src="${LOGO}" alt="">`:'')+`<div class="bubble">${html}</div>`;
  box.appendChild(el); box.scrollTop=box.scrollHeight; return el;
}
const TYPING='<span class="typing" aria-hidden="true"><i></i><i></i><i></i></span>';
const THINKING_STAR=`<span class="thinking-star" aria-hidden="true"><svg viewBox="0 0 80 80" focusable="false"><defs><radialGradient id="rtStarBody" cx="34%" cy="24%" r="78%"><stop offset="0" stop-color="var(--star-light)"/><stop offset=".42" stop-color="var(--star-mid)"/><stop offset=".82" stop-color="var(--star-deep)"/><stop offset="1" stop-color="var(--star-shadow)"/></radialGradient><linearGradient id="rtStarEdge" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#fff" stop-opacity=".9"/><stop offset=".55" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#392474" stop-opacity=".45"/></linearGradient><radialGradient id="rtStarGlow"><stop stop-color="var(--star-glow)" stop-opacity=".45"/><stop offset="1" stop-color="var(--star-glow)" stop-opacity="0"/></radialGradient></defs><circle class="star-halo" cx="40" cy="40" r="39" fill="url(#rtStarGlow)"/><g class="star-float"><g class="star-tilt"><path class="star-depth" d="M40 8 C43 8 46 23 50 26 C54 29 68 28 69 32 C70 35 59 43 58 47 C57 51 63 64 60 67 C57 70 45 62 40 62 C35 62 23 70 20 67 C17 64 23 51 22 47 C21 43 10 35 11 32 C12 28 26 29 30 26 C34 23 37 8 40 8 Z" transform="translate(0 3)" fill="var(--star-shadow)" opacity=".58"/><path class="star-shape" d="M40 8 C43 8 46 23 50 26 C54 29 68 28 69 32 C70 35 59 43 58 47 C57 51 63 64 60 67 C57 70 45 62 40 62 C35 62 23 70 20 67 C17 64 23 51 22 47 C21 43 10 35 11 32 C12 28 26 29 30 26 C34 23 37 8 40 8 Z" fill="url(#rtStarBody)" stroke="url(#rtStarEdge)" stroke-width="1.5"/><path d="M27 29 C32 27 34 20 37 15" fill="none" stroke="#fff" stroke-opacity=".66" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="28" cy="32" rx="4.8" ry="2" fill="#fff" opacity=".24" transform="rotate(-27 28 32)"/><g class="star-face"><g class="star-eyes"><ellipse cx="32.7" cy="42" rx="4.05" ry="5.8" fill="#42315e"/><ellipse cx="47.3" cy="42" rx="4.05" ry="5.8" fill="#42315e"/><ellipse cx="33.8" cy="40.1" rx="1.3" ry="1.7" fill="white"/><ellipse cx="48.4" cy="40.1" rx="1.3" ry="1.7" fill="white"/><circle cx="31.8" cy="44" r=".55" fill="#f4eaff"/><circle cx="46.4" cy="44" r=".55" fill="#f4eaff"/></g><ellipse cx="25.5" cy="48.4" rx="3.2" ry="1.6" fill="#ff9ab5" opacity=".38"/><ellipse cx="54.5" cy="48.4" rx="3.2" ry="1.6" fill="#ff9ab5" opacity=".38"/><path class="star-smile" d="M37 50 Q40 53 43 50" fill="none" stroke="#674379" stroke-width="1.5" stroke-linecap="round"/></g></g></g><g class="star-sparkle" fill="#fff"><path d="M66 9 Q67 14 72 15 Q67 16 66 21 Q65 16 60 15 Q65 14 66 9Z"/><circle cx="12" cy="54" r="1.5"/></g></svg></span>`;
function addThinkingMessage(phase='thinking'){
  const el=addMessage('ai',TYPING);el.classList.add('is-thinking');el.dataset.phase=phase;el.setAttribute('role','status');el.setAttribute('aria-label',phase==='working'?'Agent wykonuje zatwierdzone polecenie':phase==='reviewing'?'AI analizuje wynik':'AI przygotowuje odpowiedź');
  el.querySelector('.ava').outerHTML=THINKING_STAR;return el;
}
function finishThinking(job){const el=job.bubble?.closest('.msg.is-thinking');if(!el)return;const star=el.querySelector('.thinking-star');if(star){const avatar=document.createElement('img');avatar.className='ava';avatar.src=LOGO;avatar.alt='';star.replaceWith(avatar);}el.classList.remove('is-thinking');el.removeAttribute('role');el.removeAttribute('aria-label');delete el.dataset.phase;}

function sysPrompt(){
  let s=chatMode==='claw' ? 'You are RT Claw, an assistant for complex tasks. Reply in the user language. Explain plans and limitations. Never claim to have used tools, controlled a device, made calls, or performed actions unless an actual tool result confirms it.' : SYSTEM;
  if(chatMode==='agent') s+=' Work step by step on the task. Distinguish planning from actions actually performed.';
  if(chatMode!=='chat' && state.laptop.connected){
    const i=state.laptop.info||{};
    s+=` Masz podłączony komputer użytkownika (${i.host||'laptop'}, ${i.platform||''}, folder ${i.cwd||''}).`
      +` Aby wykonać polecenie powłoki na tym komputerze, zwróć blok:\n\`\`\`run\n<polecenie>\n\`\`\`\n`
      +` Dostaniesz jego wynik i możesz kontynuować. Jedno polecenie na blok. Gdy skończysz, odpowiedz normalnie bez bloku run.`;
  }
  return s;
}
function extractRun(text){
  const out=[]; const re=/```run\s*\n?([\s\S]*?)```/g; let m;
  while((m=re.exec(text))){ const c=m[1].trim(); if(c) out.push(c); }
  return out;
}
function addToolBubble(cmd,out,code){
  addMessage('tool',`<span class="t-cmd">$ ${escapeHtml(cmd)}</span>${escapeHtml((out||'').slice(0,4000)||'(brak wyjścia)')}${(code?`\n[exit ${code}]`:'')}`);
}
function updateSendButtons(){document.querySelectorAll('.composer-act').forEach(b=>{b.classList.toggle('is-stopping',!!activeJob);b.setAttribute('aria-label',activeJob?'Zatrzymaj odpowiedź':'Wyślij');b.title=activeJob?'Zatrzymaj odpowiedź':'Wyślij';});}
function stopReply(){const job=activeJob;if(!job)return;job.cancelled=true;job.controller.abort();if(job.bubble){finishThinking(job);job.bubble.textContent='Odpowiedź zatrzymana.';}if(convo.length&&convo[convo.length-1].role==='user'){convo.push({role:'assistant',content:'[Odpowiedź zatrzymana przez użytkownika.]'});saveHistory();}activeJob=null;chatBusy=false;updateSendButtons();if(job.commandRunning)toast('Przerwano oczekiwanie. Polecenie na komputerze może nadal działać.');}
async function aiReply(){
  chatBusy=true;const job={controller:new AbortController(),cancelled:false,bubble:null,commandRunning:false};activeJob=job;updateSendButtons();
  const el=addThinkingMessage();job.bubble=el.querySelector('.bubble');
  const alive=()=>activeJob===job&&!job.cancelled;
  try{
    if(!state.active){const text=mockText(convo[convo.length-1].content);convo.push({role:'assistant',content:text});saveHistory();finishThinking(job);job.bubble.innerHTML=renderMd(text);scrollMsgs();return;}
    let text=await rtCall(state.active,state.cfg[state.active],[{role:'system',content:sysPrompt()},...convo],job.controller.signal);
    if(!alive())return;
    convo.push({role:'assistant',content:text});saveHistory();finishThinking(job);job.bubble.innerHTML=renderMd(text||'(pusta odpowiedź)');scrollMsgs();
    let steps=0;
    while(alive()&&chatMode!=='chat'&&state.laptop.connected&&extractRun(text).length&&steps<6){
      steps++;
      for(const cmd of extractRun(text)){
        if(!alive())return;
        if(!window.confirm('Model chce wykonać polecenie na komputerze:\n\n'+cmd+'\n\nCzy zezwalasz?')){convo.push({role:'user',content:'Użytkownik odmówił wykonania polecenia.'});saveHistory();continue;}
        if(!alive())return;const work=addThinkingMessage('working');job.bubble=work.querySelector('.bubble');job.commandRunning=true;const res=await runRemoteAwait(cmd);job.commandRunning=false;if(!alive())return;work.remove();
        addToolBubble(cmd,res.out,res.code);convo.push({role:'user',content:`[wynik \`${cmd}\` — exit ${res.code}]\n${(res.out||'').slice(0,4000)}`});saveHistory();
      }
      if(!alive())return;job.bubble=addThinkingMessage('reviewing').querySelector('.bubble');
      text=await rtCall(state.active,state.cfg[state.active],[{role:'system',content:sysPrompt()},...convo],job.controller.signal);
      if(!alive())return;convo.push({role:'assistant',content:text});saveHistory();finishThinking(job);job.bubble.innerHTML=renderMd(text||'(pusta odpowiedź)');scrollMsgs();
    }
  }catch(e){if(alive()){finishThinking(job);if(e&&e.name==='AbortError')job.bubble.textContent='Odpowiedź zatrzymana.';else job.bubble.innerHTML=`<b>⚠️ Błąd:</b> ${escapeHtml(e.message)}`+errHint(e);scrollMsgs();}}
  finally{if(activeJob===job){activeJob=null;chatBusy=false;updateSendButtons();}}
}
function errHint(e){
  if(e instanceof TypeError || /Failed to fetch|NetworkError/i.test(e.message))
    return `<br><span class="prov-sub">Przeglądarka zablokowała żądanie (CORS/mieszana treść). Sprawdź ustawienia sieci i ograniczenia dostawcy; działanie w aplikacji nie jest gwarantowane. Ollama/localhost wymaga HTTP i OLLAMA_ORIGINS=*.</span>`;
  if(e.status===401||e.status===403) return `<br><span class="prov-sub">Sprawdź klucz API w Ustawieniach → Providers.</span>`;
  return '';
}
function scrollMsgs(){ const b=document.getElementById('messages'); b.scrollTop=1e9; }
function mockText(user){
  const u=user.toLowerCase();
  if(u.match(/connect|laptop|komput/)) return 'Aby pracować na Twoich plikach, podłącz komputer — otwórz „Connect computer" i uruchom:\n```\nnpx rtcode-agent\n```';
  if(u.match(/bug|błąd|blad|napraw/))  return 'Podłącz dostawcę (Providers), a przeanalizuję błąd realnym modelem. Przykład:\n```\n- if (user = null)\n+ if (user == null)\n```';
  if(u.match(/czym|jesteś|jestes/))    return 'Jestem RTcode — mobilny asystent kodowania (BYOK). Podłącz własny klucz w Ustawieniach → Providers, a odpowiem prawdziwym modelem.';
  return 'To tryb demo — nie masz jeszcze podłączonego dostawcy. Wejdź w Ustawienia → Providers, dodaj swój klucz API (Anthropic / OpenAI / OpenRouter / Google / Ollama), a będę odpowiadać naprawdę.';
}

/* ---------- tiny markdown (escape + fences + inline code) ---------- */
function escapeHtml(s){ return String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])); }
function renderMd(src){
  const parts=String(src).split(/```/);
  return parts.map((seg,i)=> i%2 ? `<pre>${escapeHtml(seg.replace(/^[a-z]*\n/i,''))}</pre>`
    : escapeHtml(seg).replace(/`([^`]+)`/g,'<code>$1</code>')).join('');
}

/* ---------- lists (projects/files) ---------- */
let selectedFiles=[];
function chooseLocalProject(){
  const input=document.createElement('input');input.type='file';input.setAttribute('webkitdirectory','');input.setAttribute('directory','');input.multiple=true;
  input.addEventListener('change',()=>{selectedFiles=Array.from(input.files||[]);openList('Files');}); input.click();
}
function openList(name){
  document.getElementById('list-title').textContent=name;
  const body=document.getElementById('list-body'); body.replaceChildren();
  const info=document.createElement('p');info.className='m-sub';info.style.padding='18px';
  info.textContent='Wybierz folder dostępny na tym urządzeniu. Nie jest to jeszcze przeglądarka plików zdalnego komputera. Wybór pozostaje w pamięci do zamknięcia aplikacji.';
  body.appendChild(info);
  const select=document.createElement('button');select.className='btn-block ghost';select.textContent='Wybierz folder';select.addEventListener('click',chooseLocalProject);body.appendChild(select);
  if(!selectedFiles.length){const p=document.createElement('p');p.className='m-sub';p.style.padding='18px';p.textContent='Nie wybrano folderu.';body.appendChild(p);}
  const files=name==='Projects' && selectedFiles.length ? [selectedFiles[0]]:selectedFiles;
  for(const file of files.slice(0,500)){
    const row=document.createElement('button');row.className='row';row.textContent=name==='Projects' ? (file.webkitRelativePath.split('/')[0]||'Wybrany projekt') : (file.webkitRelativePath||file.name);
    row.addEventListener('click',()=>name==='Projects'?openList('Files'):openLocalFile(file));body.appendChild(row);
  }
  if(files.length>500){const p=document.createElement('p');p.className='m-sub';p.textContent='Pokazano pierwsze 500 plików.';body.appendChild(p);}
  show('screen-list');
}
async function openLocalFile(file){
  if(file.size>1024*1024){toast('Plik jest większy niż 1 MB');return;}
  try { const content=await file.text(); if(content.includes('\u0000')){toast('Nie można wyświetlić pliku binarnego');return;}
    document.getElementById('list-title').textContent=file.name;
    const body=document.getElementById('list-body');body.replaceChildren();
    const back=document.createElement('button');back.className='btn-block ghost';back.textContent='← Pliki';back.addEventListener('click',()=>openList('Files'));body.appendChild(back);
    const pre=document.createElement('pre');pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;padding:16px;user-select:text';pre.textContent=content;body.appendChild(pre);
  }catch(e){toast('Nie udało się odczytać pliku');}
}

/* ---------- theme ---------- */
function applyTheme(){ app.setAttribute('data-theme',state.theme);
  const v=document.getElementById('theme-val'); if(v) v.textContent=state.theme==='light'?'Light':'Dark'; }
function toggleTheme(){ state.theme=state.theme==='light'?'dark':'light'; applyTheme(); persist();
  toast(state.theme==='light'?'Jasny motyw':'Ciemny motyw'); }

/* ---------- computer agent: LAN (WebSocket) + Supabase relay (anywhere) ---------- */
state.laptop={ url:'', code:'', connected:false, info:null, transport:null };
let ws=null, runSeq=0, termRunId=null; const runs=new Map();
let supaClient=null, supaCh=null;
const SUPA_URL='https://zxmnhbkqhupoaaocwzhw.supabase.co';
const SUPA_ANON='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp4bW5oYmtxaHVwb2Fhb2N3emh3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQzMDUzODgsImV4cCI6MjA5OTg4MTM4OH0.l8L6jB4EuLQ_K-GsrQIF770j43lV3yC_q22DcxegpMo';

function defaultAgentUrl(){
  const h=location.host;
  if(/\.e2b\.app$/.test(h)&&/^\d+-/.test(h)) return (location.protocol==='https:'?'wss://':'ws://')+h.replace(/^\d+-/,'8787-');
  return 'ws://localhost:8787';
}
function setPair(kind,label){ const c=document.getElementById('pair-status'); if(!c)return;
  c.classList.toggle('ok',kind==='ok'); c.innerHTML=`<span class="dot"></span> ${escapeHtml(label)}`; }

/* shared across both transports */
function handleWelcome(info){
  state.laptop.connected=true; state.laptop.info=info;
  setPair('ok','Połączono · '+info.host+(state.laptop.transport==='supa'?' (Supabase)':' (LAN)'));
  const cs=document.getElementById('conn-status'); if(cs)cs.textContent=info.host;
  document.getElementById('laptop-info').innerHTML=
    `<div class="card" style="padding:14px 16px">
      <div class="row-label" style="margin-bottom:6px">💻 ${escapeHtml(info.host)} · ${escapeHtml(info.platform)}</div>
      <div class="prov-sub" style="margin-bottom:12px">${escapeHtml(info.cwd||'')}</div>
      <button class="btn-block primary" data-nav="screen-term">Otwórz terminal</button></div>`;
  termPrint('sys','● Połączono z '+info.host+' ('+info.platform+')'+(state.laptop.transport==='supa'?' przez Supabase':'')+'\n');
  toast('Komputer połączony ✓');
}
function handleOut(id,stream,data){ const r=runs.get(id); if(r)r.buf+=data; if(id===termRunId) termPrint(stream==='stderr'?'err':'',data); }
function handleExit(id,code){ if(id===termRunId){ termPrint('exit','\n[exit '+code+']\n'); termRunId=null; } const r=runs.get(id); if(r){ r.resolve({out:r.buf,code}); runs.delete(id); } }

/* LAN WebSocket */
function connectLaptop(){
  const url=(document.getElementById('f-agent-url').value||'').trim()||defaultAgentUrl();
  const code=(document.getElementById('f-agent-code').value||'').trim();
  if(!code){ toast('Podaj kod parowania'); return; }
  try{ ws&&ws.close(); }catch{}
  setPair('','Łączenie (LAN)…');
  try{ ws=new WebSocket(url); }catch(e){ setPair('','Zły adres'); toast('Zły adres'); return; }
  state.laptop.url=url; state.laptop.code=code; state.laptop.transport='ws';
  ws.onopen=()=>ws.send(JSON.stringify({type:'hello',code}));
  ws.onmessage=(ev)=>{ let m; try{m=JSON.parse(ev.data)}catch{return}
    if(m.type==='welcome') handleWelcome(m);
    else if(m.type==='denied'){ setPair('','Odrzucono — zły kod'); toast('Zły kod'); }
    else if(m.type==='stdout'||m.type==='stderr') handleOut(m.id,m.type,m.data);
    else if(m.type==='exit') handleExit(m.id,m.code);
    else if(m.type==='error') handleOut(m.id,'stderr',(m.error||'')+'\n');
  };
  ws.onclose=()=>{ if(state.laptop.transport==='ws'){ state.laptop.connected=false; setPair('','Rozłączony'); const cs=document.getElementById('conn-status'); if(cs)cs.textContent='Off'; } };
  ws.onerror=()=>setPair('','Błąd (LAN) — sprawdź adres/kod');
}

/* Supabase relay (works anywhere) */
function connectSupa(){
  const code=(document.getElementById('f-supa-code').value||'').trim();
  if(!code){ toast('Podaj kod z CLI'); return; }
  if(!window.supabase){ toast('Brak biblioteki Supabase'); return; }
  setPair('','Łączenie (Supabase)…');
  try{ supaCh&&supaCh.unsubscribe(); }catch{}
  supaClient=supaClient||window.supabase.createClient(SUPA_URL,SUPA_ANON,{realtime:{params:{eventsPerSecond:40}}});
  supaCh=supaClient.channel('rtcode-'+code,{config:{broadcast:{self:false}}});
  state.laptop.code=code; state.laptop.transport='supa';
  supaCh.on('broadcast',{event:'welcome'},({payload})=>handleWelcome(payload));
  supaCh.on('broadcast',{event:'out'},({payload})=>handleOut(payload.id,payload.stream,payload.data));
  supaCh.on('broadcast',{event:'exit'},({payload})=>handleExit(payload.id,payload.code));
  supaCh.subscribe((s)=>{ if(s==='SUBSCRIBED'){
    setTimeout(()=>supaCh.send({type:'broadcast',event:'hello',payload:{}}),300);
    setTimeout(()=>{ if(!state.laptop.connected) setPair('','Brak odpowiedzi — czy CLI działa z tym kodem?'); },6000);
  }});
}

/* send a command over the active transport */
function sendRun(id,cmd){
  if(state.laptop.transport==='supa') supaCh.send({type:'broadcast',event:'cmd',payload:{id,cmd}});
  else ws.send(JSON.stringify({type:'run',id,cmd}));
}

/* terminal */
function termPrint(cls,text){ const o=document.getElementById('term-out'); if(!o)return;
  const s=document.createElement('span'); if(cls)s.className='o-'+cls; s.textContent=text; o.appendChild(s); o.scrollTop=o.scrollHeight; }
function runTerm(){
  const el=document.getElementById('term-input'); const cmd=el.value.trim(); if(!cmd)return; el.value='';
  if(!state.laptop.connected){ toast('Najpierw połącz komputer'); return; }
  const id=++runSeq; termRunId=id; runs.set(id,{buf:'',resolve:()=>{}});
  termPrint('cmd','\n$ '+cmd+'\n'); sendRun(id,cmd);
}
function clearTerm(){ const o=document.getElementById('term-out'); if(o)o.textContent=''; }
function runRemoteAwait(cmd){
  return new Promise((resolve)=>{ if(!state.laptop.connected){ resolve({out:'(komputer niepołączony)',code:1}); return; }
    const id=++runSeq; const timer=setTimeout(()=>{if(runs.has(id)){runs.delete(id);resolve({out:'Brak odpowiedzi w ciągu 60 sekund. Polecenie może nadal działać na komputerze.',code:1});}},60000); runs.set(id,{buf:'',resolve:(r)=>{clearTimeout(timer);resolve(r)}}); sendRun(id,cmd); });
}

/* ---------- actions ---------- */
function doAction(a){ switch(a){
  case 'new-chat': newChat(); break;
  case 'attach': toast('Załączniki nie są jeszcze dostępne'); break;
  case 'mic': toast('Przytrzymaj, aby mówić'); break;
  case 'bell': toast('Brak nowych powiadomień'); break;
  case 'more': openModal(`<h3>More</h3><p class="m-sub">Quick access</p><div class="m-actions"><button class="btn-block primary" data-rt-claw>RT Claw</button><button class="btn-block ghost" data-more-nav="screen-flow">Flow</button><button class="btn-block ghost" data-more-nav="screen-settings">Settings</button><button class="btn-block ghost" data-more-nav="screen-media">Media Studio</button><button class="btn-block ghost" data-more-account>RT ID</button><button class="btn-block ghost" data-more-search>Search chats</button><button class="btn-block ghost" data-close>Close</button></div>`); break;
  case 'usage': toast('Zużycie pobierane od Twojego dostawcy'); break;
  case 'profile': if(window.rtOpenAccount)window.rtOpenAccount(); break;
  case 'model': show('screen-providers'); break;
  case 'about': openModal(`<h3>RTcode</h3><p class="m-sub">Mobilny coding agent z BYOK i parowaniem z laptopem. Projekt siostrzany RT (Rise Time).<br><br>Prototyp · realni dostawcy: Anthropic, OpenAI, OpenRouter, Google (AQ.), Ollama.</p><div class="m-actions"><button class="btn-block ghost" data-close>Zamknij</button></div>`); break;
  case 'theme': toggleTheme(); break;
  case 'search': openSearch(); break;
  case 'connect-laptop': connectLaptop(); break;
  case 'connect-supa': connectSupa(); break;
  case 'term-clear': clearTerm(); break;
}}
function openSearch(){
  openModal(`<h3>Search</h3><input class="field" id="search-field" placeholder="Szukaj w rozmowach…" /><div class="m-actions" id="search-res"></div>`);
  const f=document.getElementById('search-field'), target=document.getElementById('search-res'); f.focus();
  const render=()=>{target.replaceChildren();const q=f.value.toLowerCase();
    const found=readHistory().filter(c=>(c.title+' '+(c.messages||[]).map(m=>m.content).join(' ')).toLowerCase().includes(q));
    for(const c of found){const b=document.createElement('button');b.className='btn-block ghost';b.textContent=c.title||'Rozmowa';b.addEventListener('click',()=>loadChat(c.id));target.appendChild(b);}
    if(!found.length){const p=document.createElement('p');p.className='m-sub';p.textContent='Brak wyników';target.appendChild(p);}
  };render();f.addEventListener('input',render);
}

/* ---------- click delegation ---------- */
document.addEventListener('click',(e)=>{
  const t=e.target;
  const mode=t.closest('[data-chat-mode]'); if(mode){switchChatMode(mode.getAttribute('data-chat-mode'));return;}
  if(t.closest('[data-rt-claw]')){ if(chatBusy){toast('Poczekaj na zakończenie odpowiedzi');return;} newChat(); chatMode='claw'; updateChatModes(); document.querySelector('.hero-title').textContent='RT Claw'; closeModal(); closeDrawer(); toast('RT Claw — nowa rozmowa'); return; }
  if(t.closest('[data-check-model]')){ checkSelectedModel(); return; }
  if(t.closest('[data-close]')){ closeModal(); return; }
  const save=t.closest('[data-save]'); if(save){ saveProvider(save.getAttribute('data-save')); return; }
  const login=t.closest('[data-login]'); if(login){ toast('Logowanie OAuth — w pełnej aplikacji RTcode'); return; }
  const sw=t.closest('[data-switch]'); if(sw){ sw.classList.toggle('on'); return; }
  const prov=t.closest('[data-prov]'); if(prov){ connectProvider(prov.getAttribute('data-prov')); return; }
  const prompt=t.closest('[data-prompt]'); if(prompt){ startConversation(prompt.getAttribute('data-prompt')); return; }
  const listBtn=t.closest('[data-list]'); if(listBtn){ openList(listBtn.getAttribute('data-list')); return; }
  const nav=t.closest('[data-nav]'); if(nav){ show(nav.getAttribute('data-nav')); return; }
  if(t.closest('[data-drawer-open]')){ openDrawer(); return; }
  if(t.closest('[data-drawer-close]')){ closeDrawer(); return; }
  if(t.closest('[data-drawer-back]')){ show('screen-chat'); return; }
  const act=t.closest('[data-act]'); if(act){ doAction(act.getAttribute('data-act')); return; }
  const seg=t.closest('.seg-item'); if(seg){ seg.parentElement.querySelectorAll('.seg-item').forEach(s=>s.classList.remove('is-on')); seg.classList.add('is-on'); return; }
});

/* ---------- Live + hold text field to dictate ---------- */
const RTCODE_VERSION='0.6.4';
function wireComposer(prefix){
  const input=document.getElementById('input-'+prefix),btn=document.getElementById('act-'+prefix),live=document.getElementById('live-'+prefix);
  const overlay=document.getElementById('voice-overlay'),hint=document.getElementById('voice-hint');if(!input||!btn||!live)return;
  live.addEventListener('click',()=>openModal('<h3>Live</h3><p class="m-sub">Tryb rozmowy na żywo nie jest jeszcze dostępny. Podłączenie samego modelu nie uruchamia go automatycznie.</p><div class="m-actions"><button class="btn-block ghost" data-close>Zamknij</button></div>'));
  const cap=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.SpeechRecognition;
  const WebRec=window.SpeechRecognition||window.webkitSpeechRecognition;
  let timer=null,pressed=false,held=false,cancel=false,startY=0,phase='idle',base='',recognized='',capL=null,rec=null,finalizing=false,doneWeb=null;
  function send(){const v=input.value.trim();if(!v)return false;if(!window.rtCloudReady||chatBusy){toast(chatBusy?'Poczekaj na odpowiedź':'Zaloguj się do RT ID lub poczekaj na chmurę');return false;}try{const sent=prefix==='home'?startConversation(v):pushUser(v);if(sent)input.value='';return !!sent;}catch(e){toast('Nie udało się wysłać: '+(e.message||'błąd aplikacji'));return false;}}
  function setOverlay(on){overlay.classList.toggle('active',on);overlay.classList.toggle('cancel',on&&cancel);overlay.setAttribute('aria-hidden',String(!on));hint.textContent=cancel?'Puść, aby anulować':'Puść, aby wysłać, przesuń w górę, aby anulować';}
  function result(t){recognized=t||'';input.value=base+(base&&recognized?' ':'')+recognized;}
  async function finish(shouldCancel){
    if(finalizing||phase==='idle')return;finalizing=true;cancel=cancel||shouldCancel;setOverlay(false);
    if(phase==='starting'){finalizing=false;return;}
    try{
      if(phase==='cap'){await cap.stop();await new Promise(r=>setTimeout(r,150));}
      else if(phase==='web'&&rec){await Promise.race([new Promise(resolve=>{doneWeb=resolve;try{rec.stop()}catch(_){resolve()}}),new Promise(resolve=>setTimeout(resolve,1000))]);}
    }catch(_){}
    try{if(capL&&capL.remove)await capL.remove()}catch(_){}capL=null;rec=null;phase='idle';finalizing=false;
    if(cancel){input.value=base;}else if(recognized.trim()){send();}else{input.value=base;toast('Nie rozpoznano mowy.');}
  }
  async function startDictation(){
    if(phase!=='idle')return;phase='starting';base=input.value;recognized='';cancel=false;input.blur();setOverlay(true);
    const language=document.documentElement.lang==='en'?'en-US':'pl-PL';
    if(cap){try{
      const permission=await cap.requestPermissions();if(permission&&permission.speechRecognition==='denied')throw Error('permission');
      if(!pressed){phase='idle';setOverlay(false);return;}
      capL=await cap.addListener('partialResults',d=>result((d&&d.matches&&d.matches[0])||''));
      if(!pressed){if(capL&&capL.remove)await capL.remove();capL=null;phase='idle';setOverlay(false);return;}
      await cap.start({language,partialResults:true,popup:false});phase='cap';if(!pressed)await finish(cancel);
    }catch(e){phase='idle';setOverlay(false);try{if(capL&&capL.remove)await capL.remove()}catch(_){}capL=null;input.value=base;toast('Nie można uruchomić dyktowania. Sprawdź uprawnienie mikrofonu.');}return;}
    if(WebRec){try{
      rec=new WebRec();rec.lang=language;rec.interimResults=true;rec.continuous=true;
      rec.onresult=ev=>{let t='';for(let i=0;i<ev.results.length;i++)t+=ev.results[i][0].transcript;result(t);};
      rec.onerror=()=>{cancel=true;toast('Nie można rozpoznać mowy.');if(doneWeb)doneWeb();else finish(true);};
      rec.onend=()=>{if(doneWeb)doneWeb();else finish(!recognized.trim());};phase='web';rec.start();if(!pressed)await finish(cancel);
    }catch(e){phase='idle';setOverlay(false);input.value=base;toast('Nie można uruchomić dyktowania.');}return;}
    phase='idle';setOverlay(false);toast('Dyktowanie niedostępne na tym urządzeniu.');
  }
  input.addEventListener('pointerdown',e=>{if(e.button!==0||phase!=='idle')return;pressed=true;held=false;cancel=false;startY=e.clientY;try{input.setPointerCapture(e.pointerId)}catch(_){}timer=setTimeout(()=>{timer=null;if(pressed){held=true;startDictation();}},500);});
  input.addEventListener('pointermove',e=>{if(!pressed||!held)return;cancel=(startY-e.clientY)>70;setOverlay(true);});
  function release(wasCancelled){if(!pressed)return;pressed=false;if(timer){clearTimeout(timer);timer=null;}if(held){cancel=cancel||wasCancelled;finish(cancel);}}
  input.addEventListener('pointerup',()=>release(false));input.addEventListener('pointercancel',()=>release(true));input.addEventListener('lostpointercapture',()=>release(true));
  input.addEventListener('contextmenu',e=>{if(held)e.preventDefault()});
  btn.addEventListener('click',()=>{if(activeJob){stopReply();return;}if(phase!=='idle')return;send()});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&input.value.trim()){e.preventDefault();if(phase==='idle')send();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){pressed=false;if(timer)clearTimeout(timer);cancel=true;finish(true);}});
}
document.getElementById('term-send').addEventListener('click',runTerm);
document.getElementById('term-input').addEventListener('keydown',e=>{ if(e.key==='Enter') runTerm(); });

/* ---------- auto-updates (like RT) ---------- */
function verCmp(a,b){ const pa=String(a).replace(/^v/,'').split('.').map(Number), pb=String(b).replace(/^v/,'').split('.').map(Number);
  for(let i=0;i<3;i++){ const d=(pa[i]||0)-(pb[i]||0); if(d) return d>0?1:-1; } return 0; }
async function checkUpdate(){
  try{
    const r=await fetch(SUPA_URL+'/rest/v1/app_versions?select=version,download_url,release_notes&platform=eq.rtcode-android&order=created_at.desc&limit=1',
      { headers:{ apikey:SUPA_ANON, Authorization:'Bearer '+SUPA_ANON } });
    if(!r.ok) return; const rows=await r.json(); const latest=rows&&rows[0]; if(!latest) return;
    if(verCmp(latest.version, RTCODE_VERSION)>0){
      const bar=document.getElementById('update-bar'); if(!bar) return;
      bar.textContent='⬆️ Nowa wersja RTcode '+latest.version+' — pobierz';
      bar.href=latest.download_url||'#'; bar.hidden=false;
      bar.onclick=(e)=>{ const B=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.Browser;
        if(B){ e.preventDefault(); B.open({url:latest.download_url}); } };
    }
  }catch(e){}
}

/* ---------- init ---------- */
applyTheme(); renderProviders(); updateChatModes(); wireComposer('home'); wireComposer('conv'); checkUpdate();
document.getElementById('f-agent-url').value=defaultAgentUrl();
document.getElementById('f-agent-code').value='RTDEMO'; // demo code (matches running rtcode-agent)
