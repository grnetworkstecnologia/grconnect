const $=s=>document.querySelector(s),nav=[...document.querySelectorAll('nav button')],brand=$('#brand'),view=$('#view'),form=$('#edit'),dialog=$('dialog'),v=$('video'),up=$('#upload'),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let db,page=2,filter=0,post,url,busy=false,timer
function msg(x){clearTimeout(timer);$('#notice').textContent=x;$('#notice').hidden=false;timer=setTimeout(()=>$('#notice').hidden=true,4000)}
async function api(data,upload=false){
 const r=await fetch(upload?'/upload':'/api',data?{method:'POST',headers:{'X-GR':'1'},body:upload?data:JSON.stringify(data)}:{})
 if(r.status===401)location.replace('/');const x=await r.json();if(!r.ok)throw Error(x);return x
}
const stamp=s=>s?s.slice(0,10).split('-').reverse().join('/')+' · '+s.slice(11,16):'Sem data'
const badge=p=>waiting(p)?'<b class="yes">Programado</b>':p.approved?'<b class="yes">Aprovado</b>':'<b>Rascunho</b>'
const waiting=p=>p.auto&&(p.targets||[]).some(id=>!['published','inbox'].includes(db.sends.find(s=>s.key===p.id+':'+id)?.state))
const late=p=>waiting(p)&&Date.parse(p.when+':00-03:00')+3600000<Date.now()
const sends=p=>(waiting(p)?'<span>'+(late(p)?'O horário programado passou sem concluir. Confira e envie pelo botão.':'Envio automático: '+stamp(p.when)+', horário de Brasília')+'</span>':'')+(p.targets||[]).map(id=>{
 const a=db.accounts.find(a=>a.id===id);if(!a||!['Instagram','YouTube','LinkedIn','TikTok'].includes(a.net))return ''
 const s=db.sends.find(s=>s.key===p.id+':'+id),b=t=>'<button class="primary" data-act="publish" data-post="'+p.id+'" data-key="'+id+'">'+t+'</button>'
 if(s?.busy)return '<span>Enviando ao '+a.net+'…</span>'
 if(s?.state==='published')return s.permalink?'<a target="_blank" rel="noreferrer" href="'+esc(s.permalink)+'">Publicado no '+a.net+' ↗</a>'+(s.error?'<span>'+esc(s.error)+'</span>':''):'<span>Publicado</span>'
 if(s?.state==='inbox')return '<span>'+(s.error?esc(s.error):'O vídeo está nas notificações do app do TikTok. Cole a legenda e publique por lá.')+'</span><button data-act="copy" data-post="'+p.id+'">Copiar legenda</button>'+b('Já publiquei, conferir')
 if(s?.state==='publish_uncertain')return '<span>Resultado não confirmado. Confira o '+a.net+'.</span>'+b('Conferir')
 return (s?.state==='failed'?'<span>Não publicado. '+esc(s.error)+'</span>':'')+(p.approved&&a.connected&&a.publish?b((a.net==='TikTok'?'Enviar ao app do TikTok':'Publicar no '+a.net)+' @'+esc(a.handle)):'')
}).join('')
let poll
function watch(){clearTimeout(poll);if(db.sends.some(s=>s.busy))poll=setTimeout(async()=>{try{db=await api();if(!dialog.open&&!box.open)draw();else watch()}catch{watch()}},5000)}
async function publish(p,a){
 const s=db.sends.find(s=>s.key===p.id+':'+a.id)
 if(!['publish_uncertain','inbox'].includes(s?.state)&&!confirm((a.net==='TikTok'?'Enviar agora para o app do TikTok de':'Publicar agora no '+a.net)+' @'+a.handle+'?\n\n'+(a.net==='TikTok'?'O vídeo chega nas notificações do app. Você cola a legenda e publica por lá.\n\n':'')+(a.net==='YouTube'?p.title+'\n\nVisível para todos e declarado como não feito para crianças.\n\n':'')+p.caption))return
 try{const r=await fetch('/publish',{method:'POST',headers:{'X-GR':'1'},body:JSON.stringify({id:p.id,rev:p.rev,account:a.id})}),x=await r.json();if(!r.ok)throw Error(x);db=await api();draw()}catch(e){msg(e.message)}
}
function draw(){
 watch()
 selectors();nav.forEach((b,i)=>b.classList.toggle('on',page===i))
 let list=db.posts.filter(p=>(!brand.value||p.brand===brand.value)&&(!selected||p.targets?.includes(selected))),h='<h1>'+['Conteúdos','Planejamento','Painel de contas','Histórico','Anúncios'][page]+'</h1><p>'+['Revise os vídeos e prepare as próximas publicações.','Horário de Brasília. Só o que está como Programado é enviado sozinho. As outras datas são lembretes.','Gerencie perfis e acompanhe o conteúdo de cada marca.','Alterações e aprovações internas, em horário de Brasília.','Números do Meta Ads, só para leitura. Nada aqui altera verba ou anúncio.'][page]+'</p>'
 const edit=p=>'<button data-id="'+p.id+'">Revisar ↗</button>'
 let body=''
 if(!page){
 let groups=[list,list.filter(p=>!p.approved),list.filter(p=>p.approved),list.filter(p=>!p.targets?.length)]
 h+='<div class="filters">'+groups.map((g,i)=>'<button data-tab="'+i+'" class="'+(i===filter?'on':'')+'">'+['Todos','Rascunhos','Aprovados','Sem perfil'][i]+' · '+g.length+'</button>').join('')+'</div>'
 body=groups[filter].map(p=>'<article><button class="pic" data-id="'+p.id+'">'+(!p.media?'🎬':'<video muted preload="metadata" src="/media/'+p.media+'.mp4#t=0.2"></video>')+badge(p)+'<em>▶</em></button><section><small>'+esc(p.brand.toUpperCase())+'</small><h3>'+esc(p.title)+'</h3><p>'+p.nets.map(n=>{const a=db.accounts.filter(a=>a.net===n&&p.targets?.includes(a.id));return n+(a.length?' '+a.map(z=>'@'+esc(z.handle)).join(', '):'')}).join(' · ')+'</p><footer>'+stamp(p.when)+edit(p)+'</footer><div class="send">'+sends(p)+'</div></section></article>').join('')
 if(body)body='<div class="grid">'+body+'</div>'
 }else if(page===1)body=list.slice().sort((a,b)=>(a.when||'z').localeCompare(b.when||'z')).map(p=>'<div class="row"><div><small>'+stamp(p.when)+'</small><h3>'+esc(p.title)+'</h3>'+esc(p.brand)+'</div>'+badge(p)+edit(p)+'</div>').join('')
 else if(page===2)body=dash(list)
 else if(page===4)body=adsView()
 else body=list.flatMap(p=>p.history.map(e=>({...e,p}))).sort((a,b)=>b.at.localeCompare(a.at)).map(({p,label,at})=>'<div class="row"><div>'+label+' · '+new Date(at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})+'<h3>'+esc(p.title)+'</h3></div>'+edit(p)+'</div>').join('')
 view.innerHTML=h+(body||'<div class="row">Nenhum registro nesta seleção.</div>')
}
function openEdit(p){
 const a=db.accounts.find(a=>a.id===selected);post=p||{brand:a?.brand||brand.value||db.brands[0],nets:[a?.net||'Instagram'],targets:a?[a.id]:[]};form.reset();$('#error').textContent=''
 $('h2').textContent=p?'Revisar conteúdo':'Novo conteúdo'
 for(const k of ['brand','title','caption','when'])form.elements[k].value=post[k]||''
 $('#targets').innerHTML=db.nets.map(n=>'<label><input type="checkbox" name="nets" value="'+n+'" '+(post.nets.includes(n)?'checked':'')+'> '+n+'</label>').join('')
 picker(post.targets||[]);v.hidden=!post.media;if(post.media)v.src='/media/'+post.media+'.mp4';dialog.showModal()
}
up.onchange=()=>{if(url)URL.revokeObjectURL(url);if(up.files[0]){v.src=url=URL.createObjectURL(up.files[0]);v.hidden=false}else if(post.media)v.src='/media/'+post.media+'.mp4';else v.hidden=true}
dialog.onclose=()=>{v.pause();v.removeAttribute('src');v.load();if(url)URL.revokeObjectURL(url)}
dialog.oncancel=e=>{if(busy)e.preventDefault()}
$('#close').onclick=()=>dialog.close()
form.onsubmit=async e=>{
 e.preventDefault();if(busy)return
 const f=new FormData(form),x={...post,targets:f.getAll('targets'),nets:f.getAll('nets'),approved:['ok','auto'].includes(e.submitter?.value),auto:e.submitter?.value==='auto'}
 for(const k of ['brand','title','caption','when'])x[k]=f.get(k)
 if(x.auto){const to=db.accounts.filter(a=>x.targets.includes(a.id));if(!confirm('Programar o envio automático para '+stamp(x.when)+'?\n\n'+(to.map(a=>a.net+' @'+a.handle).join('\n')||'Nenhum perfil escolhido')+'\n\nNo horário, sai público e sem nova confirmação.'+(to.some(a=>a.net==='TikTok')?' No TikTok, o vídeo chega no app e você publica por lá.':'')))return}
 if(!x.nets.length){$('#error').textContent='Escolha uma rede.';return}
 busy=true;form.querySelectorAll('button,input,textarea,select').forEach(b=>b.disabled=true)
 try{
 $('#error').textContent='Salvando…'
 if(up.files[0]){if(up.files[0].size>300*1024**2)throw Error('Máximo de 300 MB');x.media=await api(up.files[0],true)}
 delete x.history
 const result=await api(x);db.posts=[result,...db.posts.filter(p=>p.id!==result.id)]
 dialog.close();if(!result.targets.includes(selected))selected='';if(brand.value)brand.value=result.brand;page=filter=0;draw();msg(x.auto?'Envio programado.':x.approved?'Aprovado. Use Publicar para enviar.':'Rascunho salvo.')
 }catch(err){$('#error').textContent=err.message}finally{busy=false;form.querySelectorAll('button,input,textarea,select').forEach(b=>b.disabled=false)}
}
let selected=''
const accountSelect=$('#profile'),box=$('#accountBox'),af=$('#accountForm')
const all=()=>db.accounts.filter(a=>!brand.value||a.brand===brand.value)
function selectors(){
 if(!all().some(a=>a.id===selected))selected=''
 accountSelect.innerHTML='<option value="">Todas as contas</option>'+all().map(a=>'<option value="'+a.id+'">'+a.net+' · @'+esc(a.handle)+'</option>').join('')
 accountSelect.value=selected
}
function picker(ids){
 const accounts=db.accounts.filter(a=>a.brand===form.elements.brand.value)
 $('#pick').innerHTML=accounts.length?'<legend>Perfis de destino</legend>'+accounts.map(a=>'<label><input type="checkbox" name="targets" value="'+a.id+'" '+(ids.includes(a.id)?'checked':'')+'> '+a.net+' · @'+esc(a.handle)+(a.connected?'':' · pendente')+'</label>').join(''):'Nenhum perfil cadastrado para esta marca.'
}
form.elements.brand.onchange=()=>picker([])
$('#pick').onchange=()=>{for(const a of db.accounts)if($('#pick input[value="'+a.id+'"]')?.checked)$('#targets input[value="'+a.net+'"]').checked=true}
$('#targets').onchange=()=>{for(const a of db.accounts){let e=$('#pick input[value="'+a.id+'"]');if(e&&!$('#targets input[value="'+a.net+'"]').checked)e.checked=false}}
accountSelect.onchange=()=>{selected=accountSelect.value;filter=0;draw()}
function dash(list){
 const accounts=all().filter(a=>!selected||selected===a.id)
 const stats=[['Perfis',accounts.length],['Conectados',accounts.filter(a=>a.connected).length],['Rascunhos',list.filter(p=>!p.approved).length],['Aprovados',list.filter(p=>p.approved).length]]
 return '<div class="stats">'+stats.map(([k,n])=>'<article>'+k+'<strong>'+n+'</strong></article>').join('')+'</div><header><h2>Perfis sociais</h2><button data-act="add">＋ Adicionar conta</button></header>'+
 '<div class="people">'+(accounts.map(a=>{
 const n=list.filter(p=>p.targets?.includes(a.id)).length
 return '<article class="person"><header><i class="'+a.net+'">'+a.net.slice(0,2)+'</i><div><small>'+esc(a.brand)+'</small><h3>@'+esc(a.handle)+'</h3></div></header><p>'+a.net+(a.name?' · '+esc(a.name):'')+'<br>'+n+(n===1?' conteúdo vinculado':' conteúdos vinculados')+'</p><b class="'+(a.connected?'yes':'')+'">'+(a.connected?(a.publish?'Conectada':'Só leitura'):a.expires?'Expirada':'Sem autorização')+'</b><footer>'+(a.connected&&!a.publish?'<button class="primary" data-act="connect" data-key="'+a.id+'">Autorizar publicação ↗</button>':'')+'<button data-act="show" data-key="'+a.id+'">Conteúdos</button><button class="'+(a.connected?'off':'primary')+'" data-act="'+(a.connected?'disconnect':'connect')+'" data-key="'+a.id+'">'+(a.connected?'Desconectar':'Conectar ↗')+'</button></footer></article>'
 }).join('')||'<div class="row">Adicione um perfil para organizar seus conteúdos.</div>')+'</div>'+
 '<p>O cadastro organiza os conteúdos. Cada rede precisa autorizar o acesso separadamente.</p>'+
 (!selected&&list.some(p=>!p.targets?.length)?'<button data-act="free">Ver conteúdos sem perfil · '+list.filter(p=>!p.targets?.length).length+' →</button>':'')
}
async function accountAPI(data){
 const r=await fetch('/accounts',{method:'POST',headers:{'X-GR':'1'},body:JSON.stringify(data)})
 const x=await r.json();if(!r.ok)throw Error(x);return x
}
async function reloadProfiles(){db=await api();draw()}
function showBox(action,a){
 af.reset()
 $('#problem').textContent=''
 $('#fields').hidden=action!=='add'
 af.elements.handle.required=action==='add'
 $('#action').hidden=false
 af.dataset.key=a?.id||'';af.dataset.mode=action
 af.elements.brand.innerHTML=form.elements.brand.innerHTML
 af.elements.brand.value=brand.value||db.brands[0]
 af.elements.net.innerHTML=(page===4?['Meta Ads']:db.nets).map(n=>'<option>'+n+'</option>').join('')
 af.elements.handle.placeholder=page===4?'Número da conta de anúncios':'@perfil'
 $('#heading').textContent=a?a.net+(a.net==='Meta Ads'?' · conta ':' · @')+a.handle:'Adicionar conta'
 $('#action').textContent=action==='add'?'Cadastrar perfil':action==='disconnect'?'Desconectar':'Entrar com '+(a.net==='YouTube'?'Google':a.net==='Meta Ads'?'Facebook':a.net)+' ↗'
 $('#info').textContent=action==='add'?'Informe o nome de usuário. A autorização é feita depois, no site da rede.':action==='disconnect'?'Remover o acesso salvo no GRConnect? Os conteúdos serão mantidos. Para revogar a permissão na rede, use as configurações da própria rede.':a.net==='YouTube'?'Na janela do Google, escolha a conta e o canal indicado e marque todas as permissões. O GRConnect não recebe sua senha.':a.net==='LinkedIn'?'Na janela do LinkedIn, entre no seu perfil e permita. O GRConnect não recebe sua senha.':a.net==='TikTok'?'Na janela do TikTok, entre na conta indicada e marque todas as permissões. O GRConnect não recebe sua senha.':a.net==='Meta Ads'?'Na janela da Meta, entre com o Facebook que administra a conta de anúncios e permita. O acesso é só de leitura e o GRConnect não recebe sua senha.':'Na janela da Meta, escolha Instagram e autorize somente o perfil profissional indicado. O GRConnect não recebe sua senha.'
 if(action==='connect'&&!db.ready[a.net]){
 $('#info').textContent=a.net==='Facebook'?'A publicação no Facebook ainda não existe no GRConnect. Você pode organizar rascunhos neste perfil.':'Para conectar '+a.net+', preencha os dados do seu aplicativo no arquivo .env e reinicie. O passo a passo está em docs/CONECTAR-REDES.md. Enquanto isso, este perfil já aceita rascunhos.'
 $('#action').hidden=true
 }
 box.showModal()
}
$('#dismiss').onclick=()=>box.close()
af.onsubmit=async e=>{
 e.preventDefault()
 let win
 try{
 const id=af.dataset.key,mode=af.dataset.mode
 if(mode==="connect"){if($("#action").hidden)return;
 win=window.open('about:blank','_blank','popup,width=540,height=730')
 if(!win){location.assign(await accountAPI({id,action:'begin'}));return}
 win.opener=null
 win.location.replace(await accountAPI({id,action:'begin'}))
 const until=Date.now()+600000
 const t=setInterval(async()=>{if(win.closed||Date.now()>until){clearInterval(t);await reloadProfiles()}},1200)
 }else if(mode==='add'){
 const x=Object.fromEntries(new FormData(af))
 await accountAPI({...x,action:'add'});selected='';if(brand.value)brand.value=x.brand
 await reloadProfiles();msg('Perfil cadastrado. A autorização é separada.')
 }else if(mode==='disconnect'){await accountAPI({id,action:'disconnect'});await reloadProfiles()}
 box.close()
 }catch(e){win?.close();$('#problem').textContent=e.message}
}
view.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return
 const a=[...db.accounts,...db.ads].find(a=>a.id===b.dataset.key)
 if(b.dataset.act==='period'){period=b.dataset.key;draw()}
 else if(b.dataset.act==='publish')publish(db.posts.find(p=>p.id===b.dataset.post),a)
 else if(b.dataset.act==='copy')navigator.clipboard.writeText(db.posts.find(p=>p.id===b.dataset.post).caption).then(()=>msg('Legenda copiada.'),()=>msg('Não foi possível copiar. Abra Revisar.'))
 else if(b.dataset.act==='show'||b.dataset.act==='free'){selected=a?.id||'';page=0;filter=a?0:3;draw()}
 else showBox(b.dataset.act,a)
})

let period='maximum',report={}
const money=(n,c='BRL')=>n.toLocaleString('pt-BR',{style:'currency',currency:c}),int=n=>n.toLocaleString('pt-BR'),dm=s=>s.slice(8,10)+'/'+s.slice(5,7)
const states={ACTIVE:'Ativo',PAUSED:'Pausado',CAMPAIGN_PAUSED:'Campanha pausada',ADSET_PAUSED:'Conjunto pausado',PENDING_REVIEW:'Em análise',IN_PROCESS:'Processando',PREAPPROVED:'Pré-aprovado',DISAPPROVED:'Reprovado',WITH_ISSUES:'Com problema',PENDING_BILLING_INFO:'Falta pagamento',ARCHIVED:'Arquivado',DELETED:'Excluído'}
const state=s=>'<b class="'+(s==='ACTIVE'?'yes':'')+'">'+esc(states[s]||s)+'</b>'
function adsView(){
 const list=db.ads.filter(a=>!brand.value||a.brand===brand.value)
 return '<header><div class="filters">'+[['maximum','Tudo'],['today','Hoje'],['yesterday','Ontem'],['last_7d','7 dias']].map(([k,t])=>'<button data-act="period" data-key="'+k+'" class="'+(k===period?'on':'')+'">'+t+'</button>').join('')+'</div><button data-act="add">＋ Conta de anúncios</button></header>'+
 (list.map(a=>'<section class="ads"><header><div><small>'+esc(a.brand)+'</small><h2>'+esc(a.name||'Conta '+a.handle)+'</h2></div><footer><b class="'+(a.connected?'yes':'')+'">'+(a.connected?'Conectada':a.expires?'Expirada':'Sem autorização')+'</b><button class="'+(a.connected?'off':'primary')+'" data-act="'+(a.connected?'disconnect':'connect')+'" data-key="'+a.id+'">'+(a.connected?'Desconectar':'Conectar ↗')+'</button></footer></header>'+(a.connected?adsBody(a):'<p>Conecte para ver gasto, cliques e vendas.</p>')+'</section>').join('')||'<div class="row">Nenhuma conta de anúncios nesta marca.</div>')
}
function adsBody(a){
 const k=a.id+period,r=report[k]
 if(!r||r.t<Date.now()-300000&&!r.wait){
 report[k]={...r,wait:true,t:Date.now()}
 fetch('/ads?id='+a.id+'&period='+period).then(async x=>{const d=await x.json();if(!x.ok)throw Error(d);report[k]={d,t:Date.now()}}).catch(e=>{report[k]={d:r?.d,error:e.message||'Sem resposta do painel.',t:Date.now()}}).finally(()=>{if(page===4&&!box.open)draw()})
 }
 const {d,error}=report[k]
 if(!d)return error?'<p role="alert">'+esc(error)+'</p>':'<p>Buscando os números na Meta…</p>'
 const c=d.conta.moeda,t=d.total,m=n=>money(n,c),per=(x,y)=>y?m(x/y):'·',top=Math.max(...d.dias.map(x=>x.gasto),.01)
 return (error?'<p role="alert">'+esc(error)+' Mostrando os últimos números recebidos.</p>':'')+(d.conta.ativa?'':'<p role="alert">A conta de anúncios não está ativa na Meta.</p>')+
 '<div class="stats">'+[['Gasto',m(t.gasto)],['Vendas',int(t.compras)],['Custo por venda',per(t.gasto,t.compras)],['Cliques no link',int(t.cliques)],['Custo por clique',per(t.gasto,t.cliques)],['Visitas à página',int(t.visitas)],['Foram ao pagamento',int(t.checkouts)],['Pessoas alcançadas',int(t.alcance)]].map(([n,x])=>'<article>'+n+'<strong>'+x+'</strong></article>').join('')+'</div>'+
 d.campanhas.map(p=>'<div class="row"><div><h3>'+esc(p.nome)+'</h3>'+(p.diario?m(p.diario)+' por dia':'')+(p.inicio?' · de '+dm(p.inicio):'')+(p.fim?' a '+dm(p.fim):'')+'</div>'+(p.status==='ACTIVE'&&Date.parse(p.inicio)>Date.now()?'<b>Começa em '+dm(p.inicio)+'</b>':state(p.status))+'</div>'+
 (p.anuncios.length?'<div class="wide"><table><tr><th>Anúncio</th><th>Situação</th><th>Gasto</th><th>Impressões</th><th>Cliques</th><th>Vendas</th></tr>'+p.anuncios.map(x=>'<tr><td>'+esc(x.nome)+'</td><td>'+state(x.status)+'</td><td>'+m(x.gasto)+'</td><td>'+int(x.impressoes)+'</td><td>'+int(x.cliques)+'</td><td>'+int(x.compras)+'</td></tr>').join('')+'</table></div>':'')).join('')+
 (d.dias.length?'<h3>Dia a dia</h3>'+d.dias.map(x=>'<div class="day"><span>'+dm(x.dia)+'</span><div><i style="width:'+Math.round(x.gasto/top*100)+'%"></i></div><span>'+m(x.gasto)+' · '+int(x.cliques)+' cliques · '+int(x.compras)+' vendas</span></div>').join(''):'<p>Ainda não há entrega neste período.</p>')+
 '<p>Atualizado às '+new Date(d.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'})+'. A Meta pode levar algumas horas para fechar os números do dia.</p>'
}
setInterval(()=>{if(page===4&&!dialog.open&&!box.open&&!document.hidden)draw()},60000)

api().then(x=>{
 db=x;$('#demo').hidden=!db.demo;$('#logout').hidden=db.demo;form.elements.brand.innerHTML=db.brands.map(n=>'<option>'+esc(n)+'</option>').join('')
 brand.innerHTML='<option value="">Todas as marcas</option>'+form.elements.brand.innerHTML
 nav.forEach((b,i)=>b.onclick=()=>{page=i;filter=0;draw()});brand.onchange=()=>{selected='';filter=0;draw()}
 $('#create').onclick=()=>openEdit()
 $('#logout').onclick=async()=>{await fetch('/sair',{method:'POST',headers:{'X-GR':'1'}});location.replace('/')}
 view.onclick=e=>{const b=e.target.closest('button');if(!b||b.dataset.act)return;if(b.dataset.id)openEdit(db.posts.find(p=>p.id===b.dataset.id));else{filter=+b.dataset.tab;draw()}}
 draw()
}).catch(()=>view.textContent='Falha na conexão. Atualize a página.')
