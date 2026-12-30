import fs from 'node:fs'
import {promisify} from 'node:util'
import {randomBytes,randomInt,createHash,scrypt,timingSafeEqual} from 'node:crypto'
// Uma senha para o painel inteiro. Na primeira vez, só quem vê o terminal tem o código para criá-la.
// Em disco ficam apenas o resumo da senha e o resumo das sessões, nunca os valores.
const derive=promisify(scrypt),sha=s=>createHash('sha256').update(s).digest('hex'),DAY=86400000
const same=(a,b)=>timingSafeEqual(Buffer.from(sha(a),'hex'),Buffer.from(sha(b),'hex'))
export function login({root,secure,now=Date.now,log=console.log}){
 const path=root+'/login.json',tries=new Map()
 let data=fs.existsSync(path)?JSON.parse(fs.readFileSync(path)):null
 const code=data?'':String(randomInt(1e8)).padStart(8,'0')
 if(code)log('\n  Primeiro acesso. Código para criar a senha: '+code+'\n')
 const save=d=>{fs.writeFileSync(path+'.tmp',JSON.stringify(d),{mode:0o600});fs.renameSync(path+'.tmp',path);data=d}
 const cookie=(v,age)=>'grlogin='+v+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+age+(secure?'; Secure':'')
 const sid=req=>/(?:^|; *)grlogin=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1]
 const ok=req=>{const s=sid(req);return !!s&&data?.sessions[sha(s)]>now()}
 // Conta a tentativa antes de conferir. Depois de 5 erros seguidos, espera 1 minuto por tentativa.
 function wait(who){
  const t=tries.get(who)
  if(t&&t.n>=5&&t.at+60000>now())return true
  if(tries.size>1000)for(const [k,v] of tries)if(v.at+60000<now())tries.delete(k)
  tries.set(who,{n:t&&t.at+DAY>now()?t.n+1:1,at:now()});return false
 }
 async function enter(req,res,x){
  const who=req.socket?.remoteAddress||'?',pass=String(x.password||''),first=!data
  if(wait(who))return [429,'Muitas tentativas. Espere 1 minuto.']
  if(pass.length>200)return [400,'Senha muito longa.']
  if(first){
   if(!same(String(x.code||'').trim(),code))return [403,'Código incorreto. Ele aparece no terminal onde o GRConnect foi iniciado.']
   if(pass.length<10)return [400,'Use uma senha com pelo menos 10 caracteres.']
   const salt=randomBytes(16).toString('hex'),hash=(await derive(pass,salt,32)).toString('hex')
   if(data)return [409,'A senha já foi criada. Entre com ela.']
   save({salt,hash,sessions:{}})
  }else if(!timingSafeEqual(await derive(pass,data.salt,32),Buffer.from(data.hash,'hex')))return [403,'Senha incorreta.']
  tries.delete(who)
  const s=randomBytes(32).toString('hex'),live=Object.entries(data.sessions).filter(([,t])=>t>now()).slice(-19)
  save({...data,sessions:{...Object.fromEntries(live),[sha(s)]:now()+30*DAY}})
  res.setHeader('Set-Cookie',cookie(s,2592000));return [200,true]
 }
 function leave(req,res){
  const s=sid(req);if(s&&data){const {[sha(s)]:_,...sessions}=data.sessions;save({...data,sessions})}
  res.setHeader('Set-Cookie',cookie('',0));return [200,true]
 }
 return {ok,enter,leave,first:()=>!data}
}
