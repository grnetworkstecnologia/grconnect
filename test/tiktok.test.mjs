import {publisher} from '../src/publish.mjs'
import {accounts} from '../src/accounts.mjs'
import {schedule} from '../src/schedule.mjs'
import fs from 'node:fs'
import os from 'node:os'
import assert from 'node:assert/strict'
import test from 'node:test'
const tmp=t=>{const d=fs.mkdtempSync(os.tmpdir()+'/gr-tt-');t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
const reply=(d,status=200)=>({ok:status<300,status,headers:new Headers(),json:async()=>d}),ok=data=>reply({data,error:{code:'ok',message:''}})
test('login: conta certa, renovação troca e salva o acesso, expiração',async t=>{
 const d=tmp(t);Object.assign(process.env,{CREDENTIALS_DIRECTORY:d,TT_CLIENT_KEY:'sbaw12345678',BASE_URL:'https://example.org'});fs.writeFileSync(d+'/tiktok_secret','fake')
 let username='outra',n=0,dead=false,ttl=7200,scope='user.info.basic,user.info.profile,video.upload',cookie;const used=[]
 const make=()=>accounts(d,['M'],['TikTok'],async(u,o)=>{
  if(u.includes('user/info'))return ok({user:{open_id:'op-1',username,display_name:'Mundo'}})
  if(o.body.get('grant_type')==='authorization_code')return reply({access_token:'AT',refresh_token:'RT0',expires_in:7200,refresh_expires_in:15552000,scope})
  used.push(o.body.get('refresh_token'));if(dead)return reply({error:'invalid_grant'},400)
  return reply({access_token:'AT'+ ++n,refresh_token:'RT'+n,expires_in:ttl,refresh_expires_in:15552000})
 })
 let a=make();const run=x=>a.action(x,{headers:{cookie}},{setHeader:(k,v)=>cookie=v.split(';')[0]},(s,v)=>[s,v])
 const id=(await run({action:'add',brand:'M',net:'TikTok',handle:'perfil.teste3'}))[1],row=()=>a.list().find(x=>x.id===id)
 const login=async()=>{const u=new URL((await run({action:'begin',id}))[1]);assert.equal(u.searchParams.get('scope'),scope0);assert.match(u.searchParams.get('state'),/^[a-f0-9]{64}$/);return run({action:'finish',state:u.searchParams.get('state'),code:'c*1!2'})},scope0=scope
 assert.match((await login())[1],/@outra/);assert(!row().connected)
 username='Perfil.Teste3';scope='user.info.basic';assert.match((await login())[1],/permissões/);scope=scope0
 assert.equal((await login())[0],200);assert(row().connected&&row().publish);assert(row().expires>Date.now()+170*864e5)
 assert.deepEqual(await Promise.all([a.access(id),a.access(id)]),['AT1','AT1']);assert.deepEqual(used,['RT0'])
 assert(!/RT\d|AT\d/.test(fs.readFileSync(d+'/accounts.json','utf8')))
 a=make();assert.equal(await a.access(id),'AT2');assert.equal(used.at(-1),'RT1')
 dead=true;a=make();await assert.rejects(a.access(id),/Conecte/);assert(!row().connected)
})
function setup(t,{size=10,status=['SEND_TO_USER_INBOX'],put=()=>reply({},201),init}={}){
 const root=tmp(t),calls=[],done=[],data=Buffer.alloc(size);for(let i=0;i<size;i+=997)data[i]=i%251;fs.writeFileSync(root+'/v.mp4',data)
 const s={root,calls,done,data,status,put,init,job:{account:'a',net:'TikTok',handle:'m',title:'T',caption:'oi',file:root+'/v.mp4'}}
 const transport=async(u,o)=>{
  calls.push({u,o,saved:JSON.parse(fs.readFileSync(root+'/publishes.json')).k.state})
  if(u.includes('/init/'))return s.init?s.init():ok({publish_id:'v_inbox~1',upload_url:'https://open-upload.tiktokapis.com/video/?upload_id=1'})
  if(u.includes('/status/'))return ok({status:s.status.length>1?s.status.shift():s.status[0],fail_reason:'x'})
  return s.put()
 }
 s.make=()=>publisher({root,access:async()=>'SECRET',transport,sleep:async()=>{},onDone:k=>done.push(k)})
 s.of=x=>calls.filter(c=>c.u.includes(x));return s
}
test('chega no app uma vez, agenda não reenvia, conferir confirma',async t=>{
 const s=setup(t,{status:['PROCESSING_UPLOAD','SEND_TO_USER_INBOX']}),p=s.make();await p.start('k',s.job)
 assert.equal(p.list()[0].state,'inbox');assert.deepEqual(s.done,[]);assert(!('session' in p.list()[0]))
 assert.equal(s.of('open-upload')[0].saved,'publish_uncertain');assert(!s.of('open-upload')[0].o.headers.authorization)
 let sent=0;schedule({posts:()=>[{id:'p',auto:true,approved:true,media:'m',when:'2027-01-01T12:00',targets:['a']}],accounts:()=>[{id:'a'}],sends:()=>[{key:'p:a',state:'inbox',at:0}],blocked:()=>'',launch:()=>sent++,now:()=>Date.parse('2027-01-01T12:20:00-03:00'),every:0})();assert.equal(sent,0)
 s.status=['FAILED'];await p.start('k',s.job);assert.equal(p.list()[0].state,'inbox')
 s.status=['PUBLISH_COMPLETE'];await s.make().start('k',s.job);assert.deepEqual(s.done,['k']);assert.equal(s.of('/init/').length,1)
})
test('arquivo grande vai em partes válidas',async t=>{
 const s=setup(t,{size:70000001});await s.make().start('k',s.job)
 assert.deepEqual(JSON.parse(s.of('/init/')[0].o.body).source_info,{source:'FILE_UPLOAD',video_size:70000001,chunk_size:32000000,total_chunk_count:2})
 const u=s.of('open-upload');assert.deepEqual(u.map(c=>c.o.headers['content-range']),['bytes 0-31999999/70000001','bytes 32000000-70000000/70000001'])
 assert(Buffer.concat(u.map(c=>c.o.body)).equals(s.data));assert.deepEqual(u.map(c=>c.saved),['processing','publish_uncertain'])
})
test('recusas viram falha; resposta perdida só consulta',async t=>{
 const s=setup(t,{init:()=>reply({error:{code:'spam_risk_too_many_pending_share',message:'SECRET'}},403)}),p=s.make();await p.start('k',s.job)
 assert.equal(p.list()[0].state,'failed');assert.match(p.list()[0].error,/5 vídeos/)
 s.init=()=>reply({error:{code:'other',message:'x SECRET'}},400);await p.start('k',s.job);assert(!p.list()[0].error.includes('SECRET'))
 s.init=null;s.put=()=>reply({},403);await p.start('k',s.job);assert.equal(p.list()[0].state,'failed')
 s.put=()=>{throw Error()};s.status=['PROCESSING_UPLOAD'];await p.start('k',s.job);assert.equal(p.list()[0].state,'publish_uncertain')
 const n=s.of('/init/').length;s.status=['SEND_TO_USER_INBOX'];await s.make().start('k',s.job);assert.equal(s.of('/init/').length,n);assert.equal(s.make().list()[0].state,'inbox')
})

test('TikTok: pedido de acesso sem charset no tipo',async()=>{
 const {TikTok}=await import('../src/tiktok.mjs');let ct
 const t=new TikTok({clientKey:'sbaw12345678',clientSecret:'x',redirectUri:'https://example.org/callback',fetch:async(u,o)=>{ct=new Request(u,{...o,signal:undefined}).headers.get('content-type');return Response.json({access_token:'a',refresh_token:'b'})}})
 await t.completeOAuth({code:'c'});await import('node:assert').then(a=>a.equal(ct,'application/x-www-form-urlencoded'))
})
