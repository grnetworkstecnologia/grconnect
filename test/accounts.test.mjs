import {accounts} from '../src/accounts.mjs'
import fs from 'node:fs'
import os from 'node:os'
import assert from 'node:assert/strict'
import test from 'node:test'
test('two profiles, session binding, restart, replay and disconnect',async t=>{
 const d=fs.mkdtempSync(os.tmpdir()+'/gr-acct-')
 t.after(()=>fs.rmSync(d,{recursive:true,force:true}))
 Object.assign(process.env,{CREDENTIALS_DIRECTORY:d,IG_CONFIG_ID:'456',IG_CLIENT_ID:'123',IG_API_VERSION:'v27.0',BASE_URL:'https://example.org'})
 fs.writeFileSync(d+'/instagram_secret','fake')
 const make=()=>accounts(d,['Marca Teste'],['Instagram'],async url=>({ok:true,json:async()=>String(url).includes('/me/assigned_instagram_accounts?')?{data:[{username:'perfilteste',id:'88'}]}:{access_token:'sample-test-only',expires_in:200000}}))
 let a=make(),cookie
 const run=(x,c=cookie)=>a.action(x,{headers:{cookie:c}},{setHeader:(k,v)=>cookie=v.split(';')[0]},(status,v)=>[status,v])
 const id=(await run({action:'add',brand:'Marca Teste',net:'Instagram',handle:'perfilteste'}))[1]
 const add={action:'add',brand:'Marca Teste',net:'Instagram',handle:'outra'}
 assert.equal((await run(add))[0],200);assert.equal((await run(add))[0],409)
 const login=async id=>({action:'finish',state:new URL((await run({action:'begin',id}))[1]).searchParams.get('state'),code:'test'})
 const x=await login(id)
 assert.equal((await run(x,'wrong'))[0],403)
 assert.equal((await run(x))[0],200)
 assert.equal((await run(x))[0],403)
 assert.equal((await run(await login(a.list()[1].id)))[0],409)
 a=make();assert.deepEqual(a.list().map(x=>x.connected),[true,false])
 assert(!fs.readFileSync(d+'/accounts.json','utf8').includes('sample-test-only'))
 assert.deepEqual(a.credential(id),{uid:'88',token:'sample-test-only'});assert.equal(a.list()[0].publish,false)
 await run({id,action:'disconnect'});assert.throws(()=>a.credential(id));assert(!a.list()[0].connected)
})
