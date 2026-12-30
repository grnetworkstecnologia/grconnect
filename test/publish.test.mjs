import {publisher} from '../src/publish.mjs'
import fs from 'node:fs'
import os from 'node:os'
import assert from 'node:assert/strict'
import test from 'node:test'
function setup(t,over={}){
 const root=fs.mkdtempSync(os.tmpdir()+'/gr-pub-');t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 fs.writeFileSync(root+'/v.mp4','video-bytes');fs.writeFileSync(root+'/c.jpg','cover');fs.mkdirSync(root+'/s')
 const calls=[],done=[]
 const transport=async(url,o)=>{
  const p=new URL(url).pathname.split('/').pop(),shared=fs.readdirSync(root+'/s').length
  const name=p
  calls.push({name,o,shared,saved:fs.existsSync(root+'/publishes.json')?JSON.parse(fs.readFileSync(root+'/publishes.json')).k?.state:null})
  const d=(over[name]||{content_publishing_limit:{data:[]},media:{id:'55'},'55':{status_code:'FINISHED'},media_publish:{id:'99'},'99':{permalink:'https://www.instagram.com/reel/x/'}}[name])
  const v=typeof d==='function'?d(calls):d
  return {ok:!v.error,json:async()=>v}
 }
 const make=()=>publisher({root,version:'v27.0',credential:()=>({token:'SECRET',uid:'7'}),transport,sleep:async()=>{},onDone:k=>done.push(k),checks:3,shareDir:root+'/s',shareBase:'https://e.org/s/'})
 return {root,calls,done,make,job:{account:'a',caption:'oi',file:root+'/v.mp4',cover:root+'/c.jpg'},over}
}
const n=(s,x)=>s.calls.filter(c=>c.name===x).length
test('publica uma vez, marcador antes do envio, sem repetir',async t=>{
 const s=setup(t),p=s.make();const a=p.start('k',s.job);assert.equal(p.start('k',s.job),null);await a
 assert.equal(p.list()[0].state,'published');assert.equal(p.list()[0].permalink,'https://www.instagram.com/reel/x/')
 assert.equal(s.calls.find(c=>c.name==='media_publish').saved,'publish_uncertain')
 const c=s.calls.find(c=>c.name==='media'),m=c.o.body
 assert.match(m.get('video_url'),/^https:\/\/e\.org\/s\/[a-f0-9]{32}\.mp4$/);assert.match(m.get('cover_url'),/\.jpg$/);assert.equal(m.get('caption'),'oi')
 assert.equal(c.shared,2);assert.equal(s.calls.find(c=>c.name==='media_publish').shared,0)
 assert.equal(s.make().start('k',s.job),null);assert.equal(n(s,'media_publish'),1);assert.deepEqual(s.done,['k'])
})
test('resposta perdida: não reenvia, só confere, mesmo após reinício',async t=>{
 const s=setup(t,{media_publish:()=>{throw Error('SECRET')}});await s.make().start('k',s.job)
 const p=s.make();assert.equal(p.list()[0].state,'publish_uncertain');await p.start('k',s.job)
 assert.equal(p.list()[0].state,'publish_uncertain');s.over['55']={status_code:'PUBLISHED'};await p.start('k',s.job)
 assert.equal(p.list()[0].state,'published');assert.equal(n(s,'media_publish'),1)
})
test('falha antes de publicar permite nova tentativa e oculta o token',async t=>{
 const s=setup(t,{media:{error:{code:10,message:'no SECRET here'}}}),p=s.make();await p.start('k',s.job)
 assert.equal(p.list()[0].state,'failed');assert(!fs.readFileSync(s.root+'/publishes.json','utf8').includes('SECRET'))
 delete s.over.media;await p.start('k',s.job);assert.equal(p.list()[0].state,'published')
})
test('processamento com erro ou demorado nunca publica',async t=>{
 for(const c of ['ERROR','IN_PROGRESS']){const s=setup(t,{'55':{status_code:c}}),p=s.make();await p.start('k',s.job);assert.equal(p.list()[0].state,'failed');assert.equal(n(s,'media_publish'),0);assert.equal(n(s,'media'),3);assert.equal(fs.readdirSync(s.root+'/s').length,0)}
})
test('erro de processamento tenta outro contêiner e publica uma vez',async t=>{
 const s=setup(t,{'55':calls=>({status_code:calls.filter(c=>c.name==='55').length<2?'ERROR':'FINISHED'})}),p=s.make();await p.start('k',s.job)
 assert.equal(p.list()[0].state,'published');assert.equal(n(s,'media'),2);assert.equal(n(s,'media_publish'),1)
})
