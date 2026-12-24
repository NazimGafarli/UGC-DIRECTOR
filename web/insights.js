// Transparent recommendations derived only from manually recorded, comparable data.
import {FORMATS,metrics} from './planner.js';
export function performanceInsights(entries){
 const valid=entries.filter(e=>FORMATS.includes(e.platform)&&e.views>=0&&e.clicks>=0&&e.orders>=0&&e.commission>=0&&e.cost>=0&&['views','clicks','orders','commission','cost'].every(k=>Number.isFinite(Number(e[k]))));
 const groups=FORMATS.map(platform=>{
  const rows=valid.filter(e=>e.platform===platform),totals=rows.reduce((a,e)=>{for(const k of Object.keys(a))a[k]+=Number(e[k]);return a;},{views:0,clicks:0,orders:0,commission:0,cost:0});
  return {platform,videos:rows.length,...metrics(totals),sufficient:rows.length>=2&&totals.views>=1000};
 }).filter(x=>x.videos);
 const eligible=groups.filter(x=>x.sufficient).sort((a,b)=>b.perThousand-a.perThousand);
 const recommendations=[];
 if(eligible.length>=2){
  const top=eligible[0],other=eligible[eligible.length-1];
  if(top.perThousand>other.perThousand&&top.commission>0)recommendations.push({title:'Prioritize a repeatable test',body:top.platform+' recorded the highest commission per 1,000 views among your sufficiently sampled channels. Try one comparable follow-up video before reallocating effort.'});
 }
 const withClicks=groups.filter(x=>x.sufficient&&x.clicks>=30);
 if(withClicks.length&&withClicks.every(x=>x.orders===0))recommendations.push({title:'Review the purchase path',body:'Your sampled channels logged clicks but no eligible orders. Check that the product link works, the offer is relevant, and attribution is being recorded.'});
 if(groups.some(x=>x.sufficient&&x.profit<0))recommendations.push({title:'Review production costs',body:'At least one channel recorded costs above commissions. Compare your time and recorded expenses before increasing production.'});
 if(!recommendations.length)recommendations.push({title:eligible.length?'Keep measuring comparable videos':'Build a baseline',body:eligible.length?'Continue testing one change at a time; these figures do not establish causation.':'Log at least two videos and 1,000 combined views per channel for a useful comparison.'});
 return{groups,recommendations};
}
export function readMetricsCSV(text){
 if(typeof text!=='string'||text.length>250000)throw Error('CSV exceeds the import limit.');
 const lines=[];let row=[],cell='',quoted=false,closed=false;
 const push=()=>{row.push(cell);cell='';closed=false;};
 for(let i=0;i<text.length;i++){
  const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
  if(c==='\r'&&text[i+1]==='\n')continue;
  if(c===','||c==='\n'){push();if(c==='\n'){if(row.some(Boolean))lines.push(row);row=[];}continue;}
  if(closed)throw Error('Invalid CSV quoting.');
  if(c==='"'){if(cell)throw Error('Invalid CSV quoting.');quoted=true;}else cell+=c;
 }
 if(quoted)throw Error('An unfinished quote was found in the CSV.');push();if(row.some(Boolean))lines.push(row);
 const header=lines.shift();if(!header||header.map(v=>v.replace(/^\uFEFF/,'')).join(',')!=='Name,Platform,Views,Clicks,Orders,Commission USD,Cost USD,Date')throw Error('Import an exported UGC Director performance CSV with the original header.');
 if(lines.length>500)throw Error('Import at most 500 rows.');
 return lines.map((r,i)=>{
  if(r.length!==8)throw Error('Row '+(i+2)+' must have eight columns.');
  const [name,platform,views,clicks,orders,commission,cost,date]=r,n=[views,clicks,orders,commission,cost].map(Number);
  if(!name.trim()||name.length>120||!FORMATS.includes(platform)||[views,clicks,orders,commission,cost].some(x=>!x.trim())||n.some(x=>!Number.isFinite(x)||x<0||x>1e9)||n.slice(0,3).some(x=>!Number.isInteger(x))||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date)))throw Error('Invalid metrics in CSV row '+(i+2)+'.');
  return{id:crypto.randomUUID(),name:name.trim(),platform,views:n[0],clicks:n[1],orders:n[2],commission:n[3],cost:n[4],date};
 });
}
export function metricFingerprint(e){return JSON.stringify([e.name,e.platform,Number(e.views),Number(e.clicks),Number(e.orders),Number(e.commission),Number(e.cost),String(e.date).slice(0,10)]);}
