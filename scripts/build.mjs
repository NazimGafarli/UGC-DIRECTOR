import {readFile,mkdir,writeFile,rm,cp} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const root=resolve(new URL('..',import.meta.url).pathname),dist=join(root,'dist');const assetNames=['index.html','app.js','style.css','media.js','planner.js','workspace.js','campaign.js','captions.js','device.js','studio-render.js','upload.js','insights.js','guides.js','shell.js','studio-theme.css','production-tools.js','creative-lab.js','creative-lab-ui.js','logo.png'];const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'};
const assets={};for(const n of assetNames){const file=await readFile(join(root,'web',n));const binary=n.endsWith('.png');assets['/'+n]={type:types[n.slice(n.lastIndexOf('.'))],binary,data:binary?file.toString('base64'):file.toString('utf8')};}
const planner=(await readFile(join(root,'web/planner.js'),'utf8')).replace(/^export /gm,'');
const campaign=(await readFile(join(root,'web/campaign.js'),'utf8')).replace(/^import .*\n/gm,'').replace(/^export /gm,'');
const lab=(await readFile(join(root,'web/creative-lab.js'),'utf8')).replace(/^import .*\n/gm,'').replace(/^export /gm,'');
const workspace=(await readFile(join(root,'web/workspace.js'),'utf8')).replace(/^import .*\n/gm,'').replace(/^export /gm,'');
const storage=(await readFile(join(root,'worker/storage.js'),'utf8')).replace(/^export /gm,'');
const billingSecurity=(await readFile(join(root,'worker/billing-security.js'),'utf8')).replace(/^export /gm,'');
const renderQueue=(await readFile(join(root,'worker/render-queue.js'),'utf8')).replace(/^import .*\n/gm,'').replace(/^export /gm,'');
const captions=(await readFile(join(root,'web/captions.js'),'utf8')).replace(/^export /gm,'');
const {version}=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
if(typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version))throw Error('Invalid package version.');
const release='const packageRelease='+JSON.stringify({version})+';\n';
const api=(await readFile(join(root,'worker/api.js'),'utf8')).replace(/^import .*\n/gm,'').replace(/^export /gm,'');
const entry=await readFile(join(root,'worker/entry.js'),'utf8');
await rm(dist,{recursive:true,force:true});await mkdir(join(dist,'server'),{recursive:true});await mkdir(join(dist,'.openai'),{recursive:true});await writeFile(join(dist,'server/index.js'),planner+'\n'+campaign+'\n'+lab+'\n'+workspace+'\n'+storage+'\n'+billingSecurity+'\n'+renderQueue+'\n'+captions+'\n'+release+api+'\nconst ASSETS='+JSON.stringify(assets)+';\n'+entry);await cp(join(root,'.openai/hosting.json'),join(dist,'.openai/hosting.json'));await cp(join(root,'drizzle'),join(dist,'drizzle'),{recursive:true});console.log('Built hosted Worker and database migrations.');
