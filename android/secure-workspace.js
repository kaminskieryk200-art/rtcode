/* Experimental RTcode encrypted workspace bridge: no shell access. */
(() => {
  let channel=null, key=null, pending=new Map(), connected=false, currentPath='';
  const enc=new TextEncoder(), dec=new TextDecoder();
  const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
  const hash=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
  const b64=b=>{const v=new Uint8Array(b);let out='';for(let i=0;i<v.length;i+=8192)out+=String.fromCharCode(...v.subarray(i,i+8192));return btoa(out);};
  const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  async function seal(o){let iv=crypto.getRandomValues(new Uint8Array(12));let data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(o)));return {iv:b64(iv),data:b64(data)};}
  async function open(p){return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(p.iv)},key,un64(p.data))));}
  function disconnect(){if(channel){channel.unsubscribe();channel=null;} connected=false;key=null; for(const x of pending.values()){clearTimeout(x.timer);x.reject(Error('Rozłączono'));}pending.clear();}
  function rpc(op,fields={}){return new Promise(async (resolve,reject)=>{if(!channel||!key)return reject(Error('Komputer niepołączony'));let id=crypto.randomUUID().replace(/-/g,'');let timer=setTimeout(()=>{pending.delete(id);reject(Error('Brak odpowiedzi agenta'));},15000);pending.set(id,{resolve,reject,timer});try{const status=await channel.send({type:'broadcast',event:'request',payload:await seal({id,op,...fields})});if(status!=='ok')throw Error('Nie udało się wysłać żądania');}catch(e){clearTimeout(timer);pending.delete(id);reject(e);}});}
  async function connect(){
    let secret=(document.getElementById('f-supa-code').value||'').trim().toLowerCase();
    if(!/^[0-9a-f]{64}$/.test(secret)){toast('Podaj 64-znakowy kod nowego agenta');return;}
    if(!window.supabase||!crypto.subtle){toast('Brak biblioteki Supabase lub WebCrypto');return;}
    disconnect();setPair('','Łączenie z bezpiecznym agentem…');
    try{key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode('rtcode-v1-key:'+secret)),{name:'AES-GCM'},false,['encrypt','decrypt']);
      let topic='rtcode-secure-v1-'+await hash('rtcode-v1-channel:'+secret);secret='';
      let client=window.supabase.createClient(SUPA_URL,SUPA_ANON);channel=client.channel(topic,{config:{broadcast:{self:false}}});
      channel.on('broadcast',{event:'response'},async ({payload})=>{try{let m=await open(payload),p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error)):p.resolve(m.result);}catch{}});
      await new Promise((resolve,reject)=>{let t=setTimeout(()=>reject(Error('Nie udało się połączyć z Realtime')),12000);channel.subscribe(s=>{if(s==='SUBSCRIBED'){clearTimeout(t);resolve();} else if(s==='CHANNEL_ERROR'||s==='TIMED_OUT'){clearTimeout(t);reject(Error(s));}})});
      const info=await rpc('hello');connected=true;state.laptop.connected=false;setPair('ok','Połączono · '+info.rootName+' (tylko pliki)');
      document.getElementById('laptop-info').textContent='Podłączony folder: '+info.rootName+' — dostęp do plików. Terminal i automatyczne polecenia są w tym trybie wyłączone.';toast('Połączono z folderem');
    }catch(e){disconnect();setPair('','Nie połączono');toast(e.message);}
  }
  connectSupa=connect;
  connectLaptop=()=>toast('Stary agent LAN jest wyłączony w tej wersji roboczej');
  const oldOpenList=openList;
  openList=function(name){if(!connected){oldOpenList(name);return;} if(name==='Projects'){renderDir('');}else renderDir(currentPath);};
  async function renderDir(dir){
    currentPath=dir;document.getElementById('list-title').textContent=dir||'Projekt';const body=document.getElementById('list-body');body.replaceChildren();show('screen-list');
    const label=document.createElement('p');label.className='m-sub';label.style.padding='14px';label.textContent='Podłączony komputer · '+(dir||'/');body.appendChild(label);
    if(dir){const b=document.createElement('button');b.className='row';b.textContent='← Folder wyżej';b.onclick=()=>renderDir(dir.split('/').slice(0,-1).join('/'));body.appendChild(b);}
    try{let entries=await rpc('list',{path:dir});for(const item of entries){let b=document.createElement('button');b.className='row';b.textContent=(item.type==='dir'?'📁 ':'📄 ')+item.name;let p=dir?dir+'/'+item.name:item.name;b.onclick=()=>item.type==='dir'?renderDir(p):editFile(p);body.appendChild(b);}if(!entries.length){let p=document.createElement('p');p.className='m-sub';p.textContent='Pusty folder';body.appendChild(p);}}
    catch(e){let p=document.createElement('p');p.className='m-sub';p.textContent='Błąd: '+e.message;body.appendChild(p);}
  }
  async function editFile(path){
    try{let f=await rpc('read',{path});document.getElementById('list-title').textContent=path;let body=document.getElementById('list-body');body.replaceChildren();
      let back=document.createElement('button');back.className='btn-block ghost';back.textContent='← Pliki';back.onclick=()=>{if(area.value!==f.content&&!confirm('Odrzucić niezapisane zmiany?'))return;renderDir(currentPath)};body.appendChild(back);
      let area=document.createElement('textarea');area.className='field';area.style.cssText='width:100%;min-height:45vh;font:13px monospace;white-space:pre;';area.value=f.content;body.appendChild(area);
      let save=document.createElement('button');save.className='btn-block primary';save.textContent='Zapisz na komputerze';save.onclick=async()=>{if(!confirm('Zapisać zmiany w pliku '+path+' na komputerze?'))return;save.disabled=true;try{const value=area.value;let updated=await rpc('write',{path,content:value,hash:f.hash});f={content:value,hash:updated.hash};toast('Zapisano');}catch(e){toast('Błąd: '+e.message);}finally{save.disabled=false;}};body.appendChild(save);
    }catch(e){toast('Błąd: '+e.message);}
  }
})();
