import {Business} from '../src/business.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Meta login,  account matching, pagination, denial',async()=>{
 const responses=[{access_token:'long',expires_in:5000000},{data:{}},{data:[{}],paging:{next:'https://example.org/',cursors:{after:'p2'}}},{data:[{username:'TEST',id:'99'}]}]
 const b=new Business({clientId:'1',configId:'2',redirectUri:'https://example.org/finish',apiVersion:'v27.0',clientSecret:'mock',fetch:async(url,opts)=>{
 assert.equal(new URL(url).hostname,'graph.facebook.com')
 assert.equal(opts.redirect,'error')
 if(responses.length===1)assert.equal(new URL(url).searchParams.get('after'),'p2')
 return {ok:true,json:async()=>responses.shift()}
 }})
 const u=new URL(b.beginOAuth().url)
 assert.equal(u.searchParams.get('config_id'),'2')
 assert.match(u.searchParams.get('state'),/^[0-9a-f]{64}$/)
 await assert.rejects(b.completeOAuth({error:'cancel'}))
 const t=await b.completeOAuth({code:'ok'})
 assert.equal(t.access_token,'long')
 assert.equal((await b.profile(t.access_token,'test')).user_id,'99')
})
test('Instagram autorizado diretamente',async()=>{
 const b=new Business({clientId:'1',configId:'2',redirectUri:'https://example.org/finish',apiVersion:'v27.0',clientSecret:'mock',fetch:async url=>({ok:true,json:async()=>url.includes('debug_token')?{data:{app_id:'1',is_valid:true,granular_scopes:[{scope:'instagram_basic',target_ids:['77']}]}}:url.includes('/77?')?{username:'teste',id:'77'}:{data:[]}})})
 assert.equal((await b.profile('fake','teste')).user_id,'77')
 assert.equal((await b.profile('fake','outro')).username,'')
})
