'use strict';
const assert=require('assert'),fs=require('fs/promises'),os=require('os'),path=require('path');
const {makeCipher,workspace}=require('./agent');
(async()=>{
 const s='ab'.repeat(32),a=makeCipher(s),b=makeCipher(s),packet=a.seal({id:'123',op:'hello'});
 assert.deepStrictEqual(b.open(packet),{id:'123',op:'hello'});assert.throws(()=>makeCipher('cd'.repeat(32)).open(packet));
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'rtcode-check-')),root=await fs.realpath(tmp);
 try{
  await fs.writeFile(path.join(root,'x.txt'),'hello');const w=workspace(root);
  let r=await w.read('x.txt');assert.equal(r.content,'hello');await w.write('x.txt','changed',r.hash);assert.equal((await w.read('x.txt')).content,'changed');
  await assert.rejects(w.write('x.txt','oops',r.hash));await assert.rejects(w.read('../outside'));
  try{await fs.symlink(os.tmpdir(),path.join(root,'external'),'dir');await assert.rejects(w.list('external'));}
  catch(e){if(!['EPERM','EACCES','ENOSYS'].includes(e.code))throw e;console.log('Symlink test skipped: OS does not allow creating symlinks.');}
  assert.deepStrictEqual((await w.list('')).map(x=>x.name),['x.txt']);console.log('PASS: encryption, workspace, traversal, optimistic conflict');
 }finally{await fs.rm(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1)});
