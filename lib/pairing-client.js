'use strict';
const crypto=require('node:crypto'),{PairingSession}=require('./pairing-session');
function wait(ms,signal){return new Promise((resolve,reject)=>{if(signal?.aborted)return reject(Error('Cancelled'));let t;function done(){signal?.removeEventListener('abort',cancel);resolve();}function cancel(){clearTimeout(t);signal?.removeEventListener('abort',cancel);reject(Error('Cancelled'));}t=setTimeout(done,ms);signal?.addEventListener('abort',cancel,{once:true});});}
function apiError(result){if(!result||result.error)throw Error(result?.error||'Invalid backend response');return result;}
/** rpc(name, params) uses an authenticated same-account Supabase session.
 * askCompare(sas) resolves true only after an explicit human confirmation.
 * Store only after both authenticated proofs validate. */
async function pairDesktop({rpc,showCode,askCompare,store,name='Telefon',signal,now=Date.now}){
 const temporary=crypto.randomBytes(18).toString('base64url'),s=new PairingSession('desktop',temporary,{now}),code=String(crypto.randomInt(0,100000000)).padStart(8,'0');let begun;
 try{
  begun=apiError(await rpc('rtcode_pair_begin',{p_code:code,p_offer:s.offer()}));
  if(typeof begun.id!=='string'||typeof begun.token!=='string')throw Error('Invalid session response');s.sessionId=begun.id;showCode(code);
  const exchange=async p=>apiError(await rpc('rtcode_pair_exchange',{p_id:begun.id,p_role:'desktop',p_token:begun.token,p_proof:p||null}));
  let data;while(!(data=await exchange()).answer){s.ensure();await wait(1000,signal);}s.acceptAnswer(data.answer);
  if(!await askCompare(s.sas))throw Error('Pairing rejected');const proof=s.approve();data=await exchange(proof);
  while(!data.peer_proof){s.ensure();await wait(1000,signal);data=await exchange();}s.acceptApproval(data.peer_proof);const key=s.finish();try{store.add(begun.id,name,key)}finally{key.fill(0)}return {id:begun.id,name};
 }finally{s.cancel();}
}
module.exports={pairDesktop};
