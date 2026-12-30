import fs from 'node:fs'
import {randomUUID,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
import {Business} from './business.mjs'
import {MetaAds,periods} from './ads.mjs'
import {Google} from './google.mjs'
import {LinkedIn} from './linkedin.mjs'
import {TikTok} from './tiktok.mjs'
import {secret,callback} from './config.mjs'
export function accounts(root,brands,nets,transport){
 const path=root+'/accounts.json', env=process.env
 let rows=fs.existsSync(path)?JSON.parse(fs.readFileSync(path)):[]
 function save(r){fs.writeFileSync(path+'.tmp',JSON.stringify(r),{mode:0o600});fs.renameSync(path+'.tmp',path);rows=r}
 if(!fs.existsSync(path))save(rows)
 const pending=new Map()
 setInterval(()=>{for(const [k,v] of pending)if(v.expiresAt<Date.now())pending.delete(k)},60000).unref()
 // Uma rede mal configurada não derruba o painel: ela só fica indisponível, com o motivo no terminal.
 const back=callback(),https=back.startsWith('https:'),build=(net,on,make)=>{
  if(!on)return null
  if(!https&&net!=='YouTube'){console.error(net+': precisa de um endereço https em BASE_URL. Veja docs/CONECTAR-REDES.md.');return null}
  try{return make()}catch{console.error(net+': configuração incompleta ou inválida.');return null}
 }
 const igs=secret('IG_CLIENT_SECRET','instagram_secret'),gs=secret('GOOGLE_CLIENT_SECRET','google_secret'),ls=secret('LI_CLIENT_SECRET','linkedin_secret'),ts=secret('TT_CLIENT_SECRET','tiktok_secret')
 const metaApp=config=>({configId:config,clientId:env.IG_CLIENT_ID,clientSecret:igs,apiVersion:env.IG_API_VERSION||'',redirectUri:back,fetch:transport})
 const api=build('Instagram',env.IG_CLIENT_ID&&env.IG_CONFIG_ID&&igs,()=>new Business(metaApp(env.IG_CONFIG_ID)))
 const google=build('YouTube',env.GOOGLE_CLIENT_ID&&gs,()=>new Google({clientId:env.GOOGLE_CLIENT_ID,clientSecret:gs,redirectUri:back,fetch:transport}))
 const linkedin=build('LinkedIn',env.LI_CLIENT_ID&&env.LI_VERSION&&ls,()=>new LinkedIn({clientId:env.LI_CLIENT_ID,clientSecret:ls,redirectUri:back,fetch:transport}))
 const tiktok=build('TikTok',env.TT_CLIENT_KEY&&ts,()=>new TikTok({clientKey:env.TT_CLIENT_KEY,clientSecret:ts,redirectUri:back,fetch:transport}))
 const meta=build('Meta Ads',env.IG_CLIENT_ID&&env.ADS_CONFIG_ID&&igs,()=>new MetaAds(metaApp(env.ADS_CONFIG_ID)))
 const apis={Instagram:api,YouTube:google,LinkedIn:linkedin,TikTok:tiktok,'Meta Ads':meta}
 // O Google não informa validade para o acesso permanente: sem data, vale até ser recusado.
 const live=a=>!!a?.credential&&(a.net==='YouTube'&&!a.expires||a.expires>Date.now())
 function seal(token){
 const f=root+'/accounts.key'
 if(!fs.existsSync(f))fs.writeFileSync(f,randomBytes(32),{flag:'wx',mode:0o600})
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',fs.readFileSync(f),iv)
 return Buffer.concat([iv,c.update(token,'utf8'),c.final(),c.getAuthTag()]).toString('base64')
 }
 function credential(id){
 const row=rows.find(a=>a.id===id)
 if(!live(row))throw Error('Conta sem autorização válida.')
 const b=Buffer.from(row.credential,'base64'),d=createDecipheriv('aes-256-gcm',fs.readFileSync(root+'/accounts.key'),b.subarray(0,12))
 d.setAuthTag(b.subarray(-16))
 return {uid:row.uid,token:Buffer.concat([d.update(b.subarray(12,-16)),d.final()]).toString('utf8')}
 }
 // TikTok: um pedido de renovação por vez, e o novo acesso permanente é salvo antes do uso.
 const short=new Map()
 function renewed(id){
 const s=short.get(id),row=rows.find(a=>a.id===id)
 if(s&&s.from===row?.uid&&s.until>Date.now())return s.wait
 const {token,uid}=credential(id),now={from:uid,until:Date.now()+60000}
 now.wait=tiktok.renew(token).then(t=>{
 const cur=rows.find(a=>a.id===id)
 if(!cur?.credential||credential(id).token!==token)throw Error('Conta alterada durante o envio.')
 save(rows.map(a=>a===cur?{...a,expires:Date.now()+Number(t.refresh_expires_in)*1000,credential:seal(t.refresh_token)}:a))
 now.until=Date.now()+(Number(t.expires_in)-300)*1000
 return t.access_token
 }).catch(e=>{
 if(short.get(id)===now)short.delete(id)
 if(e.reason==='invalid_grant'){save(rows.map(a=>a.id===id?{...a,expires:1}:a));throw Error('A autorização do TikTok expirou. Conecte a conta de novo em Contas.')}
 throw Error('Não foi possível renovar o acesso ao TikTok. Tente de novo.')
 })
 short.set(id,now);return now.wait
 }
 async function access(id){
 if(rows.find(a=>a.id===id)?.net==='TikTok')return renewed(id)
 const {token}=credential(id)
 try{return await google.access(token)}
 catch(e){
 if(e.reason==='invalid_grant'){save(rows.map(a=>a.id===id?{...a,expires:1}:a));throw Error('A autorização do YouTube expirou. Conecte o canal de novo em Contas.')}
 throw Error('Não foi possível renovar o acesso ao YouTube. Tente de novo.')
 }
 }
 const list=()=>rows.map(({id,brand,net,handle,expires,publish,name})=>({name,publish:!!publish,id,brand,net,handle,expires,connected:live(rows.find(a=>a.id===id))}))
 async function action(x,req,res,send){
 let row=rows.find(a=>a.id===x.id)
 if(x.action==='add'){
 const handle=String(x.handle||'').trim().replace(/^@/,'')
 if(!brands.includes(x.brand)||![...nets,'Meta Ads'].includes(x.net)||!(x.net==='Meta Ads'?/^\d{5,20}$/:/^[a-zA-Z0-9._-]{1,80}$/).test(handle))return send(400,'Confira a marca, a rede e o nome de usuário.')
 if(rows.some(a=>a.net===x.net&&a.handle.toLowerCase()===handle.toLowerCase()))return send(409,'Esse perfil já está cadastrado. Selecione Todas as marcas para localizá-lo.')
 row={id:randomUUID(),brand:x.brand,handle,net:x.net}
 save([...rows,row]);return send(200,row.id)
 }
 const session=req.headers.cookie?.match(/(?:^|; *)grsid=([a-f0-9]{64})(?:;|$)/)?.[1]
 if(x.action==='finish'){
 const p=pending.get(x.state)
 if(!p||!apis[p.net]||!session||p.session!==session||p.expiresAt<=Date.now())return send(403,'Autorização expirada ou inválida.')
 if(p.busy)return send(403,"Autorização já usada.")
 p.busy=true
 try{
 const tokens=await apis[p.net].completeOAuth({sessionId:session,state:x.state,code:x.code,error:x.error})
 const profile=await apis[p.net].profile(tokens.access_token,p.handle,tokens)
 if(pending.get(x.state)!==p)return send(403,"Conexão cancelada.")
 row=rows.find(a=>a.id===p.id)
 if(profile.reason)return send(409,profile.reason+(p.net==='YouTube'?' Conecte de novo e escolha o canal certo.':['LinkedIn','TikTok','Meta Ads'].includes(p.net)?'':' Confira se selecionou o Instagram profissional cadastrado.'))
 if(!row||row.handle.toLowerCase()!==profile.username.toLowerCase()||!profile.user_id||rows.some(a=>a!==row&&a.net===row.net&&a.uid===String(profile.user_id)))return send(409,'Perfil não encontrado. Confira o usuário cadastrado.')
 const yt=p.net==='YouTube',tt=p.net==='TikTok',ttl=yt?Number(tokens.refresh_token_expires_in)||0:tt?Number(tokens.refresh_expires_in):profile.expires>0?profile.expires:Number(tokens.expires_in)
 if(!yt&&!(ttl>0&&Number.isFinite(ttl)))throw Error()
 short.delete(p.id)
 save(rows.map(a=>a===row?{...a,uid:String(profile.user_id),expires:ttl?Date.now()+ttl*1000:0,publish:profile.publish===true,...(profile.name?{name:profile.name}:{}),credential:seal(yt||tt?tokens.refresh_token:tokens.access_token)}:a))
 return send(200,true)
 }catch(e){
 // Só o código curto do motivo, nunca código de acesso ou token.
 const why=v=>String(v||'').replace(/[^\w ]/g,'').slice(0,60)
 console.error('autorizacao recusada',p.net,'rede='+why(x.error),'codigo='+!!x.code,'motivo='+why(e?.reason||e?.name))
 return send(400,'Autorização cancelada ou não confirmada pela rede.')}finally{pending.delete(x.state)}
 }
 if(!row)return send(404,'Perfil não encontrado.')
 if(x.action==='disconnect'){
 for(const [k,p] of pending)if(p.id===row.id)pending.delete(k)
 const {id,brand,net,handle}=row;short.delete(id);save(rows.map(a=>a===row?{id,brand,net,handle}:a));return send(200,true)
 }
 if(x.action!=='begin'||!apis[row.net])return send(409,'Integração ainda não configurada.')
 for(const [k,p] of pending)if(p.id===row.id)pending.delete(k)
 const sid=session||randomBytes(32).toString('hex')
 res.setHeader('Set-Cookie','grsid='+sid+'; HttpOnly; SameSite=Lax; Path=/accounts; Max-Age=900'+(https?'; Secure':''))
 const {url}=await apis[row.net].beginOAuth(sid)
 pending.set(new URL(url).searchParams.get('state'),{session:sid,handle:row.handle,net:row.net,id:row.id,expiresAt:Date.now()+600000})
 return send(200,url)
 }
 // Números dos anúncios: guarda por 5 minutos para não repetir consultas à Meta.
 const seen=new Map()
 async function report(id,period){
 const row=rows.find(a=>a.id===id&&a.net==='Meta Ads')
 if(!meta||!row||!periods.includes(period))throw Error('Conta de anúncios não encontrada.')
 const {token}=credential(id),k=id+period+row.expires,old=seen.get(k)
 if(old&&old.at>Date.now()-300000)return old.wait
 const now={at:Date.now(),wait:meta.report(token,row.handle,period)}
 seen.set(k,now)
 try{return await now.wait}catch(e){
 seen.delete(k)
 if(e.expired){save(rows.map(a=>a.id===id?{...a,expires:1}:a));throw Error('A autorização da Meta expirou. Conecte a conta de novo.')}
 throw e
 }
 }
 return {list,action,credential,access,report,ready:{'Meta Ads':!!meta,Instagram:!!api,YouTube:!!google,LinkedIn:!!linkedin,TikTok:!!tiktok}}
}
