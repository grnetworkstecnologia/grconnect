import {randomBytes} from 'node:crypto'
export class Business {
 constructor({clientId,configId,clientSecret,redirectUri,apiVersion,fetch:request=fetch}){
  if(!/^v\d+\.\d+$/.test(apiVersion)||![clientId,configId].every(x=>/^\d+$/.test(x))||!clientSecret||new URL(redirectUri).protocol!=='https:')throw Error('Configuração incompleta')
  this.beginOAuth=()=> {
   const params=new URLSearchParams({client_id:clientId,config_id:configId,redirect_uri:redirectUri,response_type:'code',display:'popup',override_default_response_type:'true',prompt:'login',state:randomBytes(32).toString('hex')})
   return {url:'https://www.facebook.com/dialog/oauth?'+params}
  }
  async function call(path,options){
   const r=await request('https://graph.facebook.com/'+apiVersion+'/'+path,{...options,redirect:'error',signal:AbortSignal.timeout(15000)})
   if(!r.ok)throw Error()
   const data=await r.json()
   if(data.error)throw Error()
   return data
  }
  const token=extra=>call('oauth/access_token',{method:'POST',body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,...extra})})
  this.completeOAuth=async({code,error})=>{
   if(error||typeof code!=='string'||!code)throw Error()
   const t=await token({code,redirect_uri:redirectUri})
   if(!t.access_token)throw Error()
   return t
  }
  this.profile=async(access,handle)=>{
   const headers={authorization:'Bearer '+access}
   const params=new URLSearchParams({fields:'id,username',limit:'100'})
   const names=new Set(),direct=new Set()
   let expires,publish=false
   const match=ig=>{
    if(!ig?.id||!ig.username)return
    names.add('@'+ig.username)
    if(ig.username.toLowerCase()===handle.toLowerCase())return {username:ig.username,user_id:ig.id,expires,publish}
   }
   try{
    const {data}=await call('debug_token?'+new URLSearchParams({input_token:access}),{headers:{authorization:'Bearer '+clientId+'|'+clientSecret}})
    if(data?.is_valid&&String(data.app_id)===clientId){
     expires=Number(data.expires_at)-Math.ceil(Date.now()/1000)
     publish=!!data.scopes?.includes('instagram_content_publish')
     for(const grant of data.granular_scopes||[])if(grant.scope==='instagram_basic')
      for(const id of grant.target_ids||[])direct.add(id)
    }
   }catch{}
   try{
    for(let i=0;i<10;i++){
     const page=await call('me/assigned_instagram_accounts?'+params,{headers})
     for(const item of page.data){
      const found=match(item)
      if(found)return found
      if(item.id&&!item.username)direct.add(item.id)
     }
     if(!page.paging?.next||!page.paging.cursors?.after)break
     params.set('after',page.paging.cursors.after)
    }
   }catch{}
   for(const id of [...direct].slice(0,40)){
    if(!/^\d+$/.test(id))continue
    try{
     const found=match(await call(id+'?fields=id,username',{headers}))
     if(found)return found
    }catch{}
   }
   return {username:'',reason:names.size?'A Meta retornou '+[...names].slice(0,8).join(', ')+', mas não @'+handle+'.':'Não foi possível identificar a conta autorizada do Instagram.'}
  }
 }
}
