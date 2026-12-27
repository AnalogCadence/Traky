import {useEffect,useRef,useState} from 'react';
import {Alert} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
const native=requireOptionalNativeModule('TrakyInstallAnalytics');

export function useUsageAnalytics(contentReady,notice){
 const [preference,setPreference]=useState('loading'),[busy,setBusy]=useState(false);
 const mounted=useRef(false),offered=useRef(false),changing=useRef(false);
 useEffect(()=>{
  mounted.current=true;
  if(native)native.getPreference().then(value=>{if(mounted.current)setPreference(value);})
   .catch(()=>{if(mounted.current)setPreference('unavailable');});
  return()=>{mounted.current=false;};
 },[]);
 const change=async enabled=>{
  if(!native||changing.current)return;
  changing.current=true;setBusy(true);
  try{
   const next=await native.setEnabled(enabled);
   if(mounted.current)setPreference(next);
  }catch{if(mounted.current)notice('Could not update usage analytics. Try again in Settings.');}
  finally{changing.current=false;if(mounted.current)setBusy(false);}
 };
 useEffect(()=>{
  if(!contentReady||preference!=='unset'||offered.current)return;
  offered.current=true;
  Alert.alert('Help improve Traky','Share optional app-install and activity statistics with Google Firebase. Your Trakt account and watch history are never included. You can change this choice in Settings.',[
    {text:'No thanks',style:'cancel',onPress:()=>void change(false)},
    {text:'Allow',onPress:()=>void change(true)}
  ],{cancelable:false});
 },[contentReady,preference]);
 return {available:!!native&&preference!=='unavailable',enabled:preference==='on',ready:!busy&&['unset','on','off'].includes(preference),change};
}
