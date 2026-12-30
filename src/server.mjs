import {accounts} from './accounts.mjs'
import {publisher} from './publish.mjs'
import {schedule,brasilia} from './schedule.mjs'
import http from 'node:http'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'
import {base} from './config.mjs'
import {login} from './login.mjs'
import * as example from './demo.mjs'
import {pipeline} from 'node:stream/promises'
import {Transform} from 'node:stream'
process.umask(0o077)
const env=process.env,demo=env.DEMO==='1',root=demo?example.folder():env.STATE_DIRECTORY||'dados'
const site=base(),host=new URL(site).host,secure=site.startsWith('https:'),pub=fileURLToPath(new URL('../public/',import.meta.url))
fs.mkdirSync(root,{recursive:true,mode:0o700})
const path=root+'/posts.json',nets=['Instagram','Facebook','YouTube','TikTok','LinkedIn']
let posts=fs.existsSync(path)?JSON.parse(fs.readFileSync(path)):[]
// Marcas do .env, mais as que já têm conteúdo ou perfil: tirar uma do .env não esconde o que existe.
const known=fs.existsSync(root+'/accounts.json')?JSON.parse(fs.readFileSync(root+'/accounts.json')).map(a=>a.brand):[]
const brands=[...new Set([...(demo?example.brands:(env.MARCAS||'Minha marca').split(',').map(s=>s.trim()).filter(Boolean)),...known,...posts.map(p=>p.brand)])]
const profiles=demo?example.profiles(accounts(root,brands,nets)):accounts(root,brands,nets)
const auth=demo?null:login({root,secure})
// Pasta pública só enquanto a Meta busca o vídeo. Nome aleatório de 128 bits.
const shareDir=env.SHARE_DIR||(secure?root+'/envio':''),shareBase=env.SHARE_BASE||(secure?site+'/envio/':'')
if(shareDir)fs.mkdirSync(shareDir,{recursive:true})
function save(list){fs.writeFileSync(path+'.tmp',JSON.stringify(list));fs.renameSync(path+'.tmp',path);posts=list}
if(!fs.existsSync(path))save(posts)
const cut=k=>k.split(':')
const sender=(demo?example.publisher:publisher)({root,version:env.IG_API_VERSION,liVersion:env.LI_VERSION,shareDir,shareBase,credential:profiles.credential,access:profiles.access,onDone(key){
 const [pid,aid]=cut(key),a=profiles.list().find(a=>a.id===aid)
 save(posts.map(p=>p.id===pid?{...p,history:[{at:new Date(),label:'Publicado no '+(a?a.net+' @'+a.handle:'perfil removido')},...p.history]}:p))
}})
// Motivo que impede publicar o conteúdo no perfil. Vazio quando está tudo certo.
function blocked(p,a){
 if(!a||!['Instagram','YouTube','LinkedIn','TikTok'].includes(a.net)||!p.targets?.includes(a.id)||a.brand!==p.brand)return 'Este conteúdo não está vinculado a esse perfil.'
 if(!a.connected||!a.publish)return 'Autorize a publicação do '+a.net+' @'+a.handle+' em Contas.'
 if(a.net==='YouTube'&&(p.title.length>100||/[<>]/.test(p.title+p.caption)))return 'No YouTube, o título vai até 100 caracteres e o texto não pode ter < ou >.'
 return ''
}
function launch(p,a){
 return sender.start(p.id+':'+a.id,{account:a.id,net:a.net,handle:a.handle,title:p.title,caption:p.caption,file:root+'/'+p.media+'.mp4'})
}
schedule({posts:()=>posts,accounts:profiles.list,sends:sender.list,blocked,launch})
function file(req,res,f,type){
 const n=fs.statSync(f).size,m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
 let a=m?+m[1]:0,b=m&&m[2]?Math.min(n-1,+m[2]):n-1
 if(a>b){res.writeHead(416);return res.end()}
 if(m)res.setHeader('Content-Range','bytes '+a+'-'+b+'/'+n)
 res.writeHead(m?206:200,{'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':b-a+1})
 let s=fs.createReadStream(f,{start:a,end:b});res.on('close',()=>s.destroy());s.on('error',()=>res.destroy());s.pipe(res)
}
const server=http.createServer(async(req,res)=>{
 const u=/^\/callback(\?|$)/.test(req.url)?'/finish':req.url,send=(status,x)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(x))}
 if(u==='/finish')res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'; object-src 'none'")
 try{
 if(req.headers.host==='localhost:'+new URL(site).port&&req.method==='GET'){res.writeHead(302,{Location:site+'/'});return res.end()}
 if(req.headers.host!==host||(!['/','/finish'].includes(u)&&req.headers['sec-fetch-site']==='cross-site'))return send(403,'Acesso privado')
 const inside=!auth||auth.ok(req),get=req.method==='GET'||req.method==='HEAD'
 if(get){
 const shared=/^\/envio\/([a-f0-9]{32}\.(mp4|jpg))$/.exec(u)
 if(shared&&shareDir&&fs.existsSync(shareDir+'/'+shared[1])){res.setHeader('X-Robots-Tag','noindex');return file(req,res,shareDir+'/'+shared[1],shared[2]==='mp4'?'video/mp4':'image/jpeg')}
 if(u==='/entrar')return send(200,{first:!!auth?.first()})
 if(u==='/'&&!inside)return file(req,res,pub+'login.html','text/html; charset=utf-8')
 if(['/app.js','/style.css','/login.js','/finish.js'].includes(u))return file(req,res,pub+u.slice(1),u.endsWith('js')?'text/javascript; charset=utf-8':'text/css')
 if(u==='/finish')return file(req,res,pub+'finish.html','text/html; charset=utf-8')
 if(u==='/')return file(req,res,pub+'index.html','text/html; charset=utf-8')
 if(!inside)return send(401,'Entre no painel de novo.')
 if(u==='/api')return send(200,{demo,posts,brands,nets,accounts:profiles.list().filter(a=>a.net!=='Meta Ads'),ads:profiles.list().filter(a=>a.net==='Meta Ads'),sends:sender.list(),ready:profiles.ready})
 const q=/^\/ads\?id=([a-f0-9-]{36})&period=(\w+)$/.exec(u)
 if(q)try{return send(200,await profiles.report(q[1],q[2]))}catch(e){return send(409,e.message)}
 const m=/^\/media\/([a-f0-9-]{36})\.mp4$/.exec(u)
 if(m&&posts.some(p=>p.media===m[1]))return file(req,res,root+'/'+m[1]+'.mp4','video/mp4')
 return send(404,'Arquivo indisponível')
 }
 if(req.method!=='POST'||req.headers.origin!==site||req.headers['x-gr']!=='1')return send(403,'Origem inválida')
 if(!inside&&u!=='/entrar')return send(401,'Entre no painel de novo.')
 if(u==='/upload'){
 const id=randomUUID(),f=root+'/'+id+'.mp4',len=Number(req.headers['content-length'])
 if(!(len>12&&len<=300*1024**2))return send(400,'Envie um MP4 de até 300 MB.')
 let n=0
 try{await pipeline(req,new Transform({transform(c,e,cb){n+=c.length;cb(n>len?Error():null,c)}}),fs.createWriteStream(f,{flags:'wx'}))
 const b=Buffer.alloc(12),fd=fs.openSync(f,'r');fs.readSync(fd,b,0,12,0);fs.closeSync(fd)
 if(b.toString('ascii',4,8)!=='ftyp'||n!==len)throw Error()
 return send(200,id)}catch{fs.rmSync(f,{force:true});return send(400,'MP4 inválido')}
 }
 if(!['/api','/accounts','/publish','/entrar','/sair'].includes(u)||!auth&&['/entrar','/sair'].includes(u))return send(404,'Rota inválida')
 let buf=[],size=0;for await(const c of req){buf.push(c);size+=c.length;if(size>40000)return send(400,'Texto muito longo')}
 if(u==='/sair')return send(...auth.leave(req,res))
 const x=JSON.parse(Buffer.concat(buf))
 if(u==='/entrar')return send(...await auth.enter(req,res,x))
 const old=posts.find(p=>p.id===x.id)
 if(u==='/accounts')return await profiles.action(x,req,res,send)
 if(u==='/publish'){
 if(!old||x.rev!==old.rev)return send(409,'Alterado em outra aba. Recarregue o painel.')
 const a=profiles.list().find(a=>a.id===x.account)
 if(!old.approved||!old.media)return send(400,'Aprove o conteúdo antes de publicar.')
 const why=blocked(old,a);if(why)return send(409,why)
 if(!launch(old,a))return send(409,'Este conteúdo já foi publicado ou está em envio.')
 return send(202,true)
 }
 if(x.id&&(!old||x.rev!==old.rev))return send(409,'Alterado em outra aba. Recarregue o painel.')
 const valid=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n
 if(!valid(x.title,120)||!valid(x.caption,2200)||!brands.includes(x.brand)||!Array.isArray(x.nets)||!x.nets.length||!x.nets.every(s=>nets.includes(s))||(x.when&&(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x.when)||!Number.isFinite(Date.parse(x.when)))))return send(400,'Confira título, legenda, data e redes.')
 const media=x.media||''
 if(media&&media!==old?.media&&(!/^[a-f0-9-]{36}$/.test(media)||!fs.existsSync(root+'/'+media+'.mp4')))return send(400,'Confira o vídeo.')
 if(x.approved&&!media)return send(400,'Adicione o vídeo antes de aprovar.')
 const targets=x.targets??[]
 if(!Array.isArray(targets)||targets.some(id=>!profiles.list().some(a=>a.id===id&&a.brand===x.brand&&x.nets.includes(a.net))))return send(400,'Conta incompatível com a marca ou rede.')
 const auto=x.auto===true
 const p={auto,targets:[...new Set(targets)],id:old?.id||randomUUID(),rev:(old?.rev||0)+1,title:x.title.trim(),brand:x.brand,caption:x.caption.trim(),nets:[...new Set(x.nets)],when:x.when||'',approved:x.approved===true,media,history:[{at:new Date(),label:x.approved?'Conteúdo aprovado':'Rascunho salvo'},...(old?.history||[])]}
 if(auto){
 const all=profiles.list(),why=!p.approved?'Aprove o conteúdo para programar.':!p.targets.length?'Escolha os perfis de destino.':!p.when||brasilia(p.when)<=Date.now()?'Escolha uma data futura.':p.targets.map(id=>blocked(p,all.find(a=>a.id===id))).find(Boolean)
 if(why)return send(400,why)
 p.history[0].label='Envio programado para '+p.when.slice(0,10).split('-').reverse().join('/')+' às '+p.when.slice(11)
 }
 save([p,...posts.filter(q=>q.id!==p.id)]);send(200,p)
 }catch(e){if(!res.headersSent)send(400,'Não foi possível concluir. Confira os dados.')}
})
server.requestTimeout=900000
server.listen(Number(env.PORT||8791),demo?'127.0.0.1':env.HOST||'127.0.0.1',()=>console.log('GRConnect'+(demo?' (demonstração)':'')+' pronto. Abra '+site))
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'A porta '+(env.PORT||8791)+' já está em uso. Escolha outra em PORT, no arquivo .env.':e.message);process.exit(1)})
