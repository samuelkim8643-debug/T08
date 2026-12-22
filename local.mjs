import {DatabaseSync} from 'node:sqlite'
import http from 'node:http'
import fs from 'node:fs'
import worker from './dist/server/index.js'
export const db=new DatabaseSync(process.env.TEST_DB||'notes.sqlite')
db.exec('PRAGMA foreign_keys=ON')
if(!db.prepare("SELECT name FROM sqlite_master WHERE name='owners'").get())db.exec(fs.readFileSync('drizzle/0000_passkeys.sql','utf8'))
const DB={prepare(sql){return {bind(...args){const s=db.prepare(sql);return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>s.run(...args)}}}},batch(ops){
 db.exec('BEGIN')
 try{const ret=ops.map(x=>x.run());db.exec('COMMIT');return ret}catch(e){db.exec('ROLLBACK');throw e}
}}
export const origin='http://localhost:'+Number(process.env.PORT||4188)
export const server=http.createServer(async(req,res)=>{
 let raw=''
 for await(const part of req.setEncoding('utf8')){raw+=part;if(raw.length>42000)return res.writeHead(413).end()}
 const r=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body:raw||undefined}),{DB,LOCAL_ORIGIN:origin})
 const h=Object.fromEntries(r.headers)
 if(h['set-cookie'])h['set-cookie']=r.headers.getSetCookie()
 res.writeHead(r.status,h);res.end(await r.text())
}).listen(Number(process.env.PORT||4188),'127.0.0.1',()=>console.log(origin))
