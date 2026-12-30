import {spawn} from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import assert from 'node:assert/strict'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {login} from '../src/login.mjs'
const entry=fileURLToPath(new URL('../src/server.mjs',import.meta.url))
// Servidor real, em porta e pasta temporárias.
async function start(t,extra={}){
 const root=fs.mkdtempSync(os.tmpdir()+'/gr server-'),port=20000+Math.floor(Math.random()*20000),site=extra.BASE_URL||'http://127.0.0.1:'+port
 const env={PATH:process.env.PATH,TMPDIR:os.tmpdir(),PORT:String(port),STATE_DIRECTORY:root,MARCAS:'Marca A, Marca B',...extra}
 const s={root,port,site,out:'',cookie:''}
 const boot=()=>new Promise((ok,no)=>{
  s.out='';const p=s.p=spawn(process.execPath,[entry],{env,cwd:os.tmpdir()})
  p.stdout.on('data',d=>{s.out+=d;if(s.out.includes('pronto'))ok()});p.stderr.on('data',d=>s.out+=d);p.on('exit',()=>no(Error(s.out)))
 })
 s.stop=()=>new Promise(r=>{s.p.on('exit',r);s.p.kill()});s.boot=boot
 t.after(async()=>{if(s.p.exitCode===null&&!s.p.killed)await s.stop();fs.rmSync(root,{recursive:true,force:true})})
 await boot()
 // http puro, porque o fetch não deixa escolher Host e Origin.
 s.req=(method,path,body,headers={})=>new Promise((ok,no)=>{
  const data=Buffer.isBuffer(body)?body:body===undefined?null:Buffer.from(JSON.stringify(body))
  const r=http.request({host:'127.0.0.1',port,method,path,headers:{Host:new URL(site).host,Origin:site,'X-GR':'1',Cookie:s.cookie,...(data?{'Content-Length':data.length}:{}),...headers}},res=>{
   const b=[];res.on('data',c=>b.push(c)).on('end',()=>{const raw=Buffer.concat(b);let json;try{json=JSON.parse(raw)}catch{};ok({status:res.statusCode,headers:res.headers,raw,json})})
  });r.on('error',no);r.end(data)
 })
 s.enter=async(password='senha de teste 1')=>{
  const r=await s.req('POST','/entrar',{password,code:/senha: (\d{8})/.exec(s.out)?.[1]})
  if(r.status===200)s.cookie=r.headers['set-cookie'][0].split(';')[0]
  return r
 }
 return s
}
const mp4=Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from('ftypmp42'),Buffer.alloc(500,7)])
test('sem login nada sai nem entra; senha exige o código do terminal',async t=>{
 const s=await start(t)
 for(const p of ['/api','/ads?id='+'a'.repeat(36)+'&period=today','/media/'+'a'.repeat(36)+'.mp4'])assert.equal((await s.req('GET',p)).status,401)
 for(const p of ['/api','/accounts','/publish','/upload','/sair'])assert.equal((await s.req('POST',p,{})).status,401)
 assert.match((await s.req('GET','/')).raw.toString(),/login\.js/)
 assert.equal((await s.req('POST','/entrar',{password:'senha de teste 1',code:'errado'})).status,403)
 assert.equal((await s.enter('curta')).status,400)
 const r=await s.enter();assert.equal(r.status,200);assert.match(r.headers['set-cookie'][0],/HttpOnly; SameSite=Lax/)
 assert.match((await s.req('GET','/')).raw.toString(),/app\.js/)
 const a=await s.req('GET','/api');assert.deepEqual(a.json.brands,['Marca A','Marca B']);assert.deepEqual(a.json.posts,[]);assert.deepEqual(a.json.accounts,[])
 const disk=fs.readFileSync(s.root+'/login.json','utf8');assert(!disk.includes('senha de teste')&&!disk.includes(s.cookie.split('=')[1]))
 // Reinício mantém a sessão; sair encerra de verdade.
 await s.stop();await s.boot();assert(!s.out.includes('Primeiro acesso'));assert.equal((await s.req('GET','/api')).status,200)
 assert.equal((await s.req('POST','/sair')).status,200);assert.equal((await s.req('GET','/api')).status,401)
 assert.equal((await s.enter()).status,200)
})
test('origem, endereço e arquivos fora do painel são recusados',async t=>{
 const s=await start(t);await s.enter()
 assert.equal((await s.req('POST','/api',{},{Origin:'http://ruim.example'})).status,403)
 assert.equal((await s.req('POST','/api',{},{'X-GR':''})).status,403)
 assert.equal((await s.req('GET','/api',undefined,{Host:'ruim.example'})).status,403)
 assert.equal((await s.req('GET','/api',undefined,{'sec-fetch-site':'cross-site'})).status,403)
 for(const p of ['/login.json','/../src/server.mjs','/src/server.mjs','/.env','/envio/../login.json','/media/../login.json'])assert.equal((await s.req('GET',p)).status,404)
 assert.equal((await s.req('GET','/callback?code=x&state=y')).status,200)
})
test('vídeo, rascunho, aprovação e travas de publicação',async t=>{
 const s=await start(t);await s.enter()
 assert.equal((await s.req('POST','/upload',Buffer.from('isto nao e um video mp4'))).status,400)
 const media=(await s.req('POST','/upload',mp4)).json
 const id=(await s.req('POST','/accounts',{action:'add',brand:'Marca A',net:'Instagram',handle:'@teste'})).json
 const base={brand:'Marca A',title:'Oi',caption:'Legenda',nets:['Instagram'],when:'',media,targets:[id]}
 let p=(await s.req('POST','/api',base)).json;assert.equal(p.approved,false)
 assert((await s.req('GET','/media/'+media+'.mp4')).raw.equals(mp4))
 assert.equal((await s.req('GET','/media/'+media+'.mp4',undefined,{Range:'bytes=0-3'})).status,206)
 assert.equal((await s.req('POST','/publish',{id:p.id,rev:p.rev,account:id})).status,400)
 const old=p;p=(await s.req('POST','/api',{...p,approved:true})).json;assert(p.approved)
 assert.equal((await s.req('POST','/api',old)).status,409)
 assert.equal((await s.req('POST','/publish',{id:p.id,rev:p.rev,account:id})).status,409)
 assert.equal((await s.req('POST','/api',{...p,auto:true,when:'2099-01-01T10:00'})).status,400)
 assert.equal((await s.req('POST','/api',{...base,brand:'Marca B'})).status,400)
 assert.equal((await s.req('POST','/accounts',{action:'begin',id})).status,409)
 assert.deepEqual((await s.req('GET','/api')).json.sends,[])
})
test('com https: cookie seguro e envio público só do arquivo sorteado',async t=>{
 const s=await start(t,{BASE_URL:'https://painel.example'}),r=await s.enter()
 assert.match(r.headers['set-cookie'][0],/Secure/)
 const name='a'.repeat(32)+'.mp4';fs.writeFileSync(s.root+'/envio/'+name,mp4);s.cookie=''
 assert((await s.req('GET','/envio/'+name)).raw.equals(mp4));assert.equal((await s.req('GET','/envio/'+'b'.repeat(32)+'.mp4')).status,401)
})
test('endereço público sem https não inicia',async t=>{
 await assert.rejects(start(t,{BASE_URL:'http://painel.example'}),/https/)
})
test('demonstração abre sem senha e não envia nada',async t=>{
 const s=await start(t,{DEMO:'1',HOST:'0.0.0.0'}),d=(await s.req('GET','/api')).json
 assert(d.demo&&d.posts.length===3&&d.accounts.every(a=>a.connected));assert.deepEqual(Object.values(d.ready).filter(Boolean),[])
 const p=d.posts.find(p=>p.approved);assert.equal((await s.req('POST','/publish',{id:p.id,rev:p.rev,account:p.targets[0]})).status,202)
 assert.equal((await s.req('POST','/accounts',{id:p.targets[0],action:'begin'})).status,409)
 assert.equal((await s.req('GET','/ads?id='+d.ads[0].id+'&period=today')).status,200)
})
test('cinco erros seguidos pedem espera',async t=>{
 const root=fs.mkdtempSync(os.tmpdir()+'/gr-l-');t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 let now=1e12,code;const a=login({root,now:()=>now,log:s=>code=/\d{8}/.exec(s)[0]}),res={setHeader(){}},go=async x=>(await a.enter({headers:{},socket:{remoteAddress:'1'}},res,x))[0]
 assert.equal(await go({password:'certa certa',code}),200)
 for(let i=0;i<5;i++)assert.equal(await go({password:'errada'}),403)
 assert.equal(await go({password:'certa certa'}),429);now+=61000;assert.equal(await go({password:'errada'}),403);assert.equal(await go({password:'certa certa'}),429)
 now+=61000;assert.equal(await go({password:'certa certa'}),200)
})
