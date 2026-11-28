/* Persistent non-extractable WebCrypto keys in IndexedDB. This is NOT a claim
   that Android Keystore is used; storage support varies by WebView. */
(() => {
 const DB='rtcode-paired-devices-v1',STORE='devices';
 function db(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});r.onerror=()=>reject(r.error||Error('IndexedDB unavailable'));r.onblocked=()=>reject(Error('IndexedDB upgrade blocked'));r.onsuccess=()=>resolve(r.result);});}
 async function transact(mode,fn){const d=await db();try{return await new Promise((resolve,reject)=>{const t=d.transaction(STORE,mode);let request;try{request=fn(t.objectStore(STORE));}catch(e){t.abort();reject(e);return;}t.oncomplete=()=>resolve(request?.result);t.onerror=()=>reject(t.error||Error('Storage error'));t.onabort=()=>reject(t.error||Error('Storage aborted'));});}finally{d.close();}}
 const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{16,128}$/.test(id);
 function scoped(account,id){if(!validId(account)||!validId(id))throw Error('Invalid account or device');return account+':'+id;}
 async function add(account,id,raw,name='Komputer'){if(!(raw instanceof Uint8Array)||raw.length!==32||typeof name!=='string'||name.length>128)throw Error('Invalid device');const k=await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveKey','deriveBits']);const record={id:scoped(account,id),account,deviceId:id,name,key:k,createdAt:new Date().toISOString()};await transact('readwrite',s=>s.put(record));const saved=await transact('readonly',s=>s.get(record.id));if(!saved?.key||saved.key.extractable||saved.key.type!=='secret')throw Error('Secure key persistence unsupported');}
 async function get(account,id){return (await transact('readonly',s=>s.get(scoped(account,id))))||null;}
 async function list(account){if(!validId(account))throw Error('Invalid account');const records=await transact('readonly',s=>s.getAll());return records.filter(r=>r.account===account).map(r=>({id:r.deviceId,name:r.name,createdAt:r.createdAt}));}
 async function revoke(account,id){await transact('readwrite',s=>s.delete(scoped(account,id)));}
 globalThis.RTCodeDeviceStore={add,get,list,revoke};
})();
