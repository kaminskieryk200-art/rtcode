/* Flow: sequential text prompts only. Never executes model output as commands. */
(() => {
  let running=false, stop=false;
  const input=document.getElementById('flow-steps'), run=document.getElementById('flow-run'), halt=document.getElementById('flow-stop');
  const status=document.getElementById('flow-status'), results=document.getElementById('flow-results');
  halt.addEventListener('click',()=>{ if(running){stop=true;halt.disabled=true;status.textContent='Zatrzymanie po bieżącym żądaniu. Dostawca może naliczyć koszt.';} });
  run.addEventListener('click',async()=>{
    if(running)return;
    const steps=input.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(!steps.length||steps.length>5||steps.some(x=>x.length>3000)){status.textContent='Podaj od 1 do 5 kroków (do 3000 znaków każdy), po jednym w każdej linii.';return;}
    if(!state.active||!state.cfg[state.active]){status.textContent='Najpierw podłącz dostawcę i wybierz model w ustawieniach.';return;}
    if(!window.confirm(`Uruchomić ${steps.length} wywołań modelu? Dostawca może naliczyć opłaty.`))return;
    const provider=state.active,cfg={...state.cfg[provider]}; running=true;stop=false;run.disabled=true;halt.disabled=false;input.disabled=true;results.replaceChildren();
    let messages=[{role:'system',content:'You are carrying out a text-only workflow. Answer each instruction using earlier results where useful. You have no access to tools, devices, or external systems. Never claim to have performed actions.'}];
    try{
      for(let i=0;i<steps.length && !stop;i++){
        status.textContent=`Krok ${i+1}/${steps.length}…`;messages.push({role:'user',content:steps[i]});
        const text=await rtCall(provider,cfg,messages);messages.push({role:'assistant',content:text});
        const el=document.createElement('div');el.className='flow-result';el.textContent=`${i+1}. ${steps[i]}\n\n${text||'(pusta odpowiedź)'}`;results.appendChild(el);
      }
      status.textContent=stop?'Zatrzymano po bieżącym kroku.':'Zakończono. Wyniki pozostają tylko na tym ekranie.';
    }catch(e){status.textContent='Flow przerwany: '+(e.status?'HTTP '+e.status:'błąd połączenia lub modelu')+'. Wyniki ukończonych kroków pozostają poniżej.';}
    finally{running=false;run.disabled=false;halt.disabled=true;input.disabled=false;}
  });
})();
