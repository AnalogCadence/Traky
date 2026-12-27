import {useEffect,useRef,useState} from 'react';
import {requireOptionalNativeModule} from 'expo';
const native=requireOptionalNativeModule('TrakyInstallAnalytics');

export function useUsageAnalytics(contentReady,notice){
 const [preference,setPreference]=useState('loading'),[busy,setBusy]=useState(false);
 const mounted=useRef(false),changing=useRef(false);
 useEffect(()=>{
  mounted.current=true;
  return()=>{mounted.current=false;};
 },[]);
 useEffect(()=>{
  if(!native||!contentReady)return;
  let active=true;
  native.initialize().then(value=>{if(active)setPreference(value);})
   .catch(()=>{if(active)setPreference('unavailable');});
  return()=>{active=false;};
 },[contentReady]);
 const change=async enabled=>{
  if(!native||changing.current)return;
  changing.current=true;setBusy(true);
  try{
   const next=await native.setEnabled(enabled);
   if(mounted.current)setPreference(next);
  }catch{if(mounted.current)notice('Could not update usage analytics. Try again in Settings.');}
  finally{changing.current=false;if(mounted.current)setBusy(false);}
 };
 return {available:!!native&&preference!=='unavailable',enabled:preference==='on',ready:!busy&&['on','off'].includes(preference),change};
}
