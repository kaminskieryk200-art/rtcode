'use strict';
const {app,BrowserWindow,dialog,ipcMain}=require('electron');
const path=require('path');const {spawn}=require('child_process');
let windowRef=null,agent=null;
function out(message){if(windowRef&&!windowRef.isDestroyed())windowRef.webContents.send('agent-output',String(message));}
function endAgent(){if(agent){agent.kill();agent=null;}}
app.whenReady().then(()=>{
  windowRef=new BrowserWindow({width:640,height:580,minWidth:420,minHeight:420,backgroundColor:'#f7f8fb',webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  windowRef.loadFile(path.join(__dirname,'index.html'));
  windowRef.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  windowRef.webContents.on('will-navigate',e=>e.preventDefault());
  ipcMain.handle('choose-folder',async()=>{const r=await dialog.showOpenDialog(windowRef,{properties:['openDirectory']});return r.canceled?null:r.filePaths[0]||null;});
  ipcMain.handle('start-agent',(_e,folder)=>{
    if(agent)return {error:'Agent już działa. Najpierw go zatrzymaj.'};
    if(typeof folder!=='string'||!path.isAbsolute(folder))return {error:'Wybierz folder.'};
    const child=spawn(process.execPath,[path.join(__dirname,'..','agent.js'),folder],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},shell:false,windowsHide:true});agent=child;
    child.stdout.on('data',b=>out(b.toString()));child.stderr.on('data',b=>out(b.toString()));
    child.on('error',e=>{out('Nie udało się uruchomić agenta: '+e.message);if(agent===child)agent=null;});
    child.on('exit',(code)=>{out('\nAgent zakończył pracę ('+code+').');if(agent===child)agent=null;});
    return {ok:true};
  });
  ipcMain.handle('stop-agent',()=>{endAgent();return {ok:true};});
});
app.on('window-all-closed',()=>{endAgent();app.quit()});app.on('before-quit',endAgent);
