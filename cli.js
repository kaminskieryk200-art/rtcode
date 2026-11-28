#!/usr/bin/env node
'use strict';
/* Local experimental terminal UI. Persistent device pairing is NOT implemented. */
const readline=require('node:readline');
const {RTIDClient}=require('./lib/rtid-client');
const {DeviceStore}=require('./lib/device-store');
const {pairDesktop}=require('./lib/pairing-client');
const rtid=new RTIDClient(),devices=new DeviceStore();let busy=false;
const url=process.env.RTCODE_API_URL||'https://api.openai.com/v1';
const model=process.env.RTCODE_MODEL||'';
const apiKey=process.env.RTCODE_API_KEY||'';
let messages=[],active=null;
const interactive=process.stdin.isTTY&&process.stdout.isTTY;
const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:interactive,prompt:'rtcode › '});
function say(s){console.log(s)}
function prompt(){if(interactive&&!active&&!busy)rl.prompt()}
function help(){say('/help — pomoc\n/status — status\n/new — nowa rozmowa\n/stop — zatrzymaj odpowiedź\n/login — zaloguj do RT ID\n/connect — parowanie urządzenia\n/devices — lista urządzeń\n/revoke ID — usuń sparowanie na komputerze\n/exit — zakończ')}
async function chat(input){
 if(!apiKey||!model){say('Ustaw RTCODE_API_KEY i RTCODE_MODEL w środowisku. Opcjonalnie RTCODE_API_URL (API zgodne z OpenAI).');return;}
 let base;try{base=new URL(url);if(base.protocol!=='https:'&&!(base.protocol==='http:'&&['127.0.0.1','localhost','::1'].includes(base.hostname)))throw Error('HTTPS required');}catch{say('Nieprawidłowy adres API — wymagany HTTPS (HTTP tylko dla localhost).');return;}
 const c=new AbortController();active=c;messages.push({role:'user',content:input});
 try{
  const res=await fetch(base.href.replace(/\/+$/,'')+'/chat/completions',{method:'POST',signal:c.signal,headers:{'content-type':'application/json','authorization':'Bearer '+apiKey},body:JSON.stringify({model,messages})});
  const data=await res.json();if(!res.ok)throw Error(`HTTP ${res.status}: ${data.error?.message||'błąd dostawcy'}`);
  const answer=data.choices?.[0]?.message?.content;if(typeof answer!=='string'||!answer)throw Error('Pusta odpowiedź dostawcy');messages.push({role:'assistant',content:answer});say('\nRTcode: '+answer+'\n');
 }catch(e){messages.pop();say(e.name==='AbortError'?'Odpowiedź zatrzymana.':'Błąd: '+e.message)}finally{if(active===c)active=null;prompt()}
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
 if(s==='/login'){if(!interactive){say('Logowanie wymaga terminala.');return}command(async()=>{const login=await question('RT ID lub e-mail: '),password=await question('Hasło: ',true);const user=await rtid.login(login,password);say('Zalogowano: '+(user.email||user.id));});return}
 if(s==='/devices'){for(const d of devices.list())say(d.id+'  '+d.name);if(!devices.list().length)say('Brak sparowanych urządzeń.');prompt();return}
 if(s.startsWith('/revoke ')){say(devices.revoke(s.slice(8).trim())?'Usunięto lokalny klucz urządzenia.':'Nie znaleziono urządzenia.');prompt();return}
 if(s==='/connect'){if(!interactive){say('Parowanie wymaga terminala.');return}command(async()=>{await rtid.access();const result=await pairDesktop({rpc:(n,a)=>rtid.rpc(n,a),store:devices,showCode:code=>say('Kod: '+code+' (ważny 2 minuty). Wpisz go w aplikacji RTcode zalogowanej na to samo RT ID.'),askCompare:async sas=>{say('Porównaj kod na telefonie: '+sas);return /^(t|tak|y|yes)$/i.test((await question('Czy kody są identyczne? [tak/nie] ')).trim());}});say('Sparowano urządzenie '+result.id+'. Uwaga: usługa w tle i zdalny dostęp nie są jeszcze gotowe.');});return}
 if(s.startsWith('/')){say('Nieznana komenda. Wpisz /help.');prompt();return}
 chat(s);
});
rl.on('SIGINT',()=>{if(active){active.abort();return;}rl.close()});
rl.on('close',()=>{if(active)active.abort();process.stdin.pause()});
prompt();
