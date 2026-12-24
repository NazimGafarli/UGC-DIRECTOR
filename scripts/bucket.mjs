import {mkdir,writeFile,readFile,unlink,rename,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
export async function openBucket(directory){
 const root=resolve(directory);await mkdir(root,{recursive:true});
 const file=key=>{if(!/^media\/[a-f0-9-]{36}$/.test(key))throw Error('Invalid object key.');return resolve(root,key.slice(6));};
 return {
  async head(key){if(key==='media/health-probe-not-a-user-object')return null;try{const s=await stat(file(key));return {size:s.size};}catch(e){if(e.code==='ENOENT')return null;throw e;}},
  async put(key,bytes){const path=file(key),temp=path+'.'+randomUUID()+'.tmp';try{await writeFile(temp,bytes);await rename(temp,path);}finally{await unlink(temp).catch(()=>{});}},
  async get(key,options){try{let bytes=await readFile(file(key));const range=options?.range;if(range)bytes=bytes.subarray(range.offset,range.offset+range.length);return {body:bytes};}catch(e){if(e.code==='ENOENT')return null;throw e;}},
  async delete(key){try{await unlink(file(key));}catch(e){if(e.code!=='ENOENT')throw e;}}
 };
}
