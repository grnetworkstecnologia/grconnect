import {LinkedIn,little} from '../src/linkedin.mjs'
import {publisher} from '../src/publish.mjs'
import {accounts} from '../src/accounts.mjs'
import fs from 'node:fs'
import os from 'node:os'
import assert from 'node:assert/strict'
import test from 'node:test'
const tmp=t=>{const d=fs.mkdtempSync(os.tmpdir()+'/gr-li-');t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
const reply=(d,h={},status=200)=>({ok:status<300,status,headers:new Headers(h),json:async()=>d})
test('texto: escapa reservados e preserva hashtags',()=>{
 assert.equal(little('Oi (eu) a_b @x #IA e #ação!'),'Oi \\(eu\\) a\\_b \\@x {hashtag|\\#|IA} e {hashtag|\\#|ação}!')
})
test('login guarda acesso cifrado, nome e validade',async t=>{
 const d=tmp(t);Object.assign(process.env,{CREDENTIALS_DIRECTORY:d,LI_CLIENT_ID:'abcdef123456',LI_VERSION:'202611',BASE_URL:'https://example.org'})
 fs.writeFileSync(d+'/linkedin_secret','fake')
 let cookie
 const a=accounts(d,['Pessoal'],['LinkedIn'],async u=>reply(u.includes('userinfo')?{sub:'Ab-9',name:'Fulano'}:{access_token:'TOKEN-X',expires_in:5184000,scope:'openid,profile,w_member_social'}))
 const run=x=>a.action(x,{headers:{cookie}},{setHeader:(k,v)=>cookie=v.split(';')[0]},(s,v)=>[s,v])
 const [,id]=await run({action:'add',brand:'Pessoal',net:'LinkedIn',handle:'fulano'})
 const u=new URL((await run({action:'begin',id}))[1]);assert.equal(u.searchParams.get('scope'),'openid profile w_member_social')
 assert.equal((await run({action:'finish',state:u.searchParams.get('state'),code:'c'}))[0],200)
 const r=a.list().find(x=>x.id===id);assert(r.connected&&r.publish);assert.equal(r.name,'Fulano')
 assert(!fs.readFileSync(d+'/accounts.json','utf8').includes('TOKEN-X'));assert.equal(a.credential(id).uid,'Ab-9')
})
function setup(t,post){
 const root=tmp(t),calls=[],done=[];fs.writeFileSync(root+'/v.mp4','0123456789')
 const transport=async(u,o)=>{
  calls.push({u,o,saved:JSON.parse(fs.readFileSync(root+'/publishes.json')).k.state})
  if(u.includes('initializeUpload'))return reply({value:{video:'urn:li:video:V1',uploadToken:'',uploadInstructions:[{firstByte:0,lastByte:5,uploadUrl:'https://www.linkedin.com/dms/1'},{firstByte:6,lastByte:9,uploadUrl:'https://www.linkedin.com/dms/2'}]}})
  if(u.includes('/dms/'))return reply({},{etag:'"p'+u.at(-1)+'"'})
  if(u.includes('finalizeUpload'))return reply({})
  if(u.includes('/videos/'))return reply({status:'AVAILABLE'})
  return post()
 }
 const make=()=>publisher({root,liVersion:'202611',credential:()=>({token:'SECRET',uid:'9'}),transport,sleep:async()=>{},onDone:k=>done.push(k)})
 return {make,calls,done,job:{account:'a',net:'LinkedIn',title:'T',caption:'oi #IA',file:root+'/v.mp4',cover:''}}
}
const posts=s=>s.calls.filter(c=>c.u.endsWith('/posts'))
test('envia em partes, finaliza e publica uma vez',async t=>{
 const s=setup(t,()=>reply({},{'x-restli-id':'urn:li:share:77'},201)),p=s.make();await p.start('k',s.job)
 assert.equal(p.list()[0].permalink,'https://www.linkedin.com/feed/update/urn:li:share:77/')
 const put=s.calls.filter(c=>c.o.method==='PUT');assert.deepEqual(put.map(c=>String(c.o.body)),['012345','6789']);assert(!put[0].o.headers.authorization)
 assert.deepEqual(JSON.parse(s.calls.find(c=>c.u.includes('finalize')).o.body).finalizeUploadRequest.uploadedPartIds,['p1','p2'])
 assert.equal(posts(s)[0].saved,'publish_uncertain');assert.equal(JSON.parse(posts(s)[0].o.body).author,'urn:li:person:9')
 assert.equal(s.make().start('k',s.job),null);assert.deepEqual(s.done,['k'])
})
test('recusa vira falha; sem resposta fica incerto e não reenvia',async t=>{
 const a=setup(t,()=>reply({message:'x SECRET'},{},422)),p=a.make();await p.start('k',a.job)
 assert.equal(p.list()[0].state,'failed');assert(!p.list()[0].error.includes('SECRET'))
 const b=setup(t,()=>{throw Error()}),q=b.make();await q.start('k',b.job);assert.equal(q.list()[0].state,'publish_uncertain')
 await q.start('k',b.job);assert.equal(posts(b).length,1);assert.equal(q.list()[0].state,'publish_uncertain')
})
