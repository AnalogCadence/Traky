import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const require=createRequire(import.meta.url);
test('analytics is disabled before app initialization and advertising identifiers are removed',()=>{
 const modResults={manifest:{$:{},application:[{$:{'android:name':'.MainApplication'}}]}};
 const plugin=require('../plugins/with-android-announcements.js');
 const data=plugin({}).mods.android.manifest;
 // Exercise the config plugin's manifest transformation.
 return data({modResults,modRequest:{}}).then(result=>{
  const manifest=result.modResults.manifest;
  const metadata=Object.fromEntries(manifest.application[0]['meta-data'].map(e=>[e.$['android:name'],e.$['android:value']]));
  for(const key of ['firebase_analytics_collection_enabled','google_analytics_adid_collection_enabled','google_analytics_ssaid_collection_enabled','google_analytics_automatic_screen_reporting_enabled','google_analytics_default_allow_analytics_storage','google_analytics_default_allow_ad_storage','google_analytics_default_allow_ad_user_data','google_analytics_default_allow_ad_personalization_signals']){
   assert.equal(String(metadata[key]),'false');
  }
  assert.equal(metadata.firebase_analytics_collection_deactivated,undefined);
  assert.ok(manifest['uses-permission'].some(e=>e.$['android:name']==='com.google.android.gms.permission.AD_ID'&&e.$['tools:node']==='remove'));
 });
});
test('native analytics is Android only and performs no custom watch or account logging',()=>{
 const base='modules/traky-install-analytics/';
 const config=JSON.parse(read(base+'expo-module.config.json'));
 assert.deepEqual(config.platforms,['android']);
 const kotlin=read(base+'android/src/main/java/expo/modules/trakyanalytics/TrakyAnalyticsModule.kt');
 assert.match(kotlin,/setAnalyticsCollectionEnabled\(enabled\)/);
 assert.match(kotlin,/if \(!enabled && reset\) analytics\.resetAnalyticsData\(\)/);
 assert.doesNotMatch(kotlin,/logEvent\(|setUserId\(|setUserProperty\(/);
 assert.match(kotlin,/preferences\.getString\("consent", "on"\) != "off"/);
 assert.match(read('src/TrakyUsageAnalytics.android.js'),/native\.initialize\(\)/);
 assert.doesNotMatch(read('src/TrakyUsageAnalytics.android.js'),/Alert\.alert/);
 const gradle=read(base+'android/build.gradle');
 assert.match(gradle,/versionName "1\.0\.0"/);
 assert.match(read('src/TrakyUsageAnalytics.js'),/available:false/);
});
