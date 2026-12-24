export async function verifyStripeSignature(raw,header,secret,now=Math.floor(Date.now()/1000)){
 if(!(raw instanceof Uint8Array)||typeof header!=='string'||header.length>4096||typeof secret!=='string'||!secret.startsWith('whsec_'))return false;
 const pairs=header.split(',').map(x=>x.trim().split('=')),timestamps=pairs.filter(x=>x[0]==='t').map(x=>x[1]);
 if(timestamps.length!==1||!/^\d{1,14}$/.test(timestamps[0]))return false;
 const ts=Number(timestamps[0]);if(!Number.isSafeInteger(ts)||Math.abs(now-ts)>300)return false;
 const sigs=pairs.filter(x=>x[0]==='v1'&&/^[a-f0-9]{64}$/i.test(x[1]||'')).map(x=>Uint8Array.from(x[1].match(/../g),v=>parseInt(v,16)));
 if(!sigs.length||sigs.length>16)return false;
 const encoder=new TextEncoder(),prefix=encoder.encode(timestamps[0]+'.'),msg=new Uint8Array(prefix.length+raw.length);msg.set(prefix);msg.set(raw,prefix.length);
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 for(const sig of sigs)if(await crypto.subtle.verify('HMAC',key,sig,msg))return true;
 return false;
}
