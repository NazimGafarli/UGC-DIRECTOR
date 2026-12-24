import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';

// Local D1-compatible development adapter; production binds the hosted DB instead.
export function openDatabase(path=':memory:'){
 const db=new DatabaseSync(path);
 db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; CREATE TABLE IF NOT EXISTS _local_migrations (name TEXT PRIMARY KEY);');
 const migrations=resolve(new URL('../drizzle',import.meta.url).pathname);
 for(const file of readdirSync(migrations).filter(x=>x.endsWith('.sql')).sort()){
  if(db.prepare('SELECT name FROM _local_migrations WHERE name=?').get(file))continue;
  db.exec('BEGIN IMMEDIATE');
  try{
   db.exec(readFileSync(resolve(migrations,file),'utf8'));
   db.prepare('INSERT INTO _local_migrations(name) VALUES(?)').run(file);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');db.close();throw e;}
 }
 return {prepare(sql){
   const bind=(...args)=>({_sql:sql,_args:args,first:async()=>db.prepare(sql).get(...args)??null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>{const result=db.prepare(sql).run(...args);return {success:true,meta:{changes:Number(result.changes)}};}});
   return {...bind(),bind};
 },async batch(statements){db.exec('BEGIN IMMEDIATE');try{const results=statements.map(q=>{const result=db.prepare(q._sql).run(...q._args);return {success:true,meta:{changes:Number(result.changes)}};});db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}},close:()=>db.close(),raw:db};
}
