import test from 'node:test';
import assert from 'node:assert/strict';
import {flattenSourceFiles,formatApkSizeMb,updateIndexHtml,updateSitemapXml,updateWebsite} from '../scripts/update-website.mjs';

const sampleHtml=`<!doctype html>
<html><body>
<a href="https://github.com/AnalogCadence/Traky/releases/download/v1.0.4-android/Traky-1.0.4-Android.apk">Download</a>
<span id="version-label">v1.0.4 · 80.9 MB</span>
<a href="https://github.com/AnalogCadence/Traky/releases/download/v1.0.4-android/Traky-1.0.4-Android.apk">Get APK</a>
</body></html>`;

test('updates both APK URLs, version label, and MiB size accurately',()=>{
 assert.equal(formatApkSizeMb(84830529),'80.9 MB');
 const next=updateIndexHtml(sampleHtml,'1.0.5',86192947);
 assert.equal((next.match(/v1\.0\.5-android\/Traky-1\.0\.5-Android\.apk/g)||[]).length,2);
 assert.match(next,/<span id="version-label">v1\.0\.5 · 82\.2 MB<\/span>/);
 assert.doesNotMatch(next,/v1\.0\.4/);
});

test('refuses to update malformed index.html or invalid sizes',()=>{
 assert.throws(()=>updateIndexHtml('<span id="version-label">v1.0.4 · 80.9 MB</span>','1.0.5',1000),/at least 2/);
 assert.throws(()=>formatApkSizeMb(0),/Invalid APK/);
 assert.throws(()=>updateIndexHtml(sampleHtml,'invalid',1000),/Invalid release version/);
});

test('updates both Android and iOS links when iosBytes is provided and preserves Android-only mode',()=>{
 const dual=`${sampleHtml}
<a href="https://github.com/AnalogCadence/Traky/releases/download/v1.0.6/Traky-1.0.6-unsigned.ipa">iOS</a>
<span id="ios-size-label">10.7 MB</span>
<a href="https://github.com/AnalogCadence/Traky/releases/download/v1.0.6/Traky-1.0.6-unsigned.ipa">Get IPA</a>`;
 const androidOnly=updateIndexHtml(dual,'1.0.7',84834625);
 assert.match(androidOnly,/v1\.0\.7-android\/Traky-1\.0\.7-Android\.apk/);
 assert.match(androidOnly,/v1\.0\.6\/Traky-1\.0\.6-unsigned\.ipa/);
 assert.match(androidOnly,/<span id="ios-size-label">10\.7 MB<\/span>/);
 const both=updateIndexHtml(dual,'1.0.7',84834625,11534336);
 assert.equal((both.match(/v1\.0\.7\/Traky-1\.0\.7-unsigned\.ipa/g)||[]).length,2);
 assert.match(both,/<span id="ios-size-label">11\.0 MB<\/span>/);
 assert.doesNotMatch(both,/v1\.0\.6/);
});

test('updates only the home URL lastmod in sitemap.xml',()=>{
 const xml='<urlset><url><loc>https://gettraky.com/</loc><lastmod>2026-12-26</lastmod></url><url><loc>https://gettraky.com/privacy</loc><lastmod>2026-12-26</lastmod></url></urlset>';
 const next=updateSitemapXml(xml,'2026-12-27');
 assert.match(next,/<loc>https:\/\/gettraky\.com\/<\/loc><lastmod>2026-12-27<\/lastmod>/);
 assert.match(next,/<loc>https:\/\/gettraky\.com\/privacy<\/loc><lastmod>2026-12-26<\/lastmod>/);
});

test('flattens only src/ files from Vercel tree and skips out/ lambdas',()=>{
 const tree=[
  {name:'src',type:'directory',children:[
   {name:'index.html',type:'file',uid:'sha-index'},
   {name:'api',type:'directory',children:[{name:'traky-dashboard.js',type:'file',uid:'sha-dash'}]},
  ]},
  {name:'out',type:'directory',children:[{name:'api',type:'lambda',uid:'lam-1'}]},
 ];
 assert.deepEqual(flattenSourceFiles(tree),[
  {file:'index.html',sha:'sha-index'},
  {file:'api/traky-dashboard.js',sha:'sha-dash'},
 ]);
});

test('updateWebsite preserves unchanged files by sha, deploys, and verifies live HTML',async()=>{
 const calls=[];
 const b64=s=>Buffer.from(s,'utf8').toString('base64');
 const tree=[{name:'src',type:'directory',children:[
  {name:'index.html',type:'file',uid:'old-index'},
  {name:'sitemap.xml',type:'file',uid:'old-sm'},
  {name:'privacy.html',type:'file',uid:'sha-priv'},
  {name:'api',type:'directory',children:[{name:'traky-dashboard.js',type:'file',uid:'sha-dash'}]},
  {name:'.well-known',type:'directory',children:[
   {name:'assetlinks.json',type:'file',uid:'sha-al'},
   {name:'apple-app-site-association',type:'file',uid:'sha-aasa'},
  ]},
 ]}];
 let postedBody=null;
 const fetcher=async(url,opts={})=>{
  calls.push([opts.method||'GET',url]);
  const res=(data,status=200)=>({ok:status>=200&&status<300,status,text:async()=>typeof data==='string'?data:JSON.stringify(data)});
  if(url.includes('/v9/projects/traky-tv'))return res({id:'prj_1',name:'traky-tv',accountId:'team_1'});
  if(url.includes('/v6/deployments?'))return res({deployments:[{uid:'dpl_old'}]});
  if(url.includes('/v6/deployments/dpl_old/files'))return res(tree);
  if(url.includes('/files/old-index'))return res({data:b64(sampleHtml)});
  if(url.includes('/files/old-sm'))return res({data:b64('<urlset><url><loc>https://gettraky.com/</loc><lastmod>2026-12-26</lastmod></url></urlset>')});
  if(url.includes('/v13/deployments')&&opts.method==='POST'){postedBody=JSON.parse(opts.body);return res({id:'dpl_new',readyState:'INITIALIZING',url:'new.vercel.app'});}
  if(url.includes('/v13/deployments/dpl_new'))return res({id:'dpl_new',readyState:'READY'});
  if(url==='https://gettraky.com/')return res(updateIndexHtml(sampleHtml,'1.0.5',86192947));
  throw new Error('Unexpected fetch: '+url);
 };
 const result=await updateWebsite({token:'tok',version:'1.0.5',apkBytes:86192947,today:'2026-12-27',fetcher,sleep:async()=>{}});
 assert.equal(result.skipped,false);
 assert.equal(result.deploymentId,'dpl_new');
 assert.equal(postedBody.target,'production');
 assert.ok(postedBody.files.some(f=>f.file==='api/traky-dashboard.js'&&f.sha==='sha-dash'));
 assert.ok(postedBody.files.some(f=>f.file==='index.html'&&f.encoding==='utf-8'&&f.data.includes('v1.0.5 · 82.2 MB')));
 assert.ok(postedBody.files.some(f=>f.file==='sitemap.xml'&&f.encoding==='utf-8'&&f.data.includes('2026-12-27')));
});
