import fs from 'node:fs'
// Endereço por onde você abre o painel. Também define o endereço de retorno das redes.
export const base=()=>{
 const u=new URL(process.env.BASE_URL||'http://127.0.0.1:'+(process.env.PORT||8791))
 const local=['127.0.0.1','localhost'].includes(u.hostname)
 if(u.protocol!=='https:'&&!(u.protocol==='http:'&&local))throw Error('BASE_URL precisa começar com https:// (ou ser http://127.0.0.1).')
 return u.origin
}
export const callback=()=>base()+'/callback'
// Segredo pela variável do .env ou por arquivo (LoadCredential do systemd, em CREDENTIALS_DIRECTORY).
export function secret(name,file){
 if(process.env[name])return process.env[name].trim()
 const f=process.env.CREDENTIALS_DIRECTORY?process.env.CREDENTIALS_DIRECTORY+'/'+file:''
 return f&&fs.existsSync(f)?fs.readFileSync(f,'utf8').trim():''
}
