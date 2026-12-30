import {randomBytes} from 'node:crypto'
import fs from 'node:fs'
// TikTok oficial, sem intermediário. O vídeo chega na caixa de entrada do app do TikTok e a pessoa publica por lá.
const scopes=['user.info.basic','user.info.profile','video.upload'],api='https://open.tiktokapis.com/v2/'
export class TikTok{
 constructor({clientKey,clientSecret,redirectUri,fetch:request=fetch}){
  if(!/^\w{8,60}$/.test(clientKey)||!clientSecret||new URL(redirectUri).protocol!=='https:')throw Error('Configuração incompleta')
  async function call(url,options={}){
   const r=await request(url,{...options,redirect:'error',signal:AbortSignal.timeout(15000)}),d=await r.json(),code=typeof d.error==='string'?d.error:d.error?.code
   if(!r.ok||code&&code!=='ok')throw Object.assign(Error('TikTok recusou.'),{reason:code||''})
   return d
  }
  // O TikTok recusa (invalid_request) o tipo com ";charset=UTF-8" que o fetch coloca sozinho.
  const token=x=>call(api+'oauth/token/',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_key:clientKey,client_secret:clientSecret,...x})})
  this.beginOAuth=()=>({url:'https://www.tiktok.com/v2/auth/authorize/?'+new URLSearchParams({client_key:clientKey,response_type:'code',scope:scopes.join(','),redirect_uri:redirectUri,state:randomBytes(32).toString('hex'),disable_auto_auth:'1'})})
  this.completeOAuth=async({code,error})=>{
   if(error||typeof code!=='string'||!code)throw Error()
   const t=await token({code,grant_type:'authorization_code',redirect_uri:redirectUri})
   if(!t.access_token||!t.refresh_token)throw Error()
   return t
  }
  this.profile=async(access,handle,t)=>{
   const granted=String(t.scope||'').split(',')
   if(!granted.includes(scopes[1])||!granted.includes(scopes[2]))return {reason:'Marque todas as permissões na tela do TikTok.'}
   const u=(await call(api+'user/info/?fields=open_id,username,display_name',{headers:{authorization:'Bearer '+access}})).data?.user||{}
   if(String(u.username||'').toLowerCase()!==handle.toLowerCase())return {reason:'O TikTok retornou a conta @'+String(u.username||'?').slice(0,80)+', mas não @'+handle+'. Entre na conta certa e conecte de novo.'}
   return {username:u.username,user_id:u.open_id,name:String(u.display_name||'').slice(0,100),publish:true}
  }
  // Cada renovação troca também o acesso permanente: quem chama precisa salvar o novo.
  this.renew=async refresh=>{
   const t=await token({refresh_token:refresh,grant_type:'refresh_token'})
   if(!t.access_token||!t.refresh_token)throw Error()
   return t
  }
 }
}
const reasons={spam_risk_too_many_pending_share:'Já há 5 vídeos esperando no app do TikTok. Publique ou descarte algum.',scope_not_authorized:'O TikTok ainda não liberou o envio de vídeos para este aplicativo.',access_token_invalid:'A autorização do TikTok não é mais válida. Conecte de novo em Contas.'}
const CHUNK=32e6
export async function sendTikTok({get,put,done,job,access,transport,sleep,checks=60}){
 const token=await access(job.account)
 async function call(path,body){
  let r;try{r=await transport(api+'post/publish/'+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),headers:{authorization:'Bearer '+token,'content-type':'application/json; charset=UTF-8'},body:JSON.stringify(body)})}catch{throw Error('Sem resposta do TikTok.')}
  let d={};try{d=await r.json()}catch{}
  const code=d.error?.code
  if(r.ok&&code==='ok')return d.data||{}
  throw Error(reasons[code]||'TikTok recusou ('+(code||r.status)+'): '+String(d.error?.message||'sem detalhes').replaceAll(token,'***').slice(0,240))
 }
 // Só consulta o MESMO envio. Nunca cria outro.
 async function follow(n){
  const inbox=get().state==='inbox'
  for(let i=0;i<n;i++){
   if(i)await sleep(10000)
   let s;try{s=await call('status/fetch/',{publish_id:get().session})}catch(e){if(n===1)throw e;continue}
   if(s.status==='PUBLISH_COMPLETE'){
    put({state:'published',error:'',permalink:'https://www.tiktok.com/@'+job.handle});return done()
   }
   if(s.status==='FAILED')return put(inbox?{error:'O TikTok informou que o vídeo não foi publicado ('+String(s.fail_reason||'sem motivo').slice(0,80)+').'}:{state:'failed',error:'O TikTok não aceitou o vídeo ('+String(s.fail_reason||'sem motivo').slice(0,80)+').'})
   if(s.status==='SEND_TO_USER_INBOX')return put({state:'inbox',error:''})
  }
  put({error:'O TikTok ainda está processando.'})
 }
 if(['publish_uncertain','inbox'].includes(get()?.state))return follow(1)
 try{
  put({state:'preparing',error:'',mediaId:'',permalink:'',session:''})
  const size=fs.statSync(job.file).size,count=size>64e6?Math.floor(size/CHUNK):1,chunk=count>1?CHUNK:size
  const v=await call('inbox/video/init/',{source_info:{source:'FILE_UPLOAD',video_size:size,chunk_size:chunk,total_chunk_count:count}}),u=new URL(v.upload_url)
  if(!v.publish_id||u.protocol!=='https:'||!u.hostname.endsWith('.tiktokapis.com'))throw Error('Resposta inesperada do TikTok.')
  put({state:'processing',session:v.publish_id})
  const fd=fs.openSync(job.file,'r')
  try{for(let i=0;i<count;i++){
   const from=i*chunk,last=i===count-1,b=Buffer.alloc(last?size-from:chunk);fs.readSync(fd,b,0,b.length,from)
   // Depois da última parte o vídeo pode já ter chegado: grava antes e, na dúvida, só consulta.
   if(last)put({state:'publish_uncertain'})
   let r;try{r=await transport(u.href,{method:'PUT',body:b,redirect:'error',signal:AbortSignal.timeout(600000),headers:{'content-type':'video/mp4','content-range':'bytes '+from+'-'+(from+b.length-1)+'/'+size}})}catch{if(last)break;throw Error('O envio do vídeo foi interrompido.')}
   if(!r.ok&&!(last&&r.status>=500))throw Error('O envio do vídeo foi recusado ('+r.status+').')
  }}finally{fs.closeSync(fd)}
 }catch(e){return put({state:'failed',error:e.message})}
 await follow(checks)
}
