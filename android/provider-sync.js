/* Phone -> paired computers. Only ciphertext enters Supabase. */
(() => {
 let inFlight=null,dirty=false;
 async function run(){
  const client=window.rtGetCloudClient?.();if(!client)throw Error('RT ID niedostępne');
  const {data,error}=await client.auth.getSession();if(error)throw error;const owner=data.session?.user?.id;if(!owner)return;
  const list=await RTCodeDeviceStore.list(owner);if(!list.length)return;
  const profile={active:state.active,cfg:state.cfg};
  for(const d of list){const record=await RTCodeDeviceStore.get(owner,d.id);if(!record?.key)throw Error('Brak klucza urządzenia');const packet=await RTCodeProviderVault.encrypt(record.key,owner,d.id,profile);const {error}=await client.from('rtcode_provider_vaults').upsert({owner,device_id:d.id,packet,updated_at:new Date().toISOString()},{onConflict:'owner,device_id'});if(error)throw error;}
 }
 function sync(){dirty=true;if(inFlight)return inFlight;inFlight=(async()=>{while(dirty){dirty=false;await run();}})().catch(e=>{console.warn('Synchronizacja konfiguracji RTcode nie powiodła się:',e.message);throw e}).finally(()=>{inFlight=null});return inFlight;}
 window.rtSyncProviders=sync;
})();
