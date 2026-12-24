import packageRelease from '../package.json' with {type:'json'};
import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
test('deployed artifact serves homepage, branding, APIs and no client-side secrets',async()=>{const source=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');const worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;const base='https://ugc-director-studio.na-ga-1328.chatgpt.site';const r=await worker.fetch(new Request(base+'/'),{});assert.equal(r.status,200);assert.match(await r.text(),/UGC Director/);const logo=await worker.fetch(new Request(base+'/logo.png'),{});assert.equal(logo.status,200);assert.equal(logo.headers.get('content-type'),'image/png');const js=await worker.fetch(new Request(base+'/app.js'),{});assert.equal(js.status,200);const txt=await js.text();assert.ok(!txt.includes('STRIPE_SECRET_KEY'));assert.ok(!txt.includes('OPENAI_API_KEY'));const status=await worker.fetch(new Request(base+'/api/status'),{});assert.equal((await status.json()).billing,false);const health=await worker.fetch(new Request(base+'/api/health'),{});assert.equal(health.status,503);assert.equal((await health.json()).version,packageRelease.version);assert.equal((await worker.fetch(new Request(base+'/unavailable'),{})).status,404);});

test('hosted artifact includes functional studio UX modules and dialog',async()=>{
 const source=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
 const worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
 const base='https://ugc-director-studio.na-ga-1328.chatgpt.site';
 const html=await (await worker.fetch(new Request(base+'/'),{})).text();
 for(const id of ['shell-dialog','boot-screen','sidebar-toggle','search-button','notifications-button','service-button'])assert.ok(html.includes('id="'+id+'"'),id);
 for(const [name,type,needle] of [['creative-lab.js','text/javascript','makeHookVariants'],['creative-lab-ui.js','text/javascript','creativeLabPage'],['guides.js','text/javascript','CREATIVE_FORMATS'],['shell.js','text/javascript','createShell'],['studio-theme.css','text/css','prefers-reduced-motion']]){
  const response=await worker.fetch(new Request(base+'/'+name),{});
  assert.equal(response.status,200);
  assert.ok(response.headers.get('content-type').startsWith(type));
  assert.ok((await response.text()).includes(needle));
 }
});
