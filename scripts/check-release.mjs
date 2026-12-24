// A read-only health check. The service credential must remain in the process environment.
import packageRelease from '../package.json' with {type:'json'};
const url=new URL(process.env.UGC_SITE_URL||'https://ugc-director-studio.na-ga-1328.chatgpt.site');
if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Use a trusted HTTPS site origin.');
const token=process.env.SITES_SERVICE_TOKEN;
const r=await fetch(url.origin+'/api/health',{headers:{Accept:'application/json',...(token?{'OAI-Sites-Authorization':'Bearer '+token}:{})},redirect:'manual',signal:AbortSignal.timeout(15000)});
let v;try{v=await r.json();}catch{}
const required=['database','schemaReady','objectStorage','billingConfigured','aiConfigured','visionConfigured','transcriptionConfigured','renderConfigured','renderWorkerOnline','webhookConfigured','liveCheckoutReady'];
if(!v||typeof v.version!=='string'){console.error('Health HTTP status:',r.status);process.exitCode=1;}
else{
 const releaseMatches=v.version===packageRelease.version;
 console.log(JSON.stringify({version:v.version,expectedVersion:packageRelease.version,releaseMatches,httpStatus:r.status,billingMode:v.billingMode,checks:Object.fromEntries(required.map(k=>[k,v[k]===true]))},null,2));
 if(!r.ok||!releaseMatches||v.billingMode!=='live'||required.some(k=>v[k]!==true)){console.error('Blocked: deployed version or one or more production services are not ready.');process.exitCode=1;}
 else console.log('Configuration, database schema and heartbeat check passed. Live provider, public authentication and checkout smoke tests are still required.');
}
