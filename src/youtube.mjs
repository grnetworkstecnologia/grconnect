import fs from 'node:fs'
// Envio retomável do YouTube. O vídeo só passa a existir quando a última parte chega.
// Por isso publish_uncertain é gravado ANTES da última parte, e depois só se consulta ou retoma a MESMA sessão.
const PART=8*1024**2
export async function sendYouTube({get,put,done,job,access,transport}){
 const size=fs.statSync(job.file).size
 const safe=(m,token)=>String(m).replaceAll(token,'***').slice(0,240)
 async function call(url,token,options,timeout=300000){
  let r;try{r=await transport(url,{...options,redirect:'manual',signal:AbortSignal.timeout(timeout),headers:{authorization:'Bearer '+token,...options.headers}})}catch{throw Error('Sem resposta do YouTube.')}
  if(r.ok||r.status===308)return r
  let e={};try{e=(await r.json()).error||{}}catch{}
  throw Object.assign(Error('YouTube recusou ('+(e.errors?.[0]?.reason||r.status)+'): '+(safe(e.message||'sem detalhes',token))),{status:r.status})
 }
 const session=s=>{const u=new URL(s);if(u.protocol!=='https:'||!u.hostname.endsWith('.googleapis.com'))throw Error('Resposta inesperada do YouTube.');return u.href}
 const next=r=>{const m=/^bytes=0-(\d+)$/.exec(r.headers.get('range')||'');return m?+m[1]+1:0}
 async function finish(r){
  const d=await r.json()
  if(!/^[\w-]{11}$/.test(d.id))throw Error('Resposta inesperada do YouTube.')
  const p=d.status?.privacyStatus
  put({state:'published',mediaId:d.id,session:'',permalink:'https://www.youtube.com/watch?v='+d.id,error:p&&p!=='public'?'O YouTube deixou o vídeo como '+({private:'privado',unlisted:'não listado'}[p]||p)+'.':''});done()
 }
 async function push(url,token,from){
  const fd=fs.openSync(job.file,'r')
  try{
   for(let stuck=0;stuck<3;){
    const b=Buffer.alloc(Math.min(PART,size-from));fs.readSync(fd,b,0,b.length,from)
    const last=from+b.length===size
    if(last&&get().state!=='publish_uncertain')put({state:'publish_uncertain'})
    const r=await call(url,token,{method:'PUT',body:b,headers:{'content-range':'bytes '+from+'-'+(from+b.length-1)+'/'+size}})
    if(r.status!==308)return await finish(r)
    const n=next(r);if(n<=from||n>=size)stuck++
    if(n>=size)throw Error('O YouTube ainda não confirmou o vídeo.')
    from=n
   }
   throw Error('O envio não avançou.')
  }finally{fs.closeSync(fd)}
 }
 const token=await access(job.account)
 if(get()?.state==='publish_uncertain'){
  const url=session(get().session),r=await call(url,token,{method:'PUT',headers:{'content-range':'bytes */'+size}},30000)
  if(r.status!==308)return await finish(r)
  return await push(url,token,next(r))
 }
 try{
  put({state:'preparing',error:'',mediaId:'',permalink:'',session:''})
  const r=await call('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',token,{method:'POST',headers:{'content-type':'application/json; charset=UTF-8','x-upload-content-type':'video/mp4','x-upload-content-length':String(size)},body:JSON.stringify({snippet:{title:job.title,description:job.caption,categoryId:'27',defaultLanguage:'pt-BR'},status:{privacyStatus:'public',selfDeclaredMadeForKids:false}})},30000)
  const url=session(r.headers.get('location'))
  put({state:'processing',session:url})
  await push(url,token,0)
 }catch(e){
  // Recusa explícita (400, 401, 403) significa que o vídeo não foi criado. Qualquer outra dúvida continua incerta.
  if(get().state==='publish_uncertain'&&![400,401,403].includes(e.status))throw e
  put({state:'failed',error:e.message,session:''})
 }
}
