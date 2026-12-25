import http from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,dirname} from 'node:path';
import {handleApi} from '../worker/api.js';
import {openDatabase} from './sqlite.mjs';
import {openBucket} from './bucket.mjs';
const args=process.argv.slice(2),arg=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
const port=Number(arg('--port',process.env.PORT||4173)),host=arg('--host','127.0.0.1'),database=args.includes('--database'),origin='http://'+host+':'+port;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'};
if(database&&!['127.0.0.1','localhost'].includes(host))throw Error('Local database mode accepts loopback only. Never expose this development server.');
let env={APP_ORIGIN:origin};
if(database){const file=resolve('.data/ugc-director.sqlite');await mkdir(dirname(file),{recursive:true});env.DB=openDatabase(file);env.BUCKET=await openBucket(resolve('.data/media'));env.RENDER_WORKER_ENABLED=process.env.RENDER_WORKER_ENABLED;env.RENDER_WORKER_TOKEN=process.env.RENDER_WORKER_TOKEN;}
const server=http.createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,origin).pathname;
  if(path.startsWith('/api/')){
   const chunks=[];let size=0;for await(const x of req){size+=x.length;if(size>((path==='/api/media'||path.endsWith('/complete')||path.startsWith('/api/ai/'))&&req.method==='POST'?25*1024*1024:550000)){res.writeHead(413);return res.end('Request too large');}chunks.push(x);}
   const headers=new Headers(req.headers);headers.delete('oai-authenticated-user-id');
   // This fixed synthetic identity exists only in explicit loopback-local DB mode.
   if(database)headers.set('oai-authenticated-user-id','local-development');
   const request=new Request(origin+req.url,{method:req.method,headers,...(req.method==='GET'||req.method==='HEAD'?{}:{body:Buffer.concat(chunks)})});
   const response=await handleApi(request,env);res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()));
  }
  if(!['/','/app.js','/style.css','/media.js','/planner.js','/workspace.js','/campaign.js','/captions.js','/device.js','/studio-render.js','/upload.js','/insights.js','/guides.js','/shell.js','/studio-theme.css','/production-tools.js','/creative-lab.js','/creative-lab-ui.js','/logo.png'].includes(path)){res.writeHead(404);return res.end('Not found');}
  const file=resolve('web',path==='/'?'index.html':path.slice(1));const b=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]});res.end(b);
 }catch{res.writeHead(500);res.end('Preview error');}
});
server.listen(port,host,()=>console.log('UGC Director preview on '+origin+(database?' (loopback-local SQLite mode)':'')));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{env.DB?.close();process.exit(0);}));
