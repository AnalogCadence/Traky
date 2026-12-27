const {AndroidConfig,withAndroidManifest}=require('expo/config-plugins');
// Disable automatic FCM registration and keep analytics off in the manifest until
// TrakyInstallAnalytics initializes after load (respecting any saved opt-out).
module.exports=config=>withAndroidManifest(config,mod=>{
 const application=AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
 for(const [key,value] of Object.entries({
  'firebase_messaging_auto_init_enabled':'false',
  'firebase_analytics_collection_enabled':'false',
  'google_analytics_adid_collection_enabled':'false',
  'google_analytics_ssaid_collection_enabled':'false',
  'google_analytics_automatic_screen_reporting_enabled':'false',
  'google_analytics_default_allow_analytics_storage':'false',
  'google_analytics_default_allow_ad_storage':'false',
  'google_analytics_default_allow_ad_user_data':'false',
  'google_analytics_default_allow_ad_personalization_signals':'false',
  'com.google.firebase.messaging.default_notification_channel_id':'traky-announcements',
 })){
  AndroidConfig.Manifest.addMetaDataItemToMainApplication(application,key,value,'value');
 }
 const manifest=mod.modResults.manifest;
 manifest.$['xmlns:tools']='http://schemas.android.com/tools';
 const permissions=manifest['uses-permission']??=[];
 const adId='com.google.android.gms.permission.AD_ID';
 if(!permissions.some(item=>item.$['android:name']===adId))
  permissions.push({$:{'android:name':adId,'tools:node':'remove'}});
 return mod;
});
