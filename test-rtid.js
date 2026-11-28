'use strict';
// RT ID client: URL policy, login normalisation, session file, RPC whitelist.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {RTIDClient}=require('./lib/rtid-client');

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtid-'));
const seen=[];
const fetchImpl=async(url,opts)=>{
  seen.push({url,opts});
  const body=opts&&opts.body?JSON.parse(opts.body):{};
  if(String(url).includes('grant_type=password')){
    return {status:200,ok:true,json:async()=>({access_token:'at',refresh_token:'rt',expires_in:3600,user:{id:'u1',email:body.email}})};
  }
  return {status:200,ok:true,json:async()=>({ok:true})};
};

(async()=>{
  // Plain HTTP is refused unless it points at localhost.
  assert.throws(()=>new RTIDClient({url:'http://example.com',fetchImpl}),/HTTPS/);
  assert.doesNotThrow(()=>new RTIDClient({url:'http://localhost:54321',fetchImpl}));

  const client=new RTIDClient({dir,fetchImpl});
  const user=await client.login('Kamil','secret');
  assert.equal(user.email,'kamil@rise.internal','login bez @ ma dostac domenę');
  assert.ok(seen[0].url.startsWith('https://'));

  const session=JSON.parse(fs.readFileSync(path.join(dir,'rtid-session.json'),'utf8'));
  assert.equal(session.access_token,'at');
  if(process.platform!=='win32')assert.equal(fs.statSync(path.join(dir,'rtid-session.json')).mode&0o777,0o600);

  // Only the pairing RPCs may be called.
  await assert.rejects(()=>client.rpc('drop_table',{}),/Invalid RPC/);
  // The pairing RPCs are allowed; anything else is not.
  await assert.rejects(()=>client.rpc('rtcode_pair_claim2',{}),/Invalid RPC/);
  await assert.rejects(()=>client.rpc('exec',{}),/Invalid RPC/);
  await client.rpc('rtcode_pair_claim',{p_code:'12345678'});

  // A fresh client reads the persisted session.
  const other=new RTIDClient({dir,fetchImpl});
  assert.equal(other.load(),true);
  console.log('ok - test-rtid');
})().catch(e=>{console.error(e);process.exit(1);});
