import {validateInput,ANGLES} from './planner.js';
export const CAMPAIGN_STATES=['Draft','Scheduled','Ready','Published'];
export const CAMPAIGN_CHECKS=['claims','disclosure','video','link'];
const text=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
function day(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return '';const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v?v:'';}
export function cleanCampaign(v){
 if(!v||typeof v!=='object'||Array.isArray(v))return null;
 const checks=Object.fromEntries(CAMPAIGN_CHECKS.map(k=>[k,v.checks?.[k]===true]));
 const status=CAMPAIGN_STATES.includes(v.status)?v.status:'Draft';
 return {title:text(v.title,120),caption:text(v.caption,1800),tags:text(v.tags,300),date:day(v.date),status:(['Ready','Published'].includes(status)&&!CAMPAIGN_CHECKS.every(k=>checks[k]))||status==='Scheduled'&&!day(v.date)?'Draft':status,checks,variant:Math.max(0,Math.min(2,Number.isInteger(v.variant)?v.variant:0))};
}
export function campaignDraft(input,variant=0){
 const p=validateInput(input),name=p.product,mode=Math.max(0,Math.min(2,Math.trunc(Number(variant)||0)));
 const fact=(p.facts.split(/[\n;]+/).map(s=>s.trim()).find(Boolean)||'').slice(0,220);
 const hooks=[name+' — a closer look', 'What to look for in '+name, 'A quick walkthrough of '+name];
 const angle=ANGLES.includes(p.angle)?p.angle:'Product demonstration';
 const disclosure=p.goal==='Affiliate'?'Affiliate disclosure: I may earn a commission from purchases through my link.':p.goal==='Brand partnership'?'Paid partnership disclosure: This content is sponsored.':'';
 const tags=['#ProductDemo', '#UGCCreator', angle==='Unboxing'?'#Unboxing':angle==='Tutorial'?'#Tutorial':'#ProductReview'].join(' ');
 return cleanCampaign({title:hooks[mode],caption:[disclosure,hooks[mode]+'.',fact?'Feature to show: '+fact:'See the product and decide if it fits your needs.',p.link?'Product details: '+p.link:'Check the product details before purchasing.'].filter(Boolean).join('\n\n'),tags,date:'',status:'Draft',checks:{},variant:mode});
}
export function campaignText(p,c){return [c.title,c.caption,c.tags,'Platform: '+p.platform,c.date?'Planned publish date: '+c.date:'', 'Status: '+c.status].filter(Boolean).join('\n\n');}
