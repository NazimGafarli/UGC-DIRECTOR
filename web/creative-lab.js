// Creative experiments are records of a creator's own footage and reported results.
// No provider, account analytics, simulated numbers or statistical claims.
import {validateInput,metrics} from './planner.js';

export const TEST_LABELS=['Original','Curiosity','Demonstration','Question'];
const labText=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const labID=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(v)?v:null;
const labDate=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return '';const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v?v:'';};
const labNumber=(v,max,integer)=>{if(v===''||v===null||v===undefined||!['number','string'].includes(typeof v))throw Error('Enter every metric, using 0 where appropriate.');const n=Number(v);if(!Number.isFinite(n)||n<0||n>max||integer&&!Number.isInteger(n))throw Error('Enter valid nonnegative metrics and whole-number counts.');return n;};
export function cleanTestResults(v){
 if(v==null)return null;
 if(typeof v!=='object'||Array.isArray(v))throw Error('Invalid test results.');
 const start=labDate(v.start),end=labDate(v.end);
 if(!start||!end||start>end)throw Error('Choose a valid reporting window.');
 return {start,end,views:labNumber(v.views,1e12,true),clicks:labNumber(v.clicks,1e12,true),orders:labNumber(v.orders,1e12,true),commission:labNumber(v.commission,1e9,false),cost:labNumber(v.cost,1e9,false),confirmed:v.confirmed===true,signature:labText(v.signature,80)};
}
export function cleanExperiment(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||!labID(v.groupId)||!TEST_LABELS.includes(v.label))return null;
 let results=null;try{results=cleanTestResults(v.results);}catch{}
 return {groupId:v.groupId,label:v.label,results};
}
export function hookSuggestions(input){
 const p=validateInput(input),name=p.product.slice(0,90);
 const disclosure=p.goal==='Affiliate'?' · Affiliate link':p.goal==='Brand partnership'?' · Paid partnership':'';
 return [
  {label:'Curiosity',line:'What should you know about '+name+'?',overlay:'A closer look'+disclosure},
  {label:'Demonstration',line:'Let me demonstrate '+name+' in action.',overlay:'See it in action'+disclosure},
  {label:'Question',line:'Is '+name+' right for your needs?',overlay:'What to look for'+disclosure}
 ];
}
export function makeHookVariants(source,suggestions,existingLabels=[]){
 if(!source?.plan?.scenes?.length||!labID(source.id))throw Error('Choose a project with a storyboard.');
 if(source.experiment&&source.experiment.label!=='Original')throw Error('Choose the original project.');
 if(!Array.isArray(suggestions)||!suggestions.length||suggestions.length>3)throw Error('Choose one to three hook variants.');
 const groupId=source.experiment?.groupId||source.id,used=new Set(existingLabels),lines=new Set([String(source.plan.scenes[0].line||'').trim().toLowerCase()]);
 const variants=suggestions.map(s=>{
  const line=labText(s?.line,500),overlay=labText(s?.overlay,160);
  if(!TEST_LABELS.slice(1).includes(s?.label)||used.has(s.label)||!line||lines.has(line.toLowerCase()))throw Error('Each new variant must have a unique title and opening line.');
  used.add(s.label);lines.add(line.toLowerCase());
  const p=structuredClone(source);p.id=crypto.randomUUID();p.created=new Date().toISOString();
  p.experiment={groupId,label:s.label,results:null};
  p.plan.scenes[0]={...p.plan.scenes[0],line,overlay};
  // Never silently attach the original spoken hook to a different script.
  p.clips=p.plan.scenes.map((_,i)=>i===0?null:(p.clips?.[i]||null));
  p.export=null;p.campaign=null;delete p.cloudSubmission;
  return p;
 });
 return {original:{...source,experiment:{groupId,label:'Original',results:source.experiment?.results||null}},variants};
}
// Lightweight change detector (not a security hash), based on reviewed creative metadata.
function labHash(value){
 let h=2166136261;for(const c of JSON.stringify(value)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');
}
export function testBodySignature(p){
 return labHash([p.product,p.facts,p.link,p.platform,p.goal,p.audience,p.duration,p.brand,p.tone,p.angle,p.settings,p.plan?.scenes?.slice(1),(p.clips||[]).slice(1).map(c=>c?[c.id,c.trimStart,c.trimEnd,c.overlay]:null)]);
}
export function testSignature(p){
 const c=p.clips?.[0];return labHash([testBodySignature(p),p.plan?.scenes?.[0],c?[c.id,c.trimStart,c.trimEnd,c.overlay]:null]);
}
export function saveTestResults(project,raw){
 if(!cleanExperiment(project?.experiment))throw Error('Choose a creative experiment project.');
 const results=cleanTestResults({...raw,signature:testSignature(project)});
 if(!results?.confirmed)throw Error('Confirm that these figures came from your own reporting data.');
 return {...project,experiment:{...project.experiment,results}};
}
export function compareHookTests(projects){
 const rows=projects.map(p=>{
  const r=p.experiment?.results;
  return {id:p.id,label:p.experiment?.label,hook:p.plan?.scenes?.[0]?.line||'',recorded:!!p.clips?.[0],body:testBodySignature(p),platform:p.platform,
   results:r||null,stale:!!r&&r.signature!==testSignature(p),metrics:r?metrics(r):null};
 });
 const valid=rows.filter(x=>x.results?.confirmed&&!x.stale);
 const comparable=valid.length>=2&&valid.every(x=>x.metrics.views>=1000&&x.body===valid[0].body&&x.platform===valid[0].platform&&x.results.start===valid[0].results.start&&x.results.end===valid[0].results.end);
 const ranked=comparable?[...valid].sort((a,b)=>b.metrics.ctr-a.metrics.ctr):[];
 const leader=ranked.length>=2&&ranked[0].metrics.ctr>ranked[1].metrics.ctr?ranked[0]:null;
 return {rows,comparable,leader,reason:comparable?(leader?'Highest observed link-click rate among '+valid.length+' reported variants; this is not proof of causation.':'Observed link-click rates are tied.'):valid.length<2?'Record at least two reviewed variants.':'Use the same creative body, platform, reporting dates and at least 1,000 views per variant.'};
}
export function productionBrief(p){
 const b=validateInput(p),scenes=p.plan?.scenes;
 if(!Array.isArray(scenes)||!scenes.length)throw Error('Generate a storyboard before downloading a brief.');
 const line=(key,value)=>key+': '+(value||'Not specified');
 const parts=['UGC DIRECTOR — PRODUCTION BRIEF',line('Product',b.product),line('Brand',b.brand),line('Platform',b.platform),line('Goal',b.goal),line('Audience',b.audience),line('Creative angle',b.angle),line('Delivery style',b.tone),line('Planned length',scenes.reduce((n,s)=>n+Number(s.seconds||0),0)+' seconds'),line('Product reference',b.link),line('Verified facts',b.facts),line('Creative test',p.experiment?.label),'','STORYBOARD'];
 let start=0;
 for(const [i,s] of scenes.entries()){
  const end=start+Number(s.seconds||0);
  parts.push('',(i+1)+'. '+s.title+' · '+start+'–'+end+' seconds',line('Spoken line',s.line),line('Filming direction',s.direction),line('On-screen text',s.overlay));start=end;
 }
 parts.push('','REVIEW BEFORE FILMING','Confirm each product claim, required disclosures and product/media rights. Review timing, framing, audio and final edit. This is a proposed creative brief, not client approval.');
 return parts.join('\n');
}

export const testExportReady=p=>!p.experiment||!!p.plan?.scenes?.length&&p.plan.scenes.every((_,i)=>!!p.clips?.[i]);


// Reuse footage captured after variants were created without changing the new opening.
export function reuseOriginalBody(source,variant){
 if(source?.experiment?.label!=='Original'||variant?.experiment?.groupId!==source.id||variant.experiment.label==='Original')throw Error('Choose a variant of this original project.');
 if(!source.clips?.slice(1).some(Boolean))throw Error('Record reusable body footage in the original first.');
 if(JSON.stringify(source.plan?.scenes?.slice(1))!==JSON.stringify(variant.plan?.scenes?.slice(1)))throw Error('Body scripts differ. Match the body storyboard before reusing clips.');
 const p=structuredClone(variant);
 p.clips=p.plan.scenes.map((_,i)=>i===0?(p.clips?.[0]||null):structuredClone(source.clips?.[i]||null));
 p.export=null;p.campaign=null;delete p.cloudSubmission;
 return p;
}
