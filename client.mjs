import {startRegistration,startAuthentication} from '@simplewebauthn/browser'
const el=id=>document.getElementById(id),msg=s=>el('message').textContent=s
let timer
async function api(path,data,method=data?'POST':'GET'){
 const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,cache:'no-store'})
 const result=await r.json()
 if(!r.ok)throw Error(result.error)
 return result
}
function lock(){
 clearTimeout(timer)
 el('notes').replaceChildren();el('keys').replaceChildren()
 el('private').hidden=el('enroll').hidden=true;el('locked').hidden=false
 el('label').value=''
}
async function render(){
 const {notes}=await api('private'),{keys}=await api('keys')
 lock()
 el('locked').hidden=true;el('private').hidden=false
 for(const n of notes){
  const d=document.createElement('div'),b=document.createElement('strong')
  b.textContent=n.title;d.append(b,n.text);el('notes').append(d)
 }
 for(const k of keys){
  const li=document.createElement('li'),del=document.createElement('button')
  del.className='line';del.textContent=keys.length===1?'마지막 키': '삭제';del.disabled=keys.length===1
  del.onclick=()=>act(async()=>{
   if(!confirm('이 패스키의 서버 등록을 삭제할까요? 이 키로 로그인한 세션도 종료됩니다.'))return
   const result=await api('keys/'+k.id,{},'DELETE')
   if(result.loginRequired)lock();else await render()
   msg(result.loginRequired?'삭제했습니다. 남은 패스키로 로그인하세요.':'등록을 삭제했습니다.')
  })
  const safeName=k.label.replace(/\D/g,'').length>=9?'등록한 패스키':k.label
  li.append(safeName+' · '+new Date(k.created).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}),del);el('keys').append(li)
 }
 // Keep the form and keyboard focus intact while checking the session.
 timer=setTimeout(async function checkSession(){
  if(!busy){
   try{await api('keys')}catch{
    if(!busy){lock();msg('세션을 확인할 수 없습니다. 다시 로그인하세요.');return}
   }
  }
  if(!el('private').hidden)timer=setTimeout(checkSession,30000)
 },30000)
}
let busy=false
async function act(fn){
 if(busy)return
 busy=true;msg('')
 try{await fn()}catch(e){
  const cancelled=['NotAllowedError','AbortError','InvalidStateError'].includes(e.name)
  if(cancelled){await api('cancel',{}).catch(()=>{});msg(e.name==='InvalidStateError'?'이미 등록한 인증기입니다. 기존 키가 없는 다른 저장소를 선택하세요.':'인증을 취소했거나 사용할 수 없는 키입니다. 다른 인증기를 선택해 주세요.')}
  else{lock();msg(e.message==='login_required'?'로그인 후 열 수 있습니다.':'요청을 확인하지 못했습니다. 등록된 패스키와 연결 상태를 확인해 주세요.')}
 }finally{busy=false}
}
el('login').onclick=()=>act(async()=>{
 const optionsJSON=await api('login/options',{})
 await api('login/verify',await startAuthentication({optionsJSON}));await render()
})
el('new').onclick=el('add').onclick=()=>{el('enroll').hidden=false;el('label').focus();msg('')}
el('phone').onclick=()=>{
 el('enroll').hidden=false
 el('label').value='안드로이드 휴대폰'
 enroll(true)
}
el('cancel').onclick=()=>{el('enroll').hidden=true;el('label').value='';msg('등록을 취소했습니다.')}
el('enroll').onsubmit=e=>{e.preventDefault();enroll(false)}
function enroll(phone){act(async()=>{
 if(el('label').value.replace(/\D/g,'').length>=9){msg('전화번호 대신 기기 별칭을 입력해 주세요.');return}
 const optionsJSON=await api('register/options',{label:el('label').value})
 if(!el('private').hidden&&!optionsJSON.excludeCredentials?.length)throw Error('login_required')
 if(phone){
  optionsJSON.hints=['hybrid']
  optionsJSON.authenticatorSelection.authenticatorAttachment='cross-platform'
  msg('휴대폰 또는 태블릿을 선택한 뒤 PC의 QR 코드를 휴대폰 카메라로 스캔하세요. 두 기기의 블루투스를 켜 주세요.')
 }
 await api('register/verify',await startRegistration({optionsJSON}));await render();msg('패스키를 등록했습니다.')
})}
el('logout').onclick=()=>act(async()=>{lock();await api('logout',{});msg('로그아웃했습니다.')})
window.addEventListener('pagehide',lock)
window.addEventListener('pageshow',()=>act(async()=>{try{await render()}catch{lock()}}))

