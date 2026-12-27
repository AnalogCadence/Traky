import {statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const SITE_ORIGIN='https://gettraky.com';
const REPO='AnalogCadence/Traky';
const API='https://api.vercel.com';
const REQUIRED_FILES=[
 'index.html',
 'api/traky-dashboard.js',
 'privacy.html',
 '.well-known/assetlinks.json',
 '.well-known/apple-app-site-association',
];

export function flattenSourceFiles(tree,prefix=''){
 const out=[];
 for(const node of Array.isArray(tree)?tree:[]){
  const name=prefix?`${prefix}/${node.name}`:node.name;
  if(node.type==='directory')out.push(...flattenSourceFiles(node.children,name));
  else if(node.type==='file'&&name.startsWith('src/')&&node.uid){
   out.push({file:name.slice(4),sha:node.uid});
  }
 }
 return out;
}

export function formatApkSizeMb(bytes){
 if(!Number.isSafeInteger(bytes)||bytes<=0)throw new Error('Invalid APK file size.');
 return (bytes/1048576).toFixed(1)+' MB';
}

export function updateIndexHtml(html,version,apkBytes,iosBytes=null){
 if(!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(version))throw new Error('Invalid release version.');
 const url=`https://github.com/${REPO}/releases/download/v${version}-android/Traky-${version}-Android.apk`;
 const label=`v${version} · ${formatApkSizeMb(apkBytes)}`;
 const urlPattern=new RegExp(`https://github\\.com/${REPO}/releases/download/v\\d+\\.\\d+\\.\\d+-android/Traky-\\d+\\.\\d+\\.\\d+-Android\\.apk`,'g');
 const labelPattern=/(<span id="version-label">)v\d+\.\d+\.\d+ · [\d.]+ MB(<\/span>)/;
 const urlMatches=html.match(urlPattern)||[];
 if(urlMatches.length<2)throw new Error(`Expected at least 2 APK download links in index.html, found ${urlMatches.length}.`);
 if(!labelPattern.test(html))throw new Error('Could not find version-label span in index.html.');
 let next=html.replace(urlPattern,url).replace(labelPattern,`$1${label}$2`);
 if(iosBytes!==null){
  const iosUrl=`https://github.com/${REPO}/releases/download/v${version}/Traky-${version}-unsigned.ipa`;
  const iosSize=formatApkSizeMb(iosBytes);
  const iosUrlPattern=new RegExp(`https://github\\.com/${REPO}/releases/download/v\\d+\\.\\d+\\.\\d+/Traky-\\d+\\.\\d+\\.\\d+-unsigned\\.ipa`,'g');
  const iosLabelPattern=/(<span id="ios-size-label">)[\d.]+ MB(<\/span>)/;
  if(iosUrlPattern.test(next))next=next.replace(iosUrlPattern,iosUrl);
  if(iosLabelPattern.test(next))next=next.replace(iosLabelPattern,`$1${iosSize}$2`);
 }
 return next;
}

export function updateSitemapXml(xml,day){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))throw new Error('Invalid sitemap date.');
 const homePattern=/(<loc>https:\/\/gettraky\.com\/<\/loc><lastmod>)\d{4}-\d{2}-\d{2}(<\/lastmod>)/;
 return homePattern.test(xml)?xml.replace(homePattern,`$1${day}$2`):xml;
}

async function vercelRequest(fetcher,token,path,{teamId='',method='GET',body}={}){
 const url=new URL(API+path);
 if(teamId)url.searchParams.set('teamId',teamId);
 const res=await fetcher(url.href,{
  method,
  headers:{
   Authorization:`Bearer ${token}`,
   ...(body===undefined?{}:{'Content-Type':'application/json'}),
  },
  ...(body===undefined?{}:{body:JSON.stringify(body)}),
 });
 const text=await res.text();
 let json=null;
 try{json=text?JSON.parse(text):null;}catch{}
 if(!res.ok)throw new Error(`Vercel API ${method} ${path} failed (HTTP ${res.status}): ${json?.error?.message||text.slice(0,200)}`);
 return json;
}

export async function updateWebsite({
 token,
 projectName='traky-tv',
 teamId='',
 version,
 apkBytes,
 today=new Date().toISOString().slice(0,10),
 fetcher=fetch,
 sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
 pollAttempts=24,
 pollIntervalMs=5000,
 verifyAttempts=6,
 verifyIntervalMs=4000,
}){
 if(!token)throw new Error('Missing VERCEL_TOKEN.');
 const project=await vercelRequest(fetcher,token,`/v9/projects/${encodeURIComponent(projectName)}`,{teamId});
 const effectiveTeam=teamId||project.accountId||'';
 const list=await vercelRequest(fetcher,token,`/v6/deployments?projectId=${encodeURIComponent(project.id)}&target=production&state=READY&limit=1`,{teamId:effectiveTeam});
 const latest=list?.deployments?.[0];
 const deploymentId=latest?.uid||latest?.id;
 if(!deploymentId)throw new Error('Could not find an active production deployment.');
 const tree=await vercelRequest(fetcher,token,`/v6/deployments/${encodeURIComponent(deploymentId)}/files`,{teamId:effectiveTeam});
 const sourceFiles=flattenSourceFiles(tree);
 for(const required of REQUIRED_FILES){
  if(!sourceFiles.some(f=>f.file===required))throw new Error(`Refusing to deploy: missing ${required} in live deployment tree.`);
 }
 const indexEntry=sourceFiles.find(f=>f.file==='index.html');
 const indexRes=await vercelRequest(fetcher,token,`/v8/deployments/${encodeURIComponent(deploymentId)}/files/${encodeURIComponent(indexEntry.sha)}`,{teamId:effectiveTeam});
 const currentHtml=Buffer.from(indexRes.data,'base64').toString('utf8');
 const updatedHtml=updateIndexHtml(currentHtml,version,apkBytes);
 if(updatedHtml===currentHtml)return {skipped:true,deploymentId,version};

 const files=sourceFiles.map(f=>f.file==='index.html'?{file:'index.html',data:updatedHtml,encoding:'utf-8'}:f);
 const sitemapEntry=sourceFiles.find(f=>f.file==='sitemap.xml');
 if(sitemapEntry){
  const smRes=await vercelRequest(fetcher,token,`/v8/deployments/${encodeURIComponent(deploymentId)}/files/${encodeURIComponent(sitemapEntry.sha)}`,{teamId:effectiveTeam});
  const currentSm=Buffer.from(smRes.data,'base64').toString('utf8');
  const updatedSm=updateSitemapXml(currentSm,today);
  if(updatedSm!==currentSm){
   const idx=files.findIndex(f=>f.file==='sitemap.xml');
   files[idx]={file:'sitemap.xml',data:updatedSm,encoding:'utf-8'};
  }
 }

 const created=await vercelRequest(fetcher,token,'/v13/deployments',{
  teamId:effectiveTeam,
  method:'POST',
  body:{name:project.name||projectName,project:project.id,target:'production',files},
 });
 const newId=created?.id||created?.uid;
 if(!newId)throw new Error('Vercel did not return a deployment ID.');

 let state=created.readyState||created.state;
 for(let i=0;i<pollAttempts&&state!=='READY';i++){
  if(state==='ERROR'||state==='CANCELED')throw new Error(`Vercel deployment ${newId} ended in state ${state}.`);
  await sleep(pollIntervalMs);
  const status=await vercelRequest(fetcher,token,`/v13/deployments/${encodeURIComponent(newId)}`,{teamId:effectiveTeam});
  state=status?.readyState||status?.state;
 }
 if(state!=='READY')throw new Error(`Vercel deployment ${newId} did not become READY in time (last state: ${state}).`);

 const expectedApk=`Traky-${version}-Android.apk`;
 const expectedLabel=`v${version} · ${formatApkSizeMb(apkBytes)}`;
 let verified=false;
 for(let i=0;i<verifyAttempts;i++){
  const res=await fetcher(`${SITE_ORIGIN}/`);
  if(res.ok){
   const body=await res.text();
   if(body.includes(expectedApk)&&body.includes(expectedLabel)){verified=true;break;}
  }
  await sleep(verifyIntervalMs);
 }
 if(!verified)throw new Error(`Deployed ${newId}, but ${SITE_ORIGIN}/ did not serve ${expectedLabel} yet.`);
 return {skipped:false,deploymentId:newId,url:created.url,version,label:expectedLabel};
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const {VERCEL_TOKEN,VERCEL_TEAM_ID='',VERCEL_PROJECT_NAME='traky-tv',VERSION,APK_PATH}=process.env;
 if(!VERSION||!APK_PATH)throw new Error('VERSION and APK_PATH environment variables are required.');
 const apkBytes=statSync(APK_PATH).size;
 const result=await updateWebsite({token:VERCEL_TOKEN,teamId:VERCEL_TEAM_ID,projectName:VERCEL_PROJECT_NAME,version:VERSION,apkBytes});
 console.log(result.skipped?`gettraky.com already matches v${result.version}.`:`Updated gettraky.com (${result.deploymentId}) to ${result.label}.`);
}
