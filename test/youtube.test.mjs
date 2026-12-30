import {publisher} from '../src/publish.mjs'
import {accounts} from '../src/accounts.mjs'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import assert from 'node:assert/strict'
import test from 'node:test'
const ID='abcdefghij1',MB=1024**2
// Servidor HTTP real imitando a sessão retomável do YouTube.
async function setup(t,size=20*MB){
 const root=fs.mkdtempSync(os.tmpdir()+'/gr-yt-');t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const data=Buffer.alloc(size);for(let i=0;i<size;i+=997)data[i]=i%251;fs.writeFileSync(root+'/v.mp4',data)
 const s={root,data,got:Buffer.alloc(0),begun:0,made:0,done:[],status:'public',fail:null,meta:null,marks:[]}
 const srv=http.createServer(async(q,r)=>{
  const b=[];for await(const c of q)b.push(c);const body=Buffer.concat(b),range=q.headers['content-range']
  const state=JSON.parse(fs.readFileSync(root+'/publishes.json')).k.state
  if(q.method==='POST'){s.begun++;s.got=Buffer.alloc(0);s.meta=JSON.parse(body);if(s.fail==='begin'){r.writeHead(403);return r.end(JSON.stringify({error:{message:'x SECRET',errors:[{reason:'quotaExceeded'}]}}))}r.writeHead(200,{location:'https://www.googleapis.com/up?s=1'});return r.end()}
  const video=()=>{r.writeHead(200,{'content-type':'application/json'});r.end(JSON.stringify({id:ID,status:{privacyStatus:s.status}}))}
  const more=()=>{r.writeHead(308,s.got.length?{range:'bytes=0-'+(s.got.length-1)}:{});r.end()}
  if(range.startsWith('bytes */'))return s.made?video():more()
  const [,a,z,n]=/bytes (\d+)-(\d+)\/(\d+)/.exec(range),last=+z+1===+n
  s.marks.push([last,state]);assert.equal(+a,s.got.length)
  if(last&&s.fail==='refuse'){r.writeHead(400);return r.end('{"error":{"message":"bad"}}')}
  if(last&&s.fail==='drop'){return q.socket.destroy()}
  s.got=Buffer.concat([s.got,body])
  if(!last)return more()
  s.made++
  if(s.fail==='lost')return q.socket.destroy()
  video()
 })
 await new Promise(k=>srv.listen(0,'127.0.0.1',k));t.after(()=>srv.close())
 const transport=(u,o)=>{assert.equal(o.headers.authorization,'Bearer SECRET');return fetch('http://127.0.0.1:'+srv.address().port+new URL(u).pathname,o)}
 s.make=()=>publisher({root,access:async()=>'SECRET',transport,onDone:k=>s.done.push(k)})
 s.job={account:'a',net:'YouTube',title:'Título',caption:'oi',file:root+'/v.mp4'}
 return s
}
test('envia em partes, marca antes da última e publica uma vez',async t=>{
 const s=await setup(t),p=s.make();await p.start('k',s.job)
 const x=p.list()[0];assert.equal(x.state,'published');assert.equal(x.permalink,'https://www.youtube.com/watch?v='+ID)
 assert(s.got.equals(s.data));assert.deepEqual(s.marks,[[false,'processing'],[false,'processing'],[true,'publish_uncertain']])
 assert.equal(s.meta.status.privacyStatus,'public');assert.equal(s.meta.snippet.title,'Título')
 assert.equal(p.start('k',s.job),null);assert.deepEqual(s.done,['k']);assert(!('session' in x))
})
test('resposta perdida: confere a mesma sessão, sem duplicar, após reinício',async t=>{
 const s=await setup(t);s.fail='lost';await s.make().start('k',s.job)
 const p=s.make();assert.equal(p.list()[0].state,'publish_uncertain');s.fail=null;await p.start('k',s.job)
 assert.equal(p.list()[0].state,'published');assert.equal(s.made,1);assert.equal(s.begun,1)
})
test('conexão cai na última parte: retoma a mesma sessão',async t=>{
 const s=await setup(t);s.fail='drop';const p=s.make();await p.start('k',s.job);assert.equal(p.list()[0].state,'publish_uncertain')
 s.fail=null;await p.start('k',s.job);assert.equal(p.list()[0].state,'published');assert(s.got.equals(s.data));assert.equal(s.begun,1)
})
test('recusas permitem nova tentativa, sem vazar token, e aviso se ficar privado',async t=>{
 const s=await setup(t,MB),p=s.make()
 for(const f of ['begin','refuse']){s.fail=f;await p.start('k',s.job);assert.equal(p.list()[0].state,'failed')}
 assert(!fs.readFileSync(s.root+'/publishes.json','utf8').includes('SECRET'))
 s.fail=null;s.status='private';await p.start('k',s.job);assert.match(p.list()[0].error,/privado/);assert.equal(s.made,1)
})
test('login do Google: canal certo, renovação e expiração',async t=>{
 const d=fs.mkdtempSync(os.tmpdir()+'/gr-g-');t.after(()=>fs.rmSync(d,{recursive:true,force:true}))
 Object.assign(process.env,{CREDENTIALS_DIRECTORY:d,BASE_URL:'https://example.org',GOOGLE_CLIENT_ID:'1-a.apps.googleusercontent.com'});fs.writeFileSync(d+'/google_secret','fake')
 let channel='@outro',dead=false
 const scope='https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly'
 const make=()=>accounts(d,['Marca Teste'],['Instagram','YouTube'],async(u,o)=>{
  if(u.includes('/channels'))return {ok:true,json:async()=>({items:[{id:'UC1',snippet:{title:'T',customUrl:channel}}]})}
  if(o.body.get('grant_type')==='refresh_token')return dead?{ok:false,json:async()=>({error:'invalid_grant'})}:{ok:true,json:async()=>({access_token:'new'})}
  return {ok:true,json:async()=>({access_token:'at',refresh_token:'REFRESH',scope,expires_in:3599})}
 })
 let a=make(),cookie;const run=x=>a.action(x,{headers:{cookie}},{setHeader:(k,v)=>cookie=v.split(';')[0]},(c,v)=>[c,v])
 const id=(await run({action:'add',brand:'Marca Teste',net:'YouTube',handle:'perfilteste'}))[1]
 const login=async()=>{const u=new URL((await run({action:'begin',id}))[1]);assert.equal(u.searchParams.get('redirect_uri'),'https://example.org/callback');return run({action:'finish',state:u.searchParams.get('state'),code:'c'})}
 const bad=await login();assert.equal(bad[0],409);assert.match(bad[1],/@outro/)
 channel='@PerfilTeste';assert.equal((await login())[0],200)
 a=make();const row=()=>a.list().find(x=>x.id===id);assert(row().connected&&row().publish);assert(!fs.readFileSync(d+'/accounts.json','utf8').includes('REFRESH'))
 assert.equal(await a.access(id),'new');dead=true;await assert.rejects(a.access(id),/Conecte/);assert(!row().connected)
})
