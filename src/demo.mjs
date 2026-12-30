import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import os from 'node:os'
import {randomUUID} from 'node:crypto'
// Demonstração: tudo aqui é inventado, fica numa pasta temporária e nada é enviado às redes.
export const brands=['Café Exemplo','Studio Exemplo']
const clips=fileURLToPath(new URL('../demo/',import.meta.url))
const people=[['Café Exemplo','Instagram','cafe.exemplo'],['Café Exemplo','YouTube','cafe-exemplo'],['Café Exemplo','TikTok','cafe.exemplo'],['Studio Exemplo','Instagram','studio.exemplo'],['Studio Exemplo','LinkedIn','studio-exemplo'],['Café Exemplo','Meta Ads','1234567890']]
const brasilia=t=>new Date(t-3*3600000).toISOString()
export function folder(){
 const root=fs.mkdtempSync(os.tmpdir()+'/grconnect-demo-'),rows=people.map(([brand,net,handle])=>({id:randomUUID(),brand,net,handle}))
 process.on('exit',()=>fs.rmSync(root,{recursive:true,force:true}));for(const s of ['SIGINT','SIGTERM'])process.on(s,()=>process.exit(0))
 fs.writeFileSync(root+'/accounts.json',JSON.stringify(rows))
 const post=(clip,brand,title,caption,nets,days,hour)=>{
  const media=randomUUID(),when=days?brasilia(Date.now()+days*86400000).slice(0,11)+hour:''
  fs.copyFileSync(clips+clip+'.mp4',root+'/'+media+'.mp4')
  return {id:randomUUID(),rev:1,brand,title,caption,nets,targets:rows.filter(r=>r.brand===brand&&nets.includes(r.net)).map(r=>r.id),media,when,approved:!!days,auto:!!days,history:[{at:new Date(),label:days?'Envio programado para '+when.slice(0,10).split('-').reverse().join('/')+' às '+hour:'Rascunho salvo'}]}
 }
 fs.writeFileSync(root+'/posts.json',JSON.stringify([
  post('cafe','Café Exemplo','3 erros que deixam o café amargo','O segundo quase todo mundo comete. Salve para o próximo café. ☕ #cafe #dicas',['Instagram','YouTube','TikTok'],1,'12:00'),
  post('estudio','Studio Exemplo','Antes e depois do escritório pequeno','Mesma sala, outra luz. O que você mudaria primeiro? #arquitetura',['Instagram','LinkedIn'],2,'18:30'),
  post('receita','Café Exemplo','Pão de queijo de frigideira em 5 minutos','Sem forno e com 4 ingredientes. #receita',['Instagram','YouTube'],0)]))
 return root
}
export function profiles(real){
 return {...real,list:()=>real.list().map(a=>({...a,connected:true,publish:true,expires:0})),
  async action(x,req,res,send){return x.action==='add'?real.action(x,req,res,send):send(409,'Na demonstração, as conexões são só de exemplo.')},
  async report(id,period){
   const k={today:.12,yesterday:.2,last_7d:.8,maximum:1}[period]||1,n=v=>Math.round(v*k),row=(g,c,v)=>({gasto:g*k,impressoes:n(g*62),alcance:n(g*48),cliques:n(c),compras:n(v),receita:0,checkouts:n(v*3),visitas:n(c*.8)})
   const day=i=>brasilia(Date.now()-i*86400000).slice(0,10)
   return {at:Date.now(),conta:{nome:'Conta fictícia',moeda:'BRL',ativa:true},total:row(210,140,10),dias:[3,2,1,0].map((d,i)=>({dia:day(d),...row(40+i*9,28+i*5,2+i%2)})),
    campanhas:[{id:'1',nome:'Campanha fictícia',status:'ACTIVE',diario:30,inicio:day(4),fim:'',anuncios:[{nome:'Anúncio A',status:'ACTIVE',...row(120,88,7)},{nome:'Anúncio B',status:'PAUSED',...row(90,52,3)}]}]}
  }}
}
// Finge o envio: alguns segundos "enviando" e pronto.
export function publisher({onDone}){
 const ops={}
 return {list:()=>Object.entries(ops).map(([key,o])=>({key,...o})),
  start(key,job){
   if(ops[key]?.busy||ops[key]?.state==='published')return null
   ops[key]={state:'processing',busy:true,at:new Date().toISOString()}
   setTimeout(()=>{ops[key]={state:job.net==='TikTok'?'inbox':'published',busy:false,at:new Date().toISOString()};if(ops[key].state==='published')onDone(key)},4000).unref()
   return Promise.resolve()
  }}
}
