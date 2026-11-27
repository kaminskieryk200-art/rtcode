'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('rtcode',{choose:()=>ipcRenderer.invoke('choose-folder'),start:folder=>ipcRenderer.invoke('start-agent',folder),stop:()=>ipcRenderer.invoke('stop-agent'),onOutput:fn=>ipcRenderer.on('agent-output',(_e,text)=>fn(text))});
