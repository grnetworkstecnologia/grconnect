import {randomBytes} from 'node:crypto'
import fs from 'node:fs'
// LinkedIn pessoal: Sign In (OpenID) para identificar e Share on LinkedIn para publicar no próprio perfil.
const scopes=['openid','profile','w_member_social'],api='https://api.linkedin.com/'
export class LinkedIn{
 constructor({clientId,clientSecret,redirectUri,fetch:request=fetch}){
  if(!/^\w{8,40}$/.test(clientId)||!clientSecret||new URL(redirectUri).protocol!=='https:')throw Error('Configuração incompleta')
  async function call(url,options={}){
   const r=await request(url,{...options,redirect:'error',signal:AbortSignal.timeout(15000)}),d=await r.json()
   if(!r.ok||d.error)throw Error('LinkedIn recusou.')
   return d
  }
  this.beginOAuth=()=>({url:'https://www.linkedin.com/oauth/v2/authorization?'+new URLSearchParams({response_type:'code',client_id:clientId,redirect_uri:redirectUri,scope:scopes.join(' '),state:randomBytes(32).toString('hex')})})
  this.completeOAuth=async({code,error})=>{
   if(error||typeof code!=='string'||!code)throw Error()
   const t=await call('https://www.linkedin.com/oauth/v2/accessToken',{method:'POST',body:new URLSearchParams({grant_type:'authorization_code',code,client_id:clientId,client_secret:clientSecret,redirect_uri:redirectUri})})
   if(!t.access_token)throw Error()
   return t
  }
  // O LinkedIn não informa o endereço do perfil: guarda o nome para o dono conferir no painel.
  this.profile=async(access,handle,t)=>{
   const d=await call(api+'v2/userinfo',{headers:{authorization:'Bearer '+access}})
   if(!/^[\w-]+$/.test(d.sub||''))return {reason:'O LinkedIn não identificou o perfil.'}
   return {username:handle,user_id:d.sub,name:String(d.name||'').slice(0,100),publish:String(t.scope||'').split(/[\s,]+/).includes('w_member_social')}
  }
 }
}
// Formato de texto do LinkedIn: escapa os caracteres reservados e mantém as hashtags clicáveis.
export const little=s=>s.split(/(#[\p{L}\p{N}]+)/u).map((x,i)=>i%2?'{hashtag|\\#|'+x.slice(1)+'}':x.replace(/[|{}@[\]()<>#\\*_~]/g,'\\$&')).join('')
export async function sendLinkedIn({get,put,done,job,credential,version,transport,sleep,checks=60}){
 // O LinkedIn não deixa consultar os posts do perfil. Na dúvida, nunca reenvia.
 if(get()?.state==='publish_uncertain')return put({error:'O LinkedIn não permite conferir por aqui. Olhe o seu perfil antes de criar outro envio.'})
 const {token,uid}=credential(job.account),owner='urn:li:person:'+uid
 async function call(url,options={},timeout=30000){
  let r;try{r=await transport(url,{...options,redirect:'error',signal:AbortSignal.timeout(timeout)})}catch{throw Error('Sem resposta do LinkedIn.')}
  if(r.ok)return r
  let e={};try{e=await r.json()}catch{}
  throw Object.assign(Error('LinkedIn recusou ('+r.status+'): '+String(e.message||'sem detalhes').replaceAll(token,'***').slice(0,240)),{status:r.status})
 }
 const rest=(path,body,timeout)=>call(api+'rest/'+path,{method:body?'POST':'GET',headers:{authorization:'Bearer '+token,'linkedin-version':version,'x-restli-protocol-version':'2.0.0',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})},timeout)
 let video
 try{
  put({state:'preparing',error:'',mediaId:'',permalink:''})
  const size=fs.statSync(job.file).size
  const {value:v}=await (await rest('videos?action=initializeUpload',{initializeUploadRequest:{owner,fileSizeBytes:size,uploadCaptions:false,uploadThumbnail:false}})).json()
  if(!/^urn:li:video:[\w-]+$/.test(v?.video)||!v.uploadInstructions?.length)throw Error('Resposta inesperada do LinkedIn.')
  video=v.video;put({state:'processing'})
  const parts=[],fd=fs.openSync(job.file,'r')
  try{for(const {firstByte,lastByte,uploadUrl} of v.uploadInstructions){
   const u=new URL(uploadUrl),n=lastByte-firstByte+1
   if(u.protocol!=='https:'||!u.hostname.endsWith('.linkedin.com')||!(firstByte>=0&&n>0&&n<=16*1024**2&&lastByte<size))throw Error('Resposta inesperada do LinkedIn.')
   const b=Buffer.alloc(n);fs.readSync(fd,b,0,n,firstByte)
   const tag=(await call(u.href,{method:'PUT',body:b,headers:{'content-type':'application/octet-stream'}},300000)).headers.get('etag')
   if(!tag)throw Error('O LinkedIn não confirmou o envio do vídeo.')
   parts.push(tag.replace(/^"|"$/g,''))
  }}finally{fs.closeSync(fd)}
  await rest('videos?action=finalizeUpload',{finalizeUploadRequest:{video,uploadToken:v.uploadToken||'',uploadedPartIds:parts}})
  let s={}
  for(let i=0;i<checks;i++){
   await sleep(10000)
   try{s=await (await rest('videos/'+encodeURIComponent(video))).json()}catch{continue}
   if(['AVAILABLE','PROCESSING_FAILED'].includes(s.status))break
  }
  if(s.status!=='AVAILABLE')throw Error('O vídeo não ficou pronto no LinkedIn ('+(s.status||'sem status')+').')
 }catch(e){return put({state:'failed',error:e.message})}
 put({state:'publish_uncertain'})
 let id
 try{
  id=(await rest('posts',{author:owner,commentary:little(job.caption),visibility:'PUBLIC',distribution:{feedDistribution:'MAIN_FEED',targetEntities:[],thirdPartyDistributionChannels:[]},content:{media:{title:job.title,id:video}},lifecycleState:'PUBLISHED',isReshareDisabledByAuthor:false},60000)).headers.get('x-restli-id')||''
 }catch(e){return put(e.status>=400&&e.status<500&&e.status!==408?{state:'failed',error:e.message}:{error:e.message})}
 put({state:'published',mediaId:id,error:'',permalink:/^urn:li:(share|ugcPost):\d+$/.test(id)?'https://www.linkedin.com/feed/update/'+id+'/':''});done()
}
