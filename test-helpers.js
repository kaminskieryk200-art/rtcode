'use strict';
// Test helpers: loading the browser (android/) modules inside Node.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ROOT=__dirname;
const ANDROID=path.join(ROOT,'android');

// Loads an android/ IIFE module in an isolated context that exposes the
// browser globals the module expects (WebCrypto, TextEncoder, btoa/atob).
function loadAndroid(file,sandbox){
  const code=fs.readFileSync(path.join(ANDROID,file),'utf8');
  const context=vm.createContext(Object.assign({
    TextEncoder,TextDecoder,
    crypto:{subtle:globalThis.crypto.subtle,getRandomValues:(a)=>globalThis.crypto.getRandomValues(a)},
    btoa:(s)=>Buffer.from(s,'binary').toString('base64'),
    atob:(s)=>Buffer.from(s,'base64').toString('binary'),
    console,
  },sandbox||{}));
  context.globalThis=context;
  vm.runInContext(code,context,{filename:file});
  return context;
}

// Minimal DOM stub: enough for the UI modules that only attach listeners.
function fakeElement(){
  const el={
    _listeners:{},style:{cssText:'',setProperty(){}},dataset:{},children:[],
    classList:{_s:new Set(),add(c){this._s.add(c)},remove(c){this._s.delete(c)},toggle(c,v){v?this._s.add(c):this._s.delete(c)},contains(c){return this._s.has(c)}},
    value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,
    addEventListener(type,fn){(this._listeners[type]=this._listeners[type]||[]).push(fn)},
    removeEventListener(){},
    appendChild(c){this.children.push(c);return c},
    replaceChildren(...c){this.children=c},
    prepend(c){this.children.unshift(c)},
    setAttribute(){},getAttribute(){return null},removeAttribute(){},
    querySelector(){return null},querySelectorAll(){return []},
    focus(){},click(){},remove(){},
    getBoundingClientRect(){return{top:0,left:0,width:0,height:0}},
    closest(){return null},
  };
  el.fire=(type,...args)=>{const list=el._listeners[type]||[];let last;for(const fn of list)last=fn(...args);return last;};
  return el;
}

function fakeDocument(ids){
  const map={};
  const ids2=ids||[];
  for(const id of ids2)map[id]=fakeElement();
  return {
    map,
    getElementById(id){return map[id]||null},
    createElement(){return fakeElement()},
    querySelector(){return null},
    querySelectorAll(){return []},
    addEventListener(){},
    body:fakeElement(),
  };
}

module.exports={ROOT,ANDROID,loadAndroid,fakeElement,fakeDocument};
