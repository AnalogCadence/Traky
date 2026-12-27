import {Platform} from 'react-native';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import {androidDeviceRedirect,createDeviceTrakt,deviceRedirect,iosDeviceRedirect} from './trakt-device-core.mjs';
import {productionClientId} from './trakt-public-config.mjs';

// Trakt Client IDs are public. Keep the previous sessions separate so they are not erased.
const productionClient=productionClientId;
const useAndroidProduction=Platform.OS==='android';
const useIosProduction=Platform.OS==='ios';
const useProduction=useAndroidProduction||useIosProduction;
const key=useAndroidProduction?'traky.trakt.android.production.v1':useIosProduction?'traky.trakt.ios.production.v1':'traky.trakt.device.v1';
const options={keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
export const supportsDeviceTrakt=true;
const device=createDeviceTrakt({
 ...(useAndroidProduction?{callbackUri:androidDeviceRedirect}:useIosProduction?{callbackUri:deviceRedirect,redirectUri:iosDeviceRedirect}:{}),
 storage:{
  get:()=>SecureStore.getItemAsync(key,options),
  set:value=>SecureStore.setItemAsync(key,value,options),
  remove:()=>SecureStore.deleteItemAsync(key,options),
 },
 randomBytes:Crypto.getRandomBytesAsync,
 challenge:async verifier=>(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,verifier,{encoding:Crypto.CryptoEncoding.BASE64})).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),
 openAuth:(url,callback)=>WebBrowser.openAuthSessionAsync(url,callback,{preferEphemeralSession:false}),
});
export const restoreDeviceTrakt=clientId=>device.restore(useProduction?productionClient:clientId);
export const connectDeviceTrakt=clientId=>device.connect(useProduction?productionClient:clientId);
