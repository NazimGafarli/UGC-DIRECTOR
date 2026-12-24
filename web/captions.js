export function cleanCaptions(rows){
 if(!Array.isArray(rows)||rows.length>300)throw Error('Use at most 300 captions.');
 let previous=0;
 return rows.map((r,i)=>{
  const start=Number(r.start),end=Number(r.end),text=String(r.text||'').trim();
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<previous||end<=start||end>600||!text||text.length>500||text.includes('-->')||/[<>]/.test(text)||/\n\s*\n/.test(text))throw Error('Caption '+(i+1)+': enter non-overlapping timestamps (0–600 seconds) and plain text.');
  previous=end;return{start,end,text};
 });
}
function clock(s,vtt){let ms=Math.round(s*1000);const h=Math.floor(ms/3600000);ms%=3600000;const m=Math.floor(ms/60000);ms%=60000;const sec=Math.floor(ms/1000);return [h,m,sec].map(x=>String(x).padStart(2,'0')).join(':')+(vtt?'.':',')+String(ms%1000).padStart(3,'0');}
export function captionFile(rows,vtt=false){const c=cleanCaptions(rows);if(!c.length)throw Error('Add at least one caption.');return (vtt?'WEBVTT\n\n':'')+c.map((r,i)=>(vtt?'':(i+1)+'\n')+clock(r.start,vtt)+' --> '+clock(r.end,vtt)+'\n'+r.text).join('\n\n')+'\n';}
