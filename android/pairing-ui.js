/* Pairing UI only: pairing does not imply the computer is online. */
(() => {
 const button=document.getElementById('rtcli-pair-button'),input=document.getElementById('rtcli-pair-code'),status=document.getElementById('rtcli-pair-status');
 if(!button||!input||!status)return;
 button.addEventListener('click',async()=>{
  button.disabled=true;status.textContent='Łączenie…';
  try{
   const client=window.rtGetCloudClient?.();if(!client)throw Error('RT ID jest niedostępne');
   const {data,error}=await client.auth.getSession();if(error)throw error;const account=data.session?.user?.id;if(!account)throw Error('Najpierw zaloguj się do RT ID.');
   const result=await window.RTCodePairPhone({code:input.value.trim(),rpc:async(name,args)=>{const {data,error}=await client.rpc(name,args);if(error)throw Error(error.message);return data;},askCompare:async(sas)=>confirm('Porównaj ten numer z numerem w terminalu: '+sas+'\n\nCzy oba są identyczne?'),store:{add:async(id,key)=>window.RTCodeDeviceStore.add(account,id,key)}});
   input.value='';status.textContent='Sparowano '+result.id+'. Połączenie z komputerem nie jest jeszcze aktywne.';try{await window.rtSyncProviders();}catch{status.textContent+=' Synchronizacja API nie powiodła się; otwórz aplikację ponownie.';}
  }catch(e){status.textContent='Nie sparowano: '+e.message;}finally{button.disabled=false;}
 });
})();
