import {randomBytes} from 'node:crypto'
// Login do Google para um canal do YouTube. Só enviar vídeos e ler a identificação do canal.
const base='https://www.googleapis.com/auth/youtube.',scopes=[base+'upload',base+'readonly']
export class Google{
 constructor({clientId,clientSecret,redirectUri,fetch:request=fetch}){
  if(!/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)||!clientSecret||!redirectUri)throw Error('Configuração incompleta')
  async function call(url,options={}){
   const r=await request(url,{...options,redirect:'error',signal:AbortSignal.timeout(15000)}),d=await r.json()
   if(!r.ok||d.error)throw Object.assign(Error('Google recusou.'),{reason:typeof d.error==='string'?d.error:''})
   return d
  }
  const token=x=>call('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,...x})})
  this.beginOAuth=()=>({url:'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:clientId,redirect_uri:redirectUri,response_type:'code',scope:scopes.join(' '),access_type:'offline',prompt:'consent select_account',state:randomBytes(32).toString('hex')})})
  this.completeOAuth=async({code,error})=>{
   if(error||typeof code!=='string'||!code)throw Error()
   const t=await token({code,redirect_uri:redirectUri,grant_type:'authorization_code'})
   if(!t.access_token||!t.refresh_token)throw Error()
   return t
  }
  this.profile=async(access,handle,t)=>{
   const granted=String(t.scope||'').split(' ')
   if(!granted.includes(scopes[1]))return {reason:'Marque todas as permissões na tela do Google.'}
   const d=await call('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',{headers:{authorization:'Bearer '+access}})
   const name=c=>String(c.snippet?.customUrl||'').replace(/^@/,''),all=d.items||[]
   const c=all.find(c=>name(c).toLowerCase()===handle.toLowerCase())
   if(!c)return {reason:all.length?'O Google retornou o canal '+all.map(c=>c.snippet.title+(name(c)?' (@'+name(c)+')':'')).join(', ')+', mas não @'+handle+'.':'Nenhum canal do YouTube nessa conta.'}
   return {username:name(c),user_id:c.id,publish:granted.includes(scopes[0])}
  }
  this.access=async refresh=>(await token({refresh_token:refresh,grant_type:'refresh_token'})).access_token
 }
}
