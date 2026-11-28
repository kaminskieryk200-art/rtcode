#!/usr/bin/env node
'use strict';
/* Local experimental terminal UI. Persistent device pairing is NOT implemented. */
const readline=require('node:readline');
const {RTIDClient}=require('./lib/rtid-client');
const {DeviceStore}=require('./lib/device-store');
const {pairDesktop}=require('./lib/pairing-client');
const {loadSynced,reply}=require('./lib/provider-api');
const rtid=new RTIDClient(),devices=new DeviceStore();let busy=false;
const url=process.env.RTCODE_API_URL||'https://api.openai.com/v1';
const model=process.env.RTCODE_MODEL||'';
const apiKey=process.env.RTCODE_API_KEY||'';
let messages=[],active=null;
const interactive=process.stdin.isTTY&&process.stdout.isTTY;
const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:interactive,prompt:'rtcode › '});
function say(s){console.log(s)}
function prompt(){if(interactive&&!active&&!busy)rl.prompt()}
function help(){say('/help — pomoc\n/status — status\n/new — nowa rozmowa\n/stop — zatrzymaj odpowiedź\n/login — zaloguj do RT ID\n/logout — wyloguj\n/connect — parowanie urządzenia\n/devices — lista urządzeń\n/revoke ID — usuń sparowanie na komputerze\n/exit — zakończ')}
async function chat(input){
 const c=new AbortController();active=c;
 try {
  let cfg;
  if(apiKey&&model)cfg={provider:'custom',url,model,key:apiKey,manual:true};
  else cfg=await loadSynced(rtid,devices);
  messages.push({role:'user',content:input});
  const answer=await reply(cfg,messages,c.signal);messages.push({role:'assistant',content:answer});say('\nRTcode: '+answer+'\n');
 }catch(e){if(messages.at(-1)?.role==='user')messages.pop();say(e.name==='AbortError'?'Odpowiedź zatrzymana.':'Błąd: '+e.message)}finally{if(active===c)active=null;prompt()}
}
function question(label,hidden=false){return new Promise(resolve=>{if(hidden&&interactive){const prior=rl._writeToOutput;rl._writeToOutput=function(text){if(text===label)prior.call(rl,text)};rl.question(label,answer=>{rl._writeToOutput=prior;process.stdout.write('\n');resolve(answer)});}else rl.question(label,resolve);});}
async function command(task){busy=true;try{await task()}catch(e){say('Błąd: '+e.message)}finally{busy=false;prompt()}}
say('\n  RTcode  |  terminal eksperymentalny\n  /help — komendy\n');
rl.on('line',line=>{const s=line.trim();if(!s){prompt();return;}
 if(s==='/help'){help();prompt();return}
 if(s==='/status'){say('Model: '+(model||'nie ustawiono')+' · sparowanych: '+devices.list().length+' · usługa w tle: niedostępna');prompt();return}
 if(s==='/stop'){if(active)active.abort();else{say('Brak aktywnego żądania.');prompt()}return}
 if(s==='/exit'){if(active)active.abort();rl.close();return}
 if(active||busy){say('Zadanie trwa.');return}
 if(s==='/new'){messages=[];say('Nowa rozmowa.');prompt();return}
 if(s==='/login'){if(!interactive){say('Logowanie wymaga terminala.');return}command(async()=>{const login=await question('RT ID lub e-mail: '),password=await question('Hasło: ',true);const user=await rtid.login(login,password);messages=[];say('Zalogowano: '+(user.email||user.id));try{const c=await loadSynced(rtid);say('Synchronizacja RT ID: '+c.provider+' · '+c.model);}catch(e){say('API RT ID: '+e.message)}});return}
 if(s==='/logout'){command(async()=>{await rtid.logout();messages=[];say('Wylogowano z RT ID.');});return}
 if(s==='/devices'){for(const d of devices.list())say(d.id+'  '+d.name);if(!devices.list().length)say('Brak sparowanych urządzeń.');prompt();return}
 if(s.startsWith('/revoke ')){say(devices.revoke(s.slice(8).trim())?'Usunięto lokalny klucz urządzenia.':'Nie znaleziono urządzenia.');prompt();return}
 if(s==='/connect'){if(!interactive){say('Parowanie wymaga terminala.');return}command(async()=>{await rtid.access();const result=await pairDesktop({rpc:(n,a)=>rtid.rpc(n,a),store:devices,showCode:code=>say('Kod: '+code+' (ważny 2 minuty). Wpisz go w aplikacji RTcode zalogowanej na to samo RT ID.'),askCompare:async sas=>{say('Porównaj kod na telefonie: '+sas);return /^(t|tak|y|yes)$/i.test((await question('Czy kody są identyczne? [tak/nie] ')).trim());}});say('Sparowano urządzenie '+result.id+'. Uwaga: usługa w tle i zdalny dostęp nie są jeszcze gotowe.');});return}
 if(s.startsWith('/')){say('Nieznana komenda. Wpisz /help.');prompt();return}
 chat(s);
});
rl.on('SIGINT',()=>{if(active){active.abort();return;}rl.close()});
rl.on('close',()=>{if(active)active.abort();process.stdin.pause()});
prompt();
