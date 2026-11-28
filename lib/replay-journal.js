'use strict';
const fs=require('node:fs'),path=require('node:path');
// A single gateway process owns the journal. An orphaned lock after a crash
// must be removed manually after confirming the prior gateway is dead.
// Persist before side effects: a crash can lose an operation but cannot replay it.
class ReplayJournal {
 constructor(dir){this.dir=path.resolve(dir);fs.mkdirSync(this.dir,{recursive:true,mode:0o700});const st=fs.lstatSync(this.dir);if(st.isSymbolicLink()||!st.isDirectory())throw Error('Invalid journal directory');if(process.platform!=='win32'){if(st.uid!==process.getuid())throw Error('Wrong owner');fs.chmodSync(this.dir,0o700);}this.lock=path.join(this.dir,'replay.lock');this.file=path.join(this.dir,'replay.log');this.lockFd=fs.openSync(this.lock,'wx',0o600);this.closed=false;this.ids=new Set();
 try{try{const s=fs.lstatSync(this.file);if(!s.isFile()||s.isSymbolicLink()||s.size>64*1024*1024)throw Error('Invalid replay journal');if(process.platform!=='win32'&&(s.uid!==process.getuid()||(s.mode&0o077)))throw Error('Unsafe journal permissions');const lines=fs.readFileSync(this.file,'utf8');if(lines&&!lines.endsWith('\n'))throw Error('Corrupted replay journal');for(const line of lines.split('\n')){if(!line)continue;if(!/^[A-Za-z0-9_-]{16,128}$/.test(line))throw Error('Corrupted replay journal');this.ids.add(line);}}catch(e){if(e.code!=='ENOENT')throw e;}this.fd=fs.openSync(this.file,fs.constants.O_WRONLY|fs.constants.O_APPEND|fs.constants.O_CREAT|(fs.constants.O_NOFOLLOW||0),0o600);fs.writeFileSync(this.lockFd,String(process.pid));fs.fsyncSync(this.lockFd);}catch(e){fs.closeSync(this.lockFd);fs.unlinkSync(this.lock);throw e;}}
 consume(id){if(this.closed)throw Error('Journal closed');if(typeof id!=='string'||!(/^[A-Za-z0-9_-]{16,128}$/).test(id))throw Error('Invalid message ID');if(this.ids.has(id))return false;const data=Buffer.from(id+'\n');let off=0;while(off<data.length)off+=fs.writeSync(this.fd,data,off,data.length-off);fs.fsyncSync(this.fd);this.ids.add(id);return true;}
 close(){if(this.closed)return;this.closed=true;fs.closeSync(this.fd);fs.closeSync(this.lockFd);fs.unlinkSync(this.lock);}
}
module.exports={ReplayJournal};
