'use strict';
// End-to-end pairing flow with a fake RPC backend that plays the phone.
const assert=require('node:assert/strict');
const {pairDesktop}=require('./lib/pairing-client');
const {PairingSession}=require('./lib/pairing-session');

const calls=[];
let phone=null,offer=null;
const rpc=async(name,args)=>{
  calls.push([name,args]);
  if(name==='rtcode_pair_begin'){
    phone=new PairingSession('phone','session-0123456789abcdef',{ttl:60000});
    offer=args.p_offer;
    return {id:'session-0123456789abcdef',token:'desktop-token'};
  }
  if(name==='rtcode_pair_exchange'){
    if(!phone.answer){
      const answer=phone.acceptOffer(offer);
      phone.answer=answer;
      return {answer};
    }
    if(args.p_proof){return {peer_proof:phone.approve()};}
    return {peer_proof:null};
  }
  return {error:'unsupported'};
};

(async()=>{
  let code=null;
  const store={added:null,add(id,name,key){this.added={id,name,key:Buffer.from(key).toString('hex')};}};
  const result=await pairDesktop({
    rpc,store,
    showCode:c=>{code=c;},
    askCompare:async sas=>{assert.match(sas,/^\d{6}$/);return true;},
  });
  assert.equal(result.id,'session-0123456789abcdef');
  assert.match(code,/^\d{8}$/);
  assert.ok(store.added,'klucz musi zostac zapisany');
  assert.equal(store.added.key.length,64);
  assert.ok(calls.some(([n,a])=>n==='rtcode_pair_exchange'&&a.p_role==='desktop'&&a.p_proof));

  // A rejected comparison must abort without storing anything.
  const store2={add(){throw Error('should not be called');}};
  await assert.rejects(()=>pairDesktop({rpc,store:store2,showCode:()=>{},askCompare:async()=>false}),/rejected/);
  console.log('ok - test-pairing');
})().catch(e=>{console.error(e);process.exit(1);});
