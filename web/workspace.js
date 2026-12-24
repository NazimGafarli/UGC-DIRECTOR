import {validateInput,FORMATS,STYLES} from './planner.js';

import {cleanCampaign} from './campaign.js';
import {cleanExperiment} from './creative-lab.js';
export const WORKSPACE_BYTES=524288;
const str=(v,max)=>typeof v==='string'?v.slice(0,max):'';
const objects=v=>v&&typeof v==='object'&&!Array.isArray(v);
const oneOf=(v,choices,fallback)=>choices.includes(v)?v:fallback;
const num=(v,max)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(max,v)):0;
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:'#ffffff';
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(v)?v:null;
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():'';
function settings(v={}){
  return {platform:oneOf(v.platform,FORMATS,FORMATS[0]),resolution:oneOf(v.resolution,[720,1080],720),fit:oneOf(v.fit,['contain','cover'],'contain'),position:oneOf(v.position,['top','bottom'],'bottom'),audio:v.audio!==false,overlay:v.overlay!==false,watermark:v.watermark===true,color:color(v.color),brand:str(v.brand,100)};
}
function storyboard(v){
  if(v==null)return null;
  if(!objects(v)||!Array.isArray(v.scenes)||v.scenes.length<1||v.scenes.length>8)throw Error('Invalid storyboard.');
  return {mode:oneOf(v.mode,['ai','template'],'template'),scenes:v.scenes.map(x=>{
    if(!objects(x))throw Error('Invalid scene.');
    return {title:str(x.title,70),seconds:Math.max(1,Math.min(60,Math.round(num(x.seconds,60)||5))),direction:str(x.direction,600),line:str(x.line,500),overlay:str(x.overlay,160)};
  })};
}
export function cleanWorkspace(value){
  if(!objects(value)||!Array.isArray(value.projects)||!Array.isArray(value.entries)||value.projects.length>100||value.entries.length>500)throw Error('Workspace limit: 100 projects and 500 performance entries.');
  const projectIds=new Set(),entryIds=new Set();
  const projects=value.projects.map(p=>{
    if(!objects(p)||!id(p.id)||projectIds.has(p.id))throw Error('Invalid or duplicate project ID.');
    projectIds.add(p.id);
    return {id:p.id,created:date(p.created),...validateInput(p),plan:storyboard(p.plan),campaign:cleanCampaign(p.campaign),experiment:cleanExperiment(p.experiment),settings:settings(objects(p.settings)?p.settings:{})};
  });
  const entries=value.entries.map(e=>{
    if(!objects(e)||!id(e.id)||entryIds.has(e.id))throw Error('Invalid or duplicate performance entry ID.');
    entryIds.add(e.id);
    return {id:e.id,name:str(e.name,120),date:date(e.date),platform:oneOf(e.platform,FORMATS,FORMATS[0]),views:Math.round(num(e.views,1e12)),clicks:Math.round(num(e.clicks,1e12)),orders:Math.round(num(e.orders,1e12)),commission:num(e.commission,1e9),cost:num(e.cost,1e9)};
  });
  const b=objects(value.brand)?value.brand:{};
  const result={projects,entries,brand:{name:str(b.name,100),audience:str(b.audience,160),tone:oneOf(b.tone,STYLES,STYLES[0]),color:color(b.color),disclosure:str(b.disclosure,300)},prefs:settings(objects(value.prefs)?value.prefs:{})};
  if(new TextEncoder().encode(JSON.stringify(result)).length>WORKSPACE_BYTES)throw Error('Workspace metadata exceeds the 512 KB limit.');
  return result;
}
export function mergeWorkspace(local,remote){
  // Never overwrite a local project or reattach local clips to a changed storyboard.
  const ids=new Set(local.projects.map(x=>x.id)),entryIds=new Set(local.entries.map(x=>x.id));
  return {projects:[...local.projects,...remote.projects.filter(x=>!ids.has(x.id))],
    entries:[...local.entries,...remote.entries.filter(x=>!entryIds.has(x.id))],
    brand:local.brand?.name?local.brand:remote.brand,prefs:local.projects.length?local.prefs:remote.prefs};
}
