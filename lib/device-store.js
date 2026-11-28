'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
// Sensitive per-user data. Unix modes are enforced; Windows depends on directory ACLs.
class DeviceStore {
 constructor(dir=path.join(os.homedir(),'.rtcode')){this.dir=path.resolve(dir);this.file=path.join(this.dir,'devices.json');}
 init(){fs.mkdirSync(this.dir,{recursive:true,mode:0o700});const s=fs.lstatSync(this.dir);if(!s.isDirectory()||s.isSymbolicLink())throw Error('Invalid configuration directory');if(process.platform!=='win32'){if(s.uid!==process.getuid())throw Error('Configuration directory owner mismatch');fs.chmodSync(this.dir,0o700);}}
 read(){this.init();let s;try{s=fs.lstatSync(this.file)}catch(e){if(e.code==='ENOENT')return {version:1,devices:{}};throw e}if(!s.isFile()||s.isSymbolicLink()||s.size>1048576)throw Error('Invalid device store');if(process.platform!=='win32'&&(s.uid!==process.getuid()||(s.mode&0o077)!==0))throw Error('Unsafe device store permissions');const state=JSON.parse(fs.readFileSync(this.file,'utf8'));if(state.version!==1||!state.devices||typeof state.devices!=='object'||Array.isArray(state.devices))throw Error('Invalid device store');return state;}
 write(state){this.init();const tmp=path.join(this.dir,'.devices-'+crypto.randomBytes(12).toString('hex'));let fd;try{fd=fs.openSync(tmp,'wx',0o600);fs.writeFileSync(fd,JSON.stringify(state));fs.fsyncSync(fd);fs.closeSync(fd);fd=null;fs.renameSync(tmp,this.file)}finally{if(fd!==null&&fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(tmp)}catch(e){if(e.code!=='ENOENT')throw e}}}
 add(id,name,key){if(!/^[a-zA-Z0-9_-]{16,128}$/.test(id)||typeof name!=='string'||name.length>128||!Buffer.isBuffer(key)||key.length!==32)throw Error('Invalid device');const s=this.read();s.devices[id]={name,key:key.toString('base64'),createdAt:new Date().toISOString()};this.write(s);}
 get(id){const d=this.read().devices[id];if(!d)return null;const key=Buffer.from(d.key,'base64');if(key.length!==32)throw Error('Invalid key');return {id,name:d.name,key,createdAt:d.createdAt};}
 list(){return Object.entries(this.read().devices).map(([id,d])=>({id,name:d.name,createdAt:d.createdAt}));}
 revoke(id){const s=this.read();if(!Object.hasOwn(s.devices,id))return false;delete s.devices[id];this.write(s);return true;}
}
module.exports={DeviceStore};
