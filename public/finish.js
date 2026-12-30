const {code,state,error}=Object.fromEntries(new URLSearchParams(location.search))
history.replaceState(null,'','/finish')
fetch('/accounts',{method:'POST',headers:{'X-GR':'1'},body:JSON.stringify({code,state,error,action:'finish'})}).then(async r=>{
 const result=await r.json()
 document.body.textContent=r.ok?'Conta conectada. Pode fechar esta janela.':result
 if(r.ok)setTimeout(()=>{window.close();setTimeout(()=>location.replace('/'),700)},1100)
}).catch(()=>document.body.textContent='Não foi possível concluir a conexão.')
