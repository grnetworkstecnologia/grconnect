import {schedule,brasilia} from '../src/schedule.mjs'
import {publisher} from '../src/publish.mjs'
import fs from 'node:fs'
import os from 'node:os'
import assert from 'node:assert/strict'
import test from 'node:test'
function setup(patch={}){
 const s={t:0,out:[],ops:[],stop:''},p={id:'p',approved:true,auto:true,media:'m',when:'2026-12-27T12:00',targets:['a','b'],...patch}
 s.tick=schedule({every:0,now:()=>s.t,posts:()=>[p],accounts:()=>[{id:'a'},{id:'b'}],sends:()=>s.ops,blocked:(p,a)=>a.id===s.stop?'x':'',launch:(p,a)=>{s.out.push(a.id);s.ops=s.ops.filter(o=>o.key!=='p:'+a.id).concat({key:'p:'+a.id,state:'publish_uncertain',busy:true,at:new Date(s.t).toISOString()})}})
 return s
}
const at=brasilia('2026-12-27T12:00'),MIN=60000
test('horário de Brasília, na hora e uma vez por perfil',()=>{
 assert.equal(new Date(at).toISOString(),'2026-12-27T15:00:00.000Z')
 const s=setup();s.t=at-1;s.tick();assert.deepEqual(s.out,[]);s.t=at;s.tick();s.tick();assert.deepEqual(s.out,['a','b'])
 for(const o of s.ops){o.busy=false;o.state='published'}
 s.t=at+30*MIN;s.tick();assert.equal(s.out.length,2)
})
test('não envia sem programar, sem aprovar, bloqueado ou com mais de 1 hora de atraso',()=>{
 for(const x of [{auto:false},{approved:false},{when:''},{media:''}]){const s=setup(x);s.t=at;s.tick();assert.deepEqual(s.out,[])}
 const s=setup();s.stop='a';s.t=at+60*MIN;s.tick();assert.deepEqual(s.out,[]);s.t=at+59*MIN;s.tick();assert.deepEqual(s.out,['b'])
})
test('falha espera 10 minutos; uma rede não segura a outra',()=>{
 const s=setup();s.t=at;s.tick();s.ops[0].busy=false;s.ops[0].state='failed';s.ops[1].busy=false;s.ops[1].state='published'
 s.t=at+9*MIN;s.tick();assert.equal(s.out.length,2);s.t=at+11*MIN;s.tick();assert.deepEqual(s.out,['a','b','a'])
})
test('erro antes do envio fica registrado como falha',async t=>{
 const root=fs.mkdtempSync(os.tmpdir()+'/gr-s-');t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 fs.writeFileSync(root+'/v.mp4','x')
 const p=publisher({root,access:async()=>{throw Error('sem acesso')}});await p.start('k',{net:'YouTube',account:'a',file:root+'/v.mp4'})
 assert.equal(p.list()[0].state,'failed');assert.equal(p.list()[0].error,'sem acesso')
})
