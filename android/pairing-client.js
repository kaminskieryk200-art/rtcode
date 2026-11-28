/* Pairing orchestration only. Requires a logged-in same-account RPC transport,
   an explicit comparison UI and secure durable storage supplied by caller. */
(() => {
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 function checked(x){if(!x||x.error)throw Error(x?.error||'Invalid backend response');return x;}
 async function pairPhone({rpc,code,askCompare,store,signal}){
  if(!/^\d{8}$/.test(code))throw Error('Podaj 8-cyfrowy kod');
  const tmp=Array.from(crypto.getRandomValues(new Uint8Array(18)),x=>x.toString(16).padStart(2,'0')).join(''),s=await RTCodePairingSession.create(tmp);
  try{
   const bytes=s.ephemeral.publicKey;let str='';for(const b of bytes)str+=String.fromCharCode(b);
   const claim=checked(await rpc('rtcode_pair_claim',{p_code:code,p_answer:{publicKey:btoa(str)}}));
   if(typeof claim.id!=='string'||typeof claim.token!=='string'||!claim.offer)throw Error('Invalid session response');s.id=claim.id;
   await s.acceptOffer(claim.offer);
   const exchange=async p=>checked(await rpc('rtcode_pair_exchange',{p_id:claim.id,p_role:'phone',p_token:claim.token,p_proof:p||null}));
   if(!await askCompare(s.sas))throw Error('Parowanie odrzucone');const proof=await s.approve();let data=await exchange(proof);
   while(!data.peer_proof){if(signal?.aborted)throw Error('Anulowano');s.ensure();await sleep(1000);data=await exchange();}
   await s.acceptApproval(data.peer_proof);const key=await s.finish();try{await store.add(claim.id,key);}finally{key.fill(0)}return {id:claim.id};
  }finally{s.cancel();}
 }
 globalThis.RTCodePairPhone=pairPhone;
})();
