const form=document.querySelector('form'),error=document.querySelector('#error'),button=document.querySelector('button')
fetch('/entrar').then(r=>r.json()).then(({first})=>{
 document.querySelector('#hint').textContent=first?'Primeiro acesso: digite o código que apareceu no terminal e crie uma senha de pelo menos 10 caracteres.':'Digite a senha do painel.'
 document.querySelector('#codeBox').hidden=!first
 if(first){button.textContent='Criar senha e entrar';form.password.autocomplete='new-password'}
})
form.onsubmit=async e=>{
 e.preventDefault();button.disabled=true;error.textContent=''
 try{
  const r=await fetch('/entrar',{method:'POST',headers:{'X-GR':'1'},body:JSON.stringify({password:form.password.value,code:form.code.value})}),x=await r.json()
  if(!r.ok)throw Error(x)
  location.replace('/')
 }catch(err){error.textContent=err.message;button.disabled=false}
}
