// A read-only health check. The service credential must remain in the process environment.
const url=new URL(process.env.UGC_SITE_URL||'https://ugc-director-studio.na-ga-1328.chatgpt.site');
if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Use a trusted HTTPS site origin.');
const token=process.env.SITES_SERVICE_TOKEN;
const r=await fetch(url.origin+'/api/health',{headers:{Accept:'application/json',...(token?{'OAI-Sites-Authorization':'Bearer '+token}:{})},redirect:'manual',signal:AbortSignal.timeout(15000)});
if(r.status!==200){console.error('Health HTTP status:',r.status);process.exitCode=1;}else{
 const v=await r.json(),required=['database','objectStorage','billingConfigured','aiConfigured','visionConfigured','transcriptionConfigured','renderConfigured'];
 console.log(JSON.stringify({version:v.version,checks:Object.fromEntries(required.map(k=>[k,v[k]===true]))},null,2));
 if(required.some(k=>v[k]!==true)){console.error('Blocked: one or more launch services are not configured.');process.exitCode=1;}
 else console.log('Configuration check passed. Live provider, public authentication, worker heartbeat and checkout smoke tests are still required.');
}
