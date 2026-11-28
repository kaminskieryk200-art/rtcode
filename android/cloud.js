/* RTcode cloud history: user-authenticated, private RLS; messages are not end-to-end encrypted. */
(() => {
  window.rtCloudReady=false;
  let client=null,user=null,history=[],revisions=new Map(),queue=[],busy=false,blocked=false;
  let button=document.createElement('button');button.className='dn';button.textContent='☁ RT ID';document.querySelector('.drawer-nav').prepend(button);
  let banner=document.createElement('div');banner.style.cssText='font:12px system-ui;padding:5px 14px;text-align:center;background:#f4f4f5;color:#555';banner.textContent='Chmura: logowanie wymagane';app.prepend(banner);
  const notices=Array.from(document.querySelectorAll('#screen-chat .composer-wrap,#screen-conv .composer-wrap')).map(w=>{const b=document.createElement('button');b.type='button';b.className='cloud-notice';b.textContent='RT ID: sprawdzanie połączenia…';b.onclick=()=>account();w.prepend(b);return b;});
  function status(s,bad=false){banner.textContent=s;banner.style.color=bad?'#ad2525':'#555';for(const n of notices){n.hidden=window.rtCloudReady&&!bad;n.textContent=s+(window.rtCloudReady?'':' · RT ID');}}
  function refreshUi(){renderRecents();}
  readHistory=()=>history;
  saveHistory=()=>{
    if(!user||!chatId||!convo.length)return;
    const snap={id:chatId,user_id:user.id,title:(document.getElementById('conv-title').textContent||'Rozmowa').slice(0,300),messages:JSON.parse(JSON.stringify(convo)),updated_at:new Date().toISOString()};
    history=[{id:snap.id,title:snap.title,messages:snap.messages},...history.filter(c=>c.id!==snap.id)];
    queue.push(snap);refreshUi();pump();
  };
  async function pump(){
    if(busy||blocked||!user)return;busy=true;
    while(queue.length){const item=queue[0];status('Chmura: zapisywanie…');try{
      const rev=revisions.get(item.id);let q;
      if(rev===undefined)q=client.from('rtcode_conversations').insert({...item,revision:1}).select('revision');
      else q=client.from('rtcode_conversations').update({...item,revision:rev+1}).eq('id',item.id).eq('revision',rev).select('revision');
      let {data,error}=await q;if(error)throw error;if(!data||!data.length)throw Error('Konflikt zmian na innym urządzeniu — nie nadpisano danych.');
      revisions.set(item.id,data[0].revision);queue.shift();
    }catch(e){blocked=true;status('Nie zapisano w chmurze — '+(e.message||'błąd połączenia')+'. Otwórz Konto i chmura, aby ponowić.',true);break;}}
    busy=false;if(!queue.length)status('Chmura: zapisano');
  }
  async function updateAvatar(){
    const target=document.getElementById('drawer-avatar');if(!target)return;target.replaceChildren();target.style.background='';
    if(!user){target.textContent='?';return;}
    try{let {data}=await client.from('profiles').select('username,avatar_class').eq('id',user.id).maybeSingle();
      let name=data?.username||user.email||'RT';let avatar=data?.avatar_class||'';target.setAttribute('aria-label',name);
      if(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(avatar)&&avatar.length<1000000){let img=document.createElement('img');img.src=avatar;img.alt='';target.appendChild(img);}
      else {target.textContent=name.charAt(0).toUpperCase();let colors={'avatar-green':'#4fa877','avatar-blue':'#557cd0','avatar-purple':'#8567c7','avatar-orange':'#d99352','avatar-cyan':'#45a7b2'};target.style.background=colors[avatar]||'#72758a';}
    }catch{target.textContent=(user.email||'R').charAt(0).toUpperCase();}
  }
  async function load(){
    if(!user)return;updateAvatar();window.rtCloudReady=false;status('Chmura: pobieranie rozmów…');
    const {data,error}=await client.from('rtcode_conversations').select('id,title,messages,revision,updated_at').order('updated_at',{ascending:false});
    if(error){status('Nie udało się pobrać rozmów: '+error.message,true);return;}
    history=(data||[]).map(x=>({id:x.id,title:x.title,messages:x.messages}));revisions=new Map((data||[]).map(x=>[x.id,x.revision]));window.rtCloudReady=true;refreshUi();status('Chmura: połączono');window.rtSyncProviders?.().catch(()=>{});
  }
  function loginEmail(input){const v=input.trim().replace(/^@/,'');return v.includes('@')?v:v.toLowerCase().replace(/\s+/g,'')+'@rise.internal';}
  function authError(e){let msg=(e&&e.message)||'Spróbuj ponownie';if(/invalid login credentials/i.test(msg))return 'Nieprawidłowy login, e-mail lub hasło.';if(/user already registered/i.test(msg))return 'Konto już istnieje. Wybierz Zaloguj.';if(/database error saving new user/i.test(msg))return 'Nie udało się utworzyć profilu. Nazwa przed znakiem @ może być już zajęta; spróbuj innego e-maila.';return msg;}
  async function login(){const email=loginEmail(document.getElementById('cloud-email').value),password=document.getElementById('cloud-password').value;if(!email||!password){toast('Podaj login lub e-mail i hasło');return;}try{const {data,error}=await client.auth.signInWithPassword({email,password});if(error)throw error;user=data.user;document.getElementById('cloud-password').value='';closeModal();await load();}catch(e){toast(authError(e));}}
  function registerForm(){
    openModal(`<h3>Utwórz RT ID</h3><p class="m-sub">Jedno konto do RT i RTcode. Jeśli masz już konto RT, wróć i zaloguj się tym samym e-mailem i hasłem — nie twórz nowego konta.</p><input class="field" id="register-email" type="email" placeholder="Twój e-mail" autocomplete="email"><input class="field" id="register-password" type="password" placeholder="Hasło (minimum 8 znaków)" autocomplete="new-password"><input class="field" id="register-confirm" type="password" placeholder="Powtórz hasło" autocomplete="new-password"><p class="m-sub">W obecnej konfiguracji adres e-mail nie jest potwierdzany wiadomością. Profil w RT otrzyma początkowo nazwę z części adresu przed @.</p><p class="m-sub" id="register-error" role="alert"></p><div class="m-actions"><button class="btn-block primary" id="register-submit">Zarejestruj</button><button class="btn-block ghost" id="register-back">Mam już konto</button></div>`);
    document.getElementById('register-back').onclick=account;
    document.getElementById('register-submit').onclick=async()=>{
      const email=document.getElementById('register-email').value.trim(),password=document.getElementById('register-password').value,confirm=document.getElementById('register-confirm').value,err=document.getElementById('register-error'),btn=document.getElementById('register-submit');
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){err.textContent='Podaj prawidłowy e-mail.';return;}if(password.length<8){err.textContent='Hasło musi mieć co najmniej 8 znaków.';return;}if(password!==confirm){err.textContent='Hasła nie są takie same.';return;}
      btn.disabled=true;err.textContent='';try{const {data,error}=await client.auth.signUp({email,password,options:{data:{username:email.split('@')[0]}}});if(error)throw error;document.getElementById('register-password').value='';document.getElementById('register-confirm').value='';
        if(data.session&&data.user){user=data.user;closeModal();await load();toast('RT ID utworzone');}else{err.textContent='Sprawdź e-mail lub zaloguj się na utworzone konto.';}
      }catch(e){err.textContent=authError(e);}finally{btn.disabled=false;}
    };
  }
  async function logout(){if(queue.length||busy||chatBusy){toast('Najpierw zapisz oczekujące zmiany i zakończ odpowiedź.');return;}await client.auth.signOut();user=null;updateAvatar();history=[];revisions.clear();window.rtCloudReady=false;convo=[];chatId=null;document.getElementById('messages').replaceChildren();closeModal();show('screen-chat');refreshUi();status('Chmura: logowanie wymagane');}
  function account(){
    if(!client){toast('Nie udało się uruchomić połączenia z chmurą');return;}
    openModal(`<h3>RT ID</h3><p class="m-sub">Jedno konto do RT i RTcode. Konto RT z adresem e-mail: użyj tego e-maila. Rozmowy są zapisywane w Supabase na Twoim koncie, nie jako zaszyfrowane end-to-end. Przy braku internetu niezapisane zmiany pozostają jedynie w pamięci — nie zamykaj aplikacji. Dane logowania do konta to nie klucze API modeli.</p><div id="cloud-fields"></div><div class="m-actions" id="cloud-actions"></div>`);
    let fields=document.getElementById('cloud-fields'),actions=document.getElementById('cloud-actions');
    const add=(text,fn)=>{let b=document.createElement('button');b.className='btn-block ghost';b.textContent=text;b.onclick=fn;actions.appendChild(b)};
    if(user){let p=document.createElement('p');p.className='m-sub';p.textContent='Zalogowano: '+(user.email||'konto');fields.appendChild(p);if(queue.length)add('Ponów zapis',()=>{blocked=false;pump()});add('Odśwież rozmowy',()=>{if(queue.length||chatBusy){toast('Najpierw zapisz zmiany');return}closeModal();load()});add('Wyloguj',logout);}
    else {fields.innerHTML='<input class="field" id="cloud-email" type="text" placeholder="E-mail RT lub login konta bez e-maila" autocomplete="username"><input class="field" id="cloud-password" type="password" placeholder="Hasło" autocomplete="current-password">';add('Zaloguj',login);add('Zarejestruj',registerForm);}
    add('Zamknij',closeModal);
  }
  window.rtOpenAccount=account;window.rtGetCloudClient=()=>client;button.onclick=account;
  window.addEventListener('beforeunload',e=>{if(queue.length){e.preventDefault();e.returnValue='';}});
  try{if(!window.supabase)throw Error('Brak biblioteki Supabase');client=window.supabase.createClient(SUPA_URL,SUPA_ANON,{auth:{storageKey:'rtcode-cloud-auth',persistSession:true,autoRefreshToken:true}});client.auth.getSession().then(async ({data,error})=>{if(error)throw error;user=data.session?.user||null;if(user)await load();else{refreshUi();status('Chmura: logowanie wymagane');}}).catch(e=>status('Chmura niedostępna: '+e.message,true));}catch(e){status('Chmura niedostępna: '+e.message,true);}
})();
