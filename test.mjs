import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const {chromium}=createRequire(import.meta.url)(process.env.PW||'playwright')
process.env.TEST_DB=':memory:'
const {db,origin,server}=await import('./local.mjs')
const log=[],dir='artifacts/'
fs.mkdirSync(dir,{recursive:true})
let browser
try{
browser=await chromium.launch({executablePath:process.env.CHROME,headless:true})
const ctx=await browser.newContext({viewport:{width:1280,height:940}})
const p=await ctx.newPage()
p.setDefaultTimeout(5500)
p.on('pageerror',err=>console.log('UI',err.message.slice(0,110)))
const cd=await ctx.newCDPSession(p)
await cd.send('WebAuthn.enable')
let active
async function select(id){
 if(active)await cd.send('WebAuthn.setAutomaticPresenceSimulation',{authenticatorId:active,enabled:false})
 if(!id)id=(await cd.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'usb',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}})).authenticatorId
 else await cd.send('WebAuthn.setAutomaticPresenceSimulation',{authenticatorId:id,enabled:true})
 active=id;return id
}
const count=()=>db.prepare('SELECT count(*) n FROM credentials').get().n
const req=(path,method='GET',data)=>p.evaluate(async({path,method,data})=>{
 const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined})
 return [r.status,await r.json()]
},{path,method,data})
const traces=[]
p.on('response',r=>{if(r.url().includes('/api/'))traces.push([r.url().split('/api/')[1],r.status()])})
async function check(tag,path,status,method='GET',data){
 const [code,res]=await req(path,method,data)
 assert.equal(code,status,tag+' '+JSON.stringify(res.error));log.push([tag,method+' /api/'+path.replace(/[A-Za-z0-9_-]{30,}/g,'[id]'),code,res.notes?res.notes.map(n=>n.text):res]);return res
}
const wait=path=>p.waitForResponse(r=>r.url().endsWith('/api/'+path))
const row=()=>db.prepare('SELECT * FROM credentials ORDER BY rowid DESC').get()
const shot=async name=>{await p.locator('#vault').evaluate(e=>e.scrollIntoView({behavior:'instant',block:'center'}));await p.locator('#vault').screenshot({path:dir+name+'.png'})}
const challenges=[]
async function register(label,add=false){
 await p.click(add?'#add':'#new')
 await p.fill('#label',label)
 const o=wait('register/options'),v=wait('register/verify')
 await p.click(add?'#phone':'#register')
 const opts=await(await o).json(),r=await v
 challenges.push(opts.challenge)
 const data=r.request().postDataJSON()
 log.push(['등록',label,opts.challenge.slice(0,10)+'…',Object.keys(data),Object.keys(data.response),r.status()])
 assert.equal(r.status(),200)
 await p.getByText('패스키를 등록했습니다.').waitFor()
 return row()
}
async function logout(){
 await p.click('#logout');await p.getByText('로그아웃했습니다.').waitFor()
}
async function login(tag,code=200,bad=false){
 const o=wait('login/options'),v=wait('login/verify')
 let replay
 await p.route('**/api/login/verify',async route=>{
  const request=route.request(),data=request.postDataJSON()
  if(bad)data.response.signature=data.response.signature.replace(/^./,x=>x==='A'?'B':'A')
  replay={data,cookie:await request.headerValue('cookie')}
  await route.continue({postData:JSON.stringify(data)})
 },{times:1})
 await p.click('#login')
 const opts=await(await o).json(),r=await v,body=await r.json()
 challenges.push(opts.challenge)
 log.push([tag,opts.challenge.slice(0,10)+'…',r.status(),body.error||body.authenticated])
 assert.equal(r.status(),code)
 await p.locator(code===200?'#logout':'#message:not(:empty)').waitFor()
 return replay
}
await p.goto(origin+'/#vault')
await p.waitForLoadState('networkidle')
await check('미인증','private',401)
await shot('locked')
await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
await p.screenshot({path:dir+'public.png'})
const k1=await select()
await p.click('#new');await p.fill('#label','취소 시험')
await p.evaluate(()=>{window.originalCreate=navigator.credentials.create.bind(navigator.credentials);navigator.credentials.create=async()=>{throw new DOMException('cancel','NotAllowedError')}})
await p.click('#register');await p.getByText(/인증을 취소했거나/).waitFor()
assert.equal(count(),0);assert.equal(db.prepare('SELECT count(*) n FROM flows').get().n,0)
await p.evaluate(()=>{navigator.credentials.create=window.originalCreate})
await p.click('#cancel')
const a1=await register('첫 번째 보안 키')
const a=await check('A','private',200)
const k2=await select()
const a2=await register('안드로이드 휴대폰',true)
assert.equal(count(),2)
await shot('two-keys')
const sid=(await ctx.cookies()).find(c=>c.name==='sid').value
await logout()
const old=await fetch(origin+'/api/private',{headers:{cookie:'sid='+sid}})
log.push(['로그아웃 후 동일 세션',old.status,await old.json()]);assert.equal(old.status,401)
const k3=await select()
const b1=await register('B 보안 키')
const b=await check('B','private',200)
assert.notDeepEqual(a.notes,b.notes)
await logout()
await login('B 정상')
await check('B→A','private/'+a.uid,403)
await check('B→A 삭제','keys/'+a1.id,403,'DELETE',{})
assert.deepEqual((await check('B 주소 바꿈','private?owner='+a.uid,200)).notes,b.notes)
await logout()
await select(k1)
await login('잘못된 서명',401,true)
const replay=await login('A 정상')
const again=await fetch(origin+'/api/login/verify',{method:'POST',headers:{origin,cookie:replay.cookie,'Content-Type':'application/json'},body:JSON.stringify(replay.data)})
assert.equal(again.status,401);log.push(['같은 로그인 본문 및 flow 쿠키 재전송',again.status,await again.json()])
await check('A→B','private/'+b.uid,403)
assert.deepEqual((await check('A 주소 바꿈','private?owner='+b.uid,200)).notes,a.notes)
assert.deepEqual(JSON.parse(db.prepare('SELECT notes FROM owners WHERE uid=?').get(b.uid).notes),b.notes)
assert.deepEqual(JSON.parse(db.prepare('SELECT notes FROM owners WHERE uid=?').get(a.uid).notes),a.notes)
const html=await(await fetch(origin)).text()
for(const n of [...a.notes,...b.notes])assert(!html.includes(n.text))
assert(!html.includes('type="password"'))
await check('A 첫 키 삭제','keys/'+a1.id,200,'DELETE',{})
await p.reload();await p.waitForLoadState('networkidle')
await login('삭제된 키',401)
await select(k2)
await login('남은 키')
await check('마지막 키 보호','keys/'+a2.id,409,'DELETE',{})
await check('남은 키로 자료 요청','private',200)
await shot('remaining')
await logout()
await req('login/options','POST',{})
db.exec('UPDATE flows SET expires=0')
await check('만료된 챌린지','login/verify',401,'POST',{})
assert.equal(new Set(challenges).size,challenges.length)
await p.setViewportSize({width:390,height:844});await shot('mobile')
const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
console.log('overflow',overflow)
fs.writeFileSync(dir+'evidence.json',JSON.stringify({time:new Date(),publicKey:a2.pub,challengeCount:challenges.length,log},null,2))
console.log('PASS',log.length)
}catch(e){console.log(e.message.slice(0,200),e.stack?.split('\n').filter(x=>x.includes('test.mjs')).slice(-2));process.exitCode=1}
finally{await browser?.close();server.close()}
