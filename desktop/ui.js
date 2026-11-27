'use strict';let folder=null;const output=document.getElementById('output');
document.getElementById('choose').onclick=async()=>{let f=await window.rtcode.choose();if(f){folder=f;document.getElementById('folder').textContent=f;}};
document.getElementById('start').onclick=async()=>{if(!folder){output.textContent='Wybierz folder.';return}output.textContent='Uruchamianie agenta…\n';const r=await window.rtcode.start(folder);if(r.error)output.textContent=r.error;};
document.getElementById('stop').onclick=async()=>{await window.rtcode.stop();output.textContent+='\nZatrzymano.';};
window.rtcode.onOutput(s=>{output.textContent+=s;output.scrollTop=output.scrollHeight;});
