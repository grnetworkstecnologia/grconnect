import {Business} from './business.mjs'
// Meta Ads: só leitura (ads_read). A conta de anúncios é identificada pelo número.
const picks={compras:['omni_purchase','purchase','offsite_conversion.fb_pixel_purchase'],checkouts:['omni_initiated_checkout','initiate_checkout','offsite_conversion.fb_pixel_initiate_checkout'],visitas:['omni_landing_page_view','landing_page_view']}
const pick=(list,types)=>{for(const t of types){const x=list?.find(a=>a.action_type===t);if(x)return Number(x.value)||0}return 0}
export const periods=['maximum','today','yesterday','last_7d']
export function numbers(i={}){
 const n=k=>Number(i[k])||0
 return {gasto:n('spend'),impressoes:n('impressions'),alcance:n('reach'),cliques:n('inline_link_clicks'),compras:pick(i.actions,picks.compras),receita:pick(i.action_values,picks.compras),checkouts:pick(i.actions,picks.checkouts),visitas:pick(i.actions,picks.visitas)}
}
export class MetaAds extends Business{
 constructor(o){
  super(o)
  const {clientId,clientSecret,apiVersion,fetch:request=fetch}=o,begin=this.beginOAuth
  this.beginOAuth=()=>{const u=new URL(begin().url);u.searchParams.delete('prompt');return {url:u.href}}
  async function call(path,params,access){
   let r,d
   try{r=await request('https://graph.facebook.com/'+apiVersion+'/'+path+'?'+new URLSearchParams(params),{headers:{authorization:'Bearer '+access},redirect:'error',signal:AbortSignal.timeout(20000)});d=await r.json()}
   catch{throw Error('Sem resposta da Meta. Tente de novo em instantes.')}
   if(!r.ok||d.error)throw Object.assign(Error('A Meta recusou a consulta: '+String(d.error?.message||r.status).replaceAll(access,'***').slice(0,200)),{expired:d.error?.code===190})
   return d
  }
  this.profile=async(access,handle)=>{
   let a
   try{a=await call('act_'+handle,{fields:'account_id,name'},access)}
   catch(e){console.error('anuncios recusados',e.message);return {reason:'Esse acesso não inclui a conta de anúncios '+handle+'. Conecte de novo com o Facebook que administra essa conta.'}}
   let expires
   try{const {data}=await call('debug_token',{input_token:access},clientId+'|'+clientSecret);if(data?.expires_at>0)expires=data.expires_at-Math.ceil(Date.now()/1000)}catch{}
   return {username:String(a.account_id),user_id:String(a.account_id),name:String(a.name||'').slice(0,100),expires}
  }
  this.report=async(access,handle,period)=>{
   const act='act_'+handle,fields='spend,impressions,reach,inline_link_clicks,actions,action_values',when={date_preset:period}
   const [conta,camp,sets,ads,total,porAd,dias]=await Promise.all([
    call(act,{fields:'name,currency,account_status,timezone_name'},access),
    call(act+'/campaigns',{fields:'id,name,effective_status,daily_budget',limit:'50'},access),
    call(act+'/adsets',{fields:'campaign_id,daily_budget,start_time,end_time',limit:'100'},access),
    call(act+'/ads',{fields:'id,name,campaign_id,effective_status',limit:'100'},access),
    call(act+'/insights',{fields,...when},access),
    call(act+'/insights',{fields:'ad_id,'+fields,level:'ad',limit:'100',...when},access),
    call(act+'/insights',{fields,time_increment:'1',limit:'90',...when},access)])
   const cents=v=>Number(v)/100||0
   return {
    at:Date.now(),conta:{nome:conta.name,moeda:conta.currency,ativa:conta.account_status===1,fuso:conta.timezone_name},
    total:numbers(total.data?.[0]),
    dias:(dias.data||[]).map(d=>({dia:d.date_start,...numbers(d)})),
    campanhas:(camp.data||[]).map(c=>{
     const s=(sets.data||[]).filter(x=>x.campaign_id===c.id),t=k=>s.map(x=>x[k]).filter(Boolean).sort()
     return {id:c.id,nome:c.name,status:c.effective_status,diario:cents(c.daily_budget)||s.reduce((n,x)=>n+cents(x.daily_budget),0),inicio:t('start_time')[0]||'',fim:t('end_time').at(-1)||'',
      anuncios:(ads.data||[]).filter(a=>a.campaign_id===c.id).map(a=>({nome:a.name,status:a.effective_status,...numbers(porAd.data?.find(i=>i.ad_id===a.id))}))}
    })}
  }
 }
}
