import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server'
import assets from './assets.json'
const prod='https://folio-passkey-lab-t08.hummingsnipe9.chatgpt.site'
const enc=s=>new TextEncoder().encode(s)
const b64=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)))
const hash=async s=>b64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc(s))))
const fail=(status,error)=>{throw {status,error}}
const noteSet=()=>JSON.stringify(['프로젝트 메모','지원 후보','개인 회고'].map((title,i)=>{
 const suffix=crypto.randomUUID().slice(0,6)
 return {title,text:['별빛 연구실 '+suffix+'의 가상 관측소 연결도를 그린다.','구름 공방 '+suffix+'의 인프라 실습에 지원할 계획이다.','해무 실험 '+suffix+'에서 관찰과 추측을 나눠 적는 습관을 배웠다.'][i]}
}))
export default {async fetch(req,env){
 const url=new URL(req.url), path=url.pathname, method=req.method
 const origin=env.LOCAL_ORIGIN||prod,rp=new URL(origin).hostname,now=Date.now()
 const h=new Headers({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"})
 const json=(data,status=200)=>{h.set('Content-Type','application/json; charset=utf-8');return new Response(JSON.stringify(data),{status,headers:h})}
 if(method==='GET'&&Object.hasOwn(assets,path)){const [text,type]=assets[path];h.set('Content-Type',type+'; charset=utf-8');return new Response(text,{headers:h})}
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
 const one=(sql,...args)=>q(sql,...args).first()
 const run=(sql,...args)=>q(sql,...args).run()
 const cookie=k=>(req.headers.get('Cookie')||'').split(/; */).find(x=>x.startsWith(k+'='))?.slice(k.length+1)||''
 const set=(k,v,ttl)=>h.append('Set-Cookie',k+'='+v+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+ttl+(origin.startsWith('https:')?'; Secure':''))
 try {
 if(url.origin!==origin)fail(403,'origin')
 let body={}
 if(method!=='GET'){
  if(req.headers.get('Origin')!==origin||req.headers.get('Content-Type')?.split(';')[0]!=='application/json')fail(403,'origin')
  const raw=await req.text()
  if(raw.length>40000)fail(413,'size')
  try{body=JSON.parse(raw)}catch{fail(400,'json')}
 }
 const sid=await hash(cookie('sid')),flow=await hash(cookie('flow'))
 const current=()=>one('SELECT uid,kid FROM sessions WHERE hash=? AND expires>?',sid,Date.now())
 const user=await current()
 const requireUser=()=>{if(!user)fail(401,'login_required');return user.uid}
 const list=async uid=>(await q('SELECT id,label,created FROM credentials WHERE uid=? ORDER BY created',uid).all()).results
 const issue=async(uid,kid)=>{
  const token=random()
  await env.DB.batch([q('DELETE FROM sessions WHERE hash=? OR expires<=?',sid,now),q('INSERT INTO sessions VALUES(?,?,?,?)',await hash(token),uid,kid,now+1800000)])
  set('sid',token,1800)
  return json({authenticated:true,uid})
 }
 if(method==='POST'&&path==='/api/logout'){
  await env.DB.batch([q('DELETE FROM sessions WHERE hash=?',sid),q('DELETE FROM flows WHERE hash=?',flow)])
  set('sid','',0);set('flow','',0);return json({loggedOut:true})
 }
 if(method==='POST'&&path==='/api/cancel'){
  await run('DELETE FROM flows WHERE hash=?',flow);set('flow','',0);return json({cancelled:true})
 }
 if(method==='POST'&&['/api/register/options','/api/login/options'].includes(path)){
  const reg=path.includes('register'),uid=reg?(user?.uid||random()):null
  const label=reg?String(body.label||'').trim():''
  if(reg&&(!label||label.length>30))fail(400,'name_required')
  const existing=reg&&user?await list(uid):[]
  if(existing.length>=8)fail(409,'key_limit')
  const options=reg?await generateRegistrationOptions({rpName:'Portfolio Notes',rpID:rp,userID:enc(uid),userName:'Note-'+uid.slice(0,8),attestationType:'none',timeout:120000,supportedAlgorithmIDs:[-7,-257],excludeCredentials:existing.map(({id})=>({id})),authenticatorSelection:{residentKey:'required',userVerification:'required'}}):await generateAuthenticationOptions({rpID:rp,userVerification:'required',timeout:120000})
  const t=random()
  await env.DB.batch([q('DELETE FROM flows WHERE hash=? OR expires<=?',flow,now),q('INSERT INTO flows VALUES(?,?,?,?,?,?,?)',await hash(t),reg?'register':'login',uid,options.challenge,now+120000,user?sid:null,label)])
  set('flow',t,120);return json(options)
 }
 if(method==='POST'&&['/api/register/verify','/api/login/verify'].includes(path)){
  const purpose=path.split('/')[2]
  const f=await one('DELETE FROM flows WHERE hash=? AND purpose=? RETURNING *',flow,purpose)
  set('flow','',0)
  if(!f||f.expires<=Date.now())fail(401,'challenge_used_or_expired')
  if(f.bound!==(user?sid:null))fail(401,'session_changed')
  const opts={response:body,expectedChallenge:f.challenge,expectedOrigin:origin,expectedRPID:rp,requireUserVerification:true}
  if(purpose==='register'){
   let vr
   try{vr=await verifyRegistrationResponse(opts)}catch{fail(401,'invalid_registration')}
   if(!vr.verified)fail(401,'invalid_registration')
   const c=vr.registrationInfo.credential
   if(f.bound&&!(await current()))fail(401,'session_changed')
   const ins=q('INSERT INTO credentials VALUES(?,?,?,?,?,?)',c.id,f.uid,b64(c.publicKey),c.counter,f.label,now)
   await env.DB.batch(f.bound?[ins]:[q('INSERT INTO owners VALUES(?,?)',f.uid,noteSet()),ins])
   if(f.bound)return json({registered:true})
   return issue(f.uid,c.id)
  }
  const key=await one('SELECT * FROM credentials WHERE id=?',String(body.id||''))
  if(!key)fail(401,'unknown_key')
  if(body.response?.userHandle&&body.response.userHandle!==b64(enc(key.uid)))fail(401,'invalid_signature')
  let va
  try{va=await verifyAuthenticationResponse({...opts,credential:{id:key.id,publicKey:bytes(key.pub),counter:key.counter}})}catch{fail(401,'invalid_signature')}
  if(!va.verified)fail(401,'invalid_signature')
  const n=va.authenticationInfo.newCounter
  if(!await one('UPDATE credentials SET counter=? WHERE id=? AND counter=? RETURNING id',n,key.id,key.counter))fail(401,'stale_key')
  return issue(key.uid,key.id)
 }
 if(path==='/api/keys'&&method==='GET')return json({keys:await list(requireUser())})
 if(method==='DELETE'&&path.startsWith('/api/keys/')){
  const uid=requireUser(),id=path.slice(10)
  const removed=await one('DELETE FROM credentials WHERE id=? AND uid=? AND (SELECT COUNT(*) FROM credentials WHERE uid=?)>1 RETURNING id',id,uid,uid)
  if(!removed){if(!await one('SELECT id FROM credentials WHERE uid=? AND id=?',uid,id))fail(403,'forbidden');fail(409,'last_key')}
  if(id===user.kid)set('sid','',0)
  return json({deleted:true,loginRequired:id===user.kid})
 }
 if(method==='GET'&&(path==='/api/private'||path.startsWith('/api/private/'))){
  const uid=requireUser()
  if(path!=='/api/private'&&path!=='/api/private/'+uid)fail(403,'forbidden')
  const row=await one('SELECT notes FROM owners WHERE uid=?',uid)
  return json({uid,notes:JSON.parse(row.notes)})
 }
 fail(404,'not_found')
 }catch(e){return json({error:e.error||'request_failed'},e.status||500)}
}}

