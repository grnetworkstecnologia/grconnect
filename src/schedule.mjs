// Envio na hora marcada. Só conteúdo aprovado e programado, dentro de 1 hora depois do horário.
// O que já saiu nunca é reenviado. Resultado incerto apenas confere a mesma publicação (publish.mjs).
export const brasilia=when=>Date.parse(when+':00-03:00')
export function schedule({posts,accounts,sends,blocked,launch,now=Date.now,every=20000,retry=600000,late=3600000}){
 function tick(){
  const t=now()
  for(const p of posts()){
   if(!p.auto||!p.approved||!p.media||!p.when)continue
   const at=brasilia(p.when);if(!(t>=at&&t<at+late))continue
   for(const id of p.targets||[]){
    const s=sends().find(s=>s.key===p.id+':'+id),a=accounts().find(a=>a.id===id)
    if(s&&(s.busy||['published','inbox'].includes(s.state)||Date.parse(s.at)>t-retry)||blocked(p,a))continue
    try{launch(p,a)}catch(e){console.error('Envio programado: '+e.message)}
   }
  }
 }
 if(!every)return tick
 const h=setInterval(()=>{try{tick()}catch(e){console.error('Agenda: '+e.message)}},every);h.unref()
 return ()=>clearInterval(h)
}
