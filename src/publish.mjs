import fs from 'node:fs'
import {sendYouTube} from './youtube.mjs'
import {sendLinkedIn} from './linkedin.mjs'
import {sendTikTok} from './tiktok.mjs'
import {randomBytes} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
// Estados: preparing > processing > publish_uncertain > published. failed só ocorre antes do pedido de publicação.
// inbox (só TikTok): o vídeo chegou no app e falta a pessoa publicar. Nunca reenvia, só consulta.
// publish_uncertain é gravado em disco ANTES do pedido final e nunca volta a enviar: só consulta.
export function publisher({root,version,liVersion,credential,access,onDone=()=>{},transport=fetch,sleep=wait,checks=20,attempts=3,shareDir,shareBase}){
 const path=root+'/publishes.json',running=new Set()
 let ops=fs.existsSync(path)?JSON.parse(fs.readFileSync(path)):{}
 function put(key,patch){
  const next={...ops,[key]:{...ops[key],...patch,at:new Date().toISOString()}}
  const fd=fs.openSync(path+'.tmp','w',0o600)
  try{fs.writeSync(fd,JSON.stringify(next));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  fs.renameSync(path+'.tmp',path);ops=next
 }
 if(shareDir)try{for(const f of fs.readdirSync(shareDir))if(/^[a-f0-9]{32}\.(mp4|jpg)$/.test(f))fs.rmSync(shareDir+'/'+f)}catch{}
 for(const k in ops)if(['preparing','processing'].includes(ops[k].state))put(k,{state:'failed',error:'Envio interrompido antes de publicar.'})
 async function call(url,token,options={},timeout=30000){
  let r,d
  try{r=await transport(url,{...options,redirect:'error',signal:AbortSignal.timeout(timeout),headers:{authorization:'Bearer '+token,...options.headers}});d=await r.json()}
  catch{throw Error('Sem resposta válida da Meta.')}
  if(!r.ok||d.error||d.success===false){
   const e=d.error||{},m=String(e.error_user_msg||e.message||d.debug_info?.message||'').replaceAll(token,'***').slice(0,240)
   throw Error('Meta recusou'+(e.code?' ('+e.code+(e.error_subcode?'/'+e.error_subcode:'')+')':'')+': '+(m||'sem detalhes'))
  }
  return d
 }
 const graph='https://graph.facebook.com/'+version+'/'
 const num=x=>{if(!/^\d+$/.test(String(x)))throw Error('Resposta inesperada da Meta.');return String(x)}
 const form=o=>({method:'POST',body:new URLSearchParams(o)})
 async function link(key,token){
  try{const d=await call(graph+num(ops[key].mediaId)+'?fields=permalink',token);if(/^https:\/\/www\.instagram\.com\//.test(d.permalink))put(key,{permalink:d.permalink})}catch{}
 }
 async function work(key,job){
  if(job.net==='YouTube')return sendYouTube({get:()=>ops[key],put:x=>put(key,x),done:()=>onDone(key),job,access,transport})
  if(job.net==='LinkedIn')return sendLinkedIn({get:()=>ops[key],put:x=>put(key,x),done:()=>onDone(key),job,credential,version:liVersion,transport,sleep})
  if(job.net==='TikTok')return sendTikTok({get:()=>ops[key],put:x=>put(key,x),done:()=>onDone(key),job,access,transport,sleep})
  const {account,caption,file,cover}=job
  const {token,uid}=credential(account)
  if(ops[key]?.state==='publish_uncertain'){
   const d=await call(graph+num(ops[key].container)+'?fields=status_code',token)
   if(d.status_code==='PUBLISHED'){put(key,{state:'published',error:''});onDone(key)}
   return
  }
  const shared=[],clean=()=>{for(const f of shared)fs.rmSync(f,{force:true})}
  // Nome aleatório de 128 bits, público só enquanto a Meta busca o arquivo.
  const share=(f,ext)=>{
   if(!shareDir||!shareBase)throw Error('Endereço de envio não configurado.')
   const name=randomBytes(16).toString('hex')+ext,to=shareDir+'/'+name
   shared.push(to);fs.copyFileSync(f,to,fs.constants.COPYFILE_EXCL);fs.chmodSync(to,0o644);return shareBase+name
  }
  try{
   put(key,{state:'preparing',error:'',container:'',mediaId:'',permalink:''})
   await call(graph+num(uid)+'/content_publishing_limit?fields=quota_usage',token)
   const video=share(file,'.mp4'),image=cover?share(cover,'.jpg'):''
   let status
   // Contêiner não publicado é inofensivo: se a Meta falhar no processamento, cria outro.
   for(let n=0;n<attempts&&status!=='FINISHED';n++){
    status=''
    const c=await call(graph+uid+'/media',token,form({media_type:'REELS',video_url:video,caption,share_to_feed:'true',...(image?{cover_url:image}:{})}))
    put(key,{state:'processing',container:num(c.id)})
    for(let i=0;i<checks;i++){
     await sleep(15000)
     try{status=(await call(graph+c.id+'?fields=status_code',token)).status_code}catch{continue}
     if(status!=='IN_PROGRESS')break
    }
   }
   if(status!=='FINISHED')throw Error('O vídeo não ficou pronto na Meta ('+(status||'sem status')+').')
  }catch(e){put(key,{state:'failed',error:e.message});return}finally{clean()}
  put(key,{state:'publish_uncertain'})
  try{const d=await call(graph+uid+'/media_publish',token,form({creation_id:ops[key].container}),60000);put(key,{state:'published',mediaId:num(d.id)})}
  catch(e){put(key,{error:e.message});return}
  onDone(key);await link(key,token)
 }
 return {
  list:()=>Object.entries(ops).map(([key,{state,permalink,error,at}])=>({key,state,permalink,error,at,busy:running.has(key)})),
  start(key,job){
   if(running.has(key)||ops[key]?.state==='published')return null
   running.add(key)
   return work(key,job).catch(e=>{try{put(key,{error:e.message,...(ops[key]?.state?{}:{state:'failed'})})}catch{}}).finally(()=>running.delete(key))
  }
 }
}
