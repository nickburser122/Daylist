const $=s=>document.querySelector(s)
const modal=$('dialog'),quick=$('#quick'),worker=new Worker('worker.js')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=n=>`<i data-lucide="${n}"></i>`
const paint=()=>lucide.createIcons()
const send=(op,data={})=>worker.postMessage({op,...data})
const date=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
const now=()=>date(new Date())
const shift=(s,n)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return date(d)}
const fmt=(s,o={month:'short',day:'numeric'})=>new Date(s+'T12:00').toLocaleDateString('en-US',o)
const clock=t=>new Date('2000-01-01T'+t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
const when=s=>!s?'No date':s===now()?'Today':s===shift(now(),1)?'Tomorrow':s===shift(now(),-1)?'Yesterday':fmt(s,{weekday:'short',month:'short',day:'numeric'})
const mac=/mac|iphone|ipad/i.test(navigator.platform)

const views={
 today:['Today','sun'],overdue:['Overdue','calendar-clock'],upcoming:['Upcoming','calendar-days'],
 star:['Starred','star'],all:['All tasks','layers'],done:['Completed','circle-check-big'],search:['Search','search']
}
const empties={
 today:['A clear day','Add something, or leave it open.'],
 overdue:['Nothing overdue','You are all caught up.'],
 upcoming:['Nothing coming up','Add a task with a day, like “Friday”.'],
 star:['Nothing starred','Star the tasks that matter most.'],
 done:['Nothing finished yet','Completed tasks collect here.'],
 search:['No matches','Try a shorter word.']
}
const colors=['#668cd1','#9a79cb','#579d80','#d1864e','#d36e85','#698c99']
const colorNames=['Blue','Purple','Green','Orange','Rose','Slate']
const q={view:'today',day:now(),sort:'default',owner:'',term:'',limit:80}
const expanded=new Set(),ignored=new Set()
let model,draft,seq=0,fold=false,timer,searchTimer,staged=false,request=0,adding=null,ticking=false

const opts=(items,sel)=>items.map(([v,label])=>`<option value="${esc(v)}" ${sel===v?'selected':''}>${esc(label)}</option>`).join('')
const actions=(label,del='')=>`<div class="flex actions">${del?`<button type="button" class="danger" data-a="${del}">Delete</button>`:''}<button class="primary">${label}</button></div>`
const field=(label,name,value,type='text')=>`<label>${label}<input type="${type}" name="${name}" value="${esc(value)}"></label>`

function refresh(){send('query',{q,today:now(),seq:++seq})}
function change(data){send('change',data)}
function notify(text,undo=false){
 clearTimeout(timer)
 $('#toast').innerHTML=esc(text)+(undo?'<button data-a="undo">Undo</button>':'')
 timer=setTimeout(()=>$('#toast').replaceChildren(),5500)
}
function go(view,day=now()){
 Object.assign(q,{view,day,owner:'',term:'',limit:80})
 document.body.classList.remove('show')
 fold=false
 refresh()
 window.scrollTo(0,0)
}

worker.onmessage=({data:m})=>{
 if(m.request!==undefined&&m.request!==request)return
 if($('#busy')&&(m.error||m.type==='file'))$('#busy').textContent=''
 if(m.error){
  adding=null
  ticking=false
  if(modal.open){
   $('#err').textContent=m.error
   modal.querySelectorAll('button').forEach(b=>b.disabled=false)
  }else{
   notify(m.error)
   if(model)refresh()
  }
  return
 }
 if(m.type==='view'&&m.seq===seq){model=m;render()}
 if(m.type==='saved'){
  if(m.dialog)modal.close()
  if(m.msg==='Task added'){quick.value='';ignored.clear()}
  if(m.msg)notify(adding||m.msg,m.undo)
  else $('#toast').replaceChildren()
  adding=null
  if(m.all)go('all')
  else if(ticking)setTimeout(refresh,320)
  else refresh()
  ticking=false
 }
 if(m.type==='file'){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(m.file)
  a.download=m.name||`Daylist-${now()}.${m.ext}`
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 if(m.type==='sheets'&&modal.open)dialog('Choose worksheet',`<label>Worksheet<select id="sheet">${opts(m.names.map((n,i)=>[i,n]),0)}</select></label><div class="flex actions"><button data-a="transfer">Back</button><button class="primary" data-a="sheet">Review tasks</button></div>`)
 if(m.type==='preview'&&modal.open){
  staged=true
  const target=m.json?'':`<label>Destination<select id="target">${opts([['',`Use file lists (${m.added} new)`],...model.lists.map(l=>[l.id,l.name])],model.lists.some(l=>l.id===q.view)?q.view:'')}</select></label>`
  dialog('Review import',`<p>${m.count} tasks to add · ${m.skipped} skipped${m.invalid?` · ${m.invalid} unrecognized dates left blank`:''}</p>${m.names.map(t=>`<p class="truncate">${esc(t)}</p>`).join('')}${target}<p>${m.json?`Existing task IDs are skipped. ${m.added} new lists.`:'Existing tasks stay unchanged. Repeated imports create duplicates.'}</p><div class="flex actions"><button data-a="transfer">Back</button><button class="primary" data-a="import" ${m.count||m.json&&m.added?'':'disabled'}>Import ${m.count} tasks</button></div>`)
 }
}
worker.onerror=()=>notify('Could not load local storage. Reload to retry.')

function navItem(id,label,symbol){
 const tail=id==='search'?`<kbd>${mac?'⌘':'Ctrl'} K</kbd>`:model.counts[id]||''
 return `<button data-a="go" data-id="${esc(id)}" class="${q.view===id?'active':''}" ${q.view===id?'aria-current="page"':''}>${symbol}<b class="truncate">${esc(label)}</b><span>${tail}</span></button>`
}

function row(t){
 const list=t.list!==q.view&&model.lists.find(l=>l.id===t.list)
 const due=t.due&&(q.view!=='today'||t.due!==q.day)?t.due:''
 const late=t.due&&t.due<now()&&!t.done
 const stamp=[due?when(due):'',t.time?clock(t.time):''].filter(Boolean).join(', ')
 const owner=t.owner&&t.owner!==model.name&&t.owner!=='Me'?t.owner:''
 const steps=t.sub.length?`<button class="steps" data-a="expand" aria-expanded="${expanded.has(t.id)}">${icon('list-tree')}${t.sub.filter(s=>s.done).length} of ${t.sub.length}${icon(expanded.has(t.id)?'chevron-up':'chevron-down')}</button>`:''
 const meta=[
  stamp?`<span class="${late?'late':''}">${esc(stamp)}</span>`:'',
  list?`<button class="tag" style="--c:${list.color}" data-a="listgo" data-list="${esc(list.id)}"><i class="dot"></i><span class="truncate">${esc(list.name)}</span></button>`:'',
  owner?`<span>${esc(owner)}</span>`:'',
  steps
 ].join('')
 const postpone=!t.done&&t.due<=now()?`<button class="later" data-a="later" aria-label="Move ${esc(t.title)} to tomorrow" title="Move to tomorrow">${icon('sunrise')}</button>`:''
 const subs=expanded.has(t.id)?`<div class="substeps">${t.sub.map((s,i)=>`<div class="subline"><button data-a="sub" data-i="${i}" class="check ${s.done?'done':''}" aria-label="${s.done?'Reopen':'Complete'} ${esc(s.title)}">${icon('check')}</button>${s.done?`<s>${esc(s.title)}</s>`:`<span>${esc(s.title)}</span>`}</div>`).join('')}</div>`:''
 return `<div class="task" data-id="${esc(t.id)}"><div class="row ${t.done?'finished':''}"><button class="check ${t.done?'done':''}" data-a="check" aria-label="${t.done?'Reopen':'Complete'} ${esc(t.title)}">${icon('check')}</button><div class="taskbody"><button class="title" data-a="edit">${esc(t.title)}</button>${meta?`<div class="meta">${meta}</div>`:''}</div>${postpone}<button class="star ${t.star?'on':''}" data-a="star" aria-label="Star ${esc(t.title)}" aria-pressed="${!!t.star}">${icon('star')}</button></div>${subs}</div>`
}

function focusKey(el){
 return el?.dataset?.a?[el.dataset.a,el.closest('[data-id]')?.dataset.id,el.dataset.i,el.dataset.list].join('|'):''
}

function renderNav(){
 const keys=['search','today',...(model.counts.overdue||q.view==='overdue'?['overdue']:[]),'upcoming','star','all','done']
 $('#nav').innerHTML=keys.map(k=>navItem(k,views[k][0],icon(views[k][1]))).join('')
  +`<div class="bar">Lists<button aria-label="Add list" data-a="newlist">${icon('plus')}</button></div>`
  +model.lists.map(l=>navItem(l.id,l.name,`<i class="dot" style="--c:${l.color}"></i>`)).join('')
}

function renderHero(list){
 const {total,completed}=model,v=q.view,agenda=v==='today',today=q.day===now()
 const title=list?.name||(agenda&&!today?fmt(q.day,{weekday:'long'}):views[v]?.[0]||'All tasks')
 const tracked=agenda||!!list||v==='star'||v==='all'
 const tally=!total?'':tracked?`${completed} of ${total} done`:`${total} ${total===1?'task':'tasks'}`
 const line=[agenda?fmt(q.day,{weekday:today?'long':undefined,month:'long',day:'numeric'}):'',tally].filter(Boolean).join(' · ')
 $('#head').innerHTML=`<h1><span class="truncate">${esc(title)}</span>${list?`<button data-a="editlist" aria-label="Edit list">${icon('ellipsis')}</button>`:''}</h1><p>${line||'&nbsp;'}</p>`
 $('#band').hidden=!agenda
 if(agenda){
  const start=shift(q.day,-((new Date(q.day+'T12:00').getDay()+6)%7))
  const days=Array.from({length:7},(_,i)=>{
   const d=shift(start,i),count=model.days[d]||0
   return `<button data-a="day" data-id="${d}" class="day ${q.day===d?'selected':''} ${d===now()?'now':''}" aria-pressed="${q.day===d}" aria-label="${fmt(d,{weekday:'long',month:'long',day:'numeric'})}, ${count} to do">${fmt(d,{weekday:'short'})}<strong>${+d.slice(-2)}</strong><span class="pips">${'<i></i>'.repeat(Math.min(count,3))}</span></button>`
  }).join('')
  $('#week').innerHTML=`<button data-a="prev" aria-label="Previous week">${icon('chevron-left')}</button>${days}<button data-a="next" aria-label="Next week">${icon('chevron-right')}</button>`
 }
 setScene({progress:v==='done'&&total?1:tracked&&total?completed/total:0,planted:completed,color:list?.color})
}

function renderBody(){
 const {rows,total,completed}=model,v=q.view,open=rows.filter(t=>!t.done),done=rows.filter(t=>t.done)
 const parts=[]
 if(v==='search')parts.push(`<input id="search" type="search" class="search" aria-label="Search" placeholder="Search tasks, notes and steps" value="${esc(q.term)}">`)
 if(v==='today'&&q.day===now()&&model.counts.overdue&&!q.owner)parts.push(`<div class="notice"><span>${model.counts.overdue} left from earlier</span><button data-a="go" data-id="overdue">See them</button><button data-a="reschedule"><b>Move to today</b></button></div>`)
 if(v==='overdue'&&total)parts.push('<div class="notice"><span>Start fresh?</span><button data-a="reschedule"><b>Move all to today</b></button></div>')
 if(total||q.owner){
  const filter=model.owners.length>1||q.owner?`<button data-a="filter">${icon('list-filter')}${q.owner?esc(q.owner==='__none'?'Unassigned':q.owner):'Filter'}</button>`:''
  parts.push(`<div class="group"><h2>${v==='done'?'Finished':`${total-completed} to do`}</h2><div class="flex">${total>1?`<button data-a="sort">${icon('arrow-up-down')}${q.sort==='default'?'Sort':'Sorted'}</button>`:''}${filter}</div></div>`)
 }
 parts.push(open.map(row).join(''))
 if(!total){
  const [head,text]=empties[v]||['An empty list','Add the first task.']
  parts.push(`<div class="empty"><h2>${head}</h2><p>${text}</p></div>`)
 }else if(!open.length&&v!=='done'){
  parts.push('<div class="empty"><h2>All done</h2><p>Enjoy the view.</p></div>')
 }
 if(done.length&&v!=='done')parts.push(`<button class="complete" data-a="fold" aria-expanded="${!fold}">${icon(fold?'chevron-right':'chevron-down')}${completed} completed</button>`)
 if(!fold||v==='done')parts.push(done.map(row).join(''))
 if(rows.length<total)parts.push('<button class="more" data-a="more">Show more</button>')
 $('#body').innerHTML=parts.join('')
}

function render(){
 const v=q.view,list=model.lists.find(l=>l.id===v)
 const active=document.activeElement,key=focusKey(active),searching=active?.id==='search',pos=searching?active.selectionStart:0
 renderNav()
 renderHero(list)
 renderBody()
 $('#capture').hidden=['done','search','overdue'].includes(v)
 preview()
 paint()
 if(modal.open)return
 if(v==='search'&&(searching||!q.term)){
  $('#search').focus()
  $('#search').setSelectionRange(pos,pos)
 }else if(key&&!document.contains(active)){
  [...document.querySelectorAll('[data-a]')].find(el=>focusKey(el)===key)?.focus({preventScroll:true})
 }
}

function defaults(){
 return {
  today:now(),lists:model.lists,
  due:q.view==='today'?q.day:q.view==='upcoming'?shift(now(),1):now(),
  list:model.lists.find(l=>l.id===q.view)?.id||'',
  star:q.view==='star'
 }
}
function newTask(values){
 return {id:crypto.randomUUID(),sub:[],notes:'',start:'',time:'',owner:q.owner==='__none'?'':q.owner||model.name,done:false,...values}
}
function preview(){
 if(!model)return
 const raw=quick.value,box=$('#chips')
 box.classList.toggle('hint',!raw.trim())
 if(!raw.trim()){
  ignored.clear()
  const name=(model.lists[0]?.name||'').replace(/\s/g,'')
  box.innerHTML=`<span>Try “Call Sam tomorrow 5pm${name?` #${esc(name)}`:''}”. Add ! to star it.</span>`
  return
 }
 const {task,found}=readTask(raw,defaults(),ignored),list=model.lists.find(l=>l.id===task.list)
 const chip=(kind,label)=>found.includes(kind)?`<button type="button" class="chip" data-a="ignore" data-kind="${kind}" aria-label="${esc(label)}, keep as plain text">${esc(label)}${icon('x')}</button>`:`<span class="chip quiet">${esc(label)}</span>`
 box.innerHTML=chip('due',when(task.due))+(task.time?chip('time',clock(task.time)):'')+(list?chip('list',list.name):'')+(task.star?chip('star','Starred'):'')
 paint()
}
function capture(){
 const raw=quick.value.trim()
 if(!model||!raw){quick.focus();return}
 if(adding)return
 const {task}=readTask(raw,defaults(),ignored)
 adding=`Added · ${when(task.due)}`
 change({a:'task',d:newTask(task)})
}
function focusCapture(){
 if(['done','search','overdue'].includes(q.view))go('today')
 $('#capture').hidden=false
 quick.focus()
}

function dialog(title,html){
 modal.innerHTML=`<div class="bar"><h2>${title}</h2><button data-a="close" aria-label="Close">${icon('x')}</button></div>${html}<div class="danger" role="alert" id="err"></div>`
 paint()
 if(!modal.open)modal.showModal()
 modal.querySelector('[autofocus]')?.focus()
}
function subfield(s={}){
 return `<div class="subline"><input aria-label="Done" type="checkbox" ${s.done?'checked':''}><input placeholder="Step" aria-label="Step" value="${esc(s.title)}"><button type="button" data-a="remove" aria-label="Remove step">${icon('x')}</button></div>`
}
function addStep(){
 $('#subs').insertAdjacentHTML('beforeend',subfield())
 paint()
 $('#subs').lastElementChild.children[1].focus()
}
function editor(t,values={}){
 const {due,list,star}=defaults()
 draft=t||newTask({due,list,star,title:'',...values})
 const d=draft,quickDates=[['Today',now()],['Tomorrow',shift(now(),1)],['Next week',shift(now(),7)],['No date','']]
 dialog(t?'Task':'New task',`<form id="task"><input name="title" class="big" aria-label="Task title" required ${t?'':'autofocus'} placeholder="What needs doing?" value="${esc(d.title)}">
 <div class="picks">${quickDates.map(([label,value])=>`<button type="button" class="chip ${(d.due||'')===value?'':'quiet'}" data-a="setdue" data-val="${value}">${label}</button>`).join('')}</div>
 <div class="grid">${field('Due','due',d.due,'date')}${field('Time','time',d.time,'time')}<label>List<select name="list">${opts([['','No list'],...model.lists.map(l=>[l.id,l.name])],d.list)}</select></label><label class="toggle"><input type="checkbox" name="star" ${d.star?'checked':''}>Starred</label></div>
 <div id="subs">${d.sub.map(subfield).join('')}</div><button type="button" class="ghost" data-a="addsub">${icon('plus')}Add step</button>
 <label>Notes<textarea name="notes">${esc(d.notes)}</textarea></label>
 <details ${d.start||d.owner&&d.owner!==model.name?'open':''}><summary>More</summary><div class="grid">${field('Start date','start',d.start,'date')}<label>Owner<input name="owner" list="owners" value="${esc(d.owner)}"><datalist id="owners">${opts(model.owners.map(n=>[n,n]))}</datalist></label></div></details>
 ${actions(t?'Save':'Add task',t?'delete':'')}</form>`)
}
function listEditor(l){
 const chosen=l?.color||colors[model.lists.length%6]
 dialog(l?'Edit list':'New list',`<form id="list"><input name="name" class="big" aria-label="List name" required autofocus maxlength="45" placeholder="List name" value="${esc(l?.name)}"><fieldset class="swatches"><legend>Color</legend>${colors.map((c,i)=>`<input type="radio" name="color" value="${c}" aria-label="${colorNames[i]}" style="--c:${c}" ${c===chosen?'checked':''}>`).join('')}</fieldset><input type="hidden" name="id" value="${esc(l?.id)}">${actions('Save list',l?'deleteList':'')}</form>`)
}
function settings(){
 dialog('Settings',`<form id="settings">${field('Your name','name',model.name)}<label>Theme<select name="theme">${opts([['system','System'],['light','Day'],['dark','Night']],preference)}</select></label><p>Your tasks stay in this browser. Export a backup before changing devices or clearing browser data.</p><p class="keys"><kbd>N</kbd> New task <kbd>/</kbd> Search <kbd>${mac?'⌘':'Ctrl'} Z</kbd> Undo</p><div class="flex actions">${model.samples?'<button type="button" class="danger" data-a="samples">Remove sample tasks</button>':''}<button class="primary">Save</button></div></form>`)
}
function transfer(){
 request++
 staged=false
 send('cancel')
 dialog('Import & export',`<p>Files stay on this device. You review tasks before adding them.</p>
 <button class="option" data-a="choose">${icon('upload')}Import tasks</button><input hidden type="file" accept=".csv,.xlsx,.md,.markdown,.json" id="file">
 <button class="option" data-a="convert">${icon('arrow-left-right')}Convert CSV to Excel</button><input hidden type="file" accept=".csv" id="convert">
 <details><summary>File formats & Notion exports</summary>
 <p>In Notion, export a database as Markdown & CSV. Unzip it and choose the CSV. Convert keeps all columns as text in an XLSX file without adding tasks.</p>
 <p>To import CSV or XLSX, use Title, Name or Task in the first row. Optional: Status, Owner, List, Start date, Due date, Time, Notes, Starred and Subtasks. Use YYYY-MM-DD and HH:mm. Other columns are ignored.</p>
 <p>Markdown reads checkboxes, nested subtasks and level-two list headings. JSON accepts Daylist backups only. Maximum 20 MB per import. No sync, attachments or native notebooks.</p></details>
 <label>Export<select id="scope">${opts([['','All tasks'],...model.lists.map(l=>[l.id,l.name])],q.view)}</select></label>
 <button class="option" data-a="xlsx">${icon('sheet')}Excel (.xlsx)</button>
 <button class="option" data-a="csv">${icon('table')}CSV for Notion (.csv)</button>
 <button class="option" data-a="md">${icon('list-checks')}Markdown checklist (.md)</button>
 <button class="option" data-a="json">${icon('download')}Task backup (.json)</button>
 <p>Use Markdown for Obsidian or Joplin checklists. Use JSON to keep task details and list colors.</p><p role="status" id="busy"></p>`)
}
function picker(kind){
 const sort=kind==='sort',key=sort?'sort':'owner'
 const items=sort?[['default','Default'],['due','Due date & time'],['star','Starred first'],['title','Task name'],['owner','Owner']]:[['','Everyone'],['__none','Unassigned'],...model.owners.map(n=>[n,n])]
 dialog(sort?'Sort by':'Filter by owner',items.map(([val,n])=>`<button data-a="pick" data-key="${key}" data-val="${esc(val)}" class="option ${q[key]===val?'on':''}">${esc(n)}</button>`).join(''))
}
function markDates(){
 const value=$('#task [name=due]')?.value
 document.querySelectorAll('.picks .chip').forEach(b=>b.classList.toggle('quiet',b.dataset.val!==value))
}

document.addEventListener('click',e=>{
 const b=e.target.closest('[data-a]')
 if(!b||!model)return
 const a=b.dataset.a,id=b.closest('[data-id]')?.dataset.id,t=model.rows.find(t=>t.id===id)
 switch(a){
  case 'panel':document.body.classList.toggle(innerWidth<=800?'show':'closed');break
  case 'go':go(id);break
  case 'listgo':go(b.dataset.list);break
  case 'day':go('today',id);break
  case 'prev':case 'next':go('today',shift(q.day,a==='prev'?-7:7));break
  case 'reschedule':change({a,day:now(),owner:q.owner});break
  case 'details':{
   const raw=quick.value.trim()
   editor(null,raw?readTask(raw,defaults(),ignored).task:{})
   break
  }
  case 'ignore':ignored.add(b.dataset.kind);preview();quick.focus();break
  case 'edit':editor(t);break
  case 'later':change({a:'task',d:{...t,due:shift(now(),1)}});adding='Moved to tomorrow';break
  case 'close':modal.close();break
  case 'check':
   if(b.classList.contains('busy'))break
   b.classList.add('busy')
   b.classList.toggle('done',!t.done)
   b.closest('.row').classList.toggle('finished',!t.done)
   ticking=true
   change({a,id})
   break
  case 'star':case 'sub':change({a,id,i:+b.dataset.i});break
  case 'expand':expanded.has(id)?expanded.delete(id):expanded.add(id);render();break
  case 'fold':fold=!fold;render();break
  case 'more':q.limit+=80;refresh();break
  case 'newlist':listEditor();break
  case 'editlist':listEditor(model.lists.find(l=>l.id===q.view));break
  case 'delete':change({a,id:draft.id});break
  case 'deleteList':if(confirm('Remove this list? Tasks will be kept without a list.'))change({a,id:q.view});break
  case 'addsub':addStep();break
  case 'remove':b.parentNode.remove();break
  case 'setdue':$('#task [name=due]').value=b.dataset.val;markDates();break
  case 'undo':change({a});break
  case 'sort':case 'filter':picker(a);break
  case 'pick':q[b.dataset.key]=b.dataset.val;modal.close();refresh();break
  case 'settings':settings();break
  case 'samples':if(confirm('Remove unedited sample tasks?'))change({a});break
  case 'transfer':transfer();break
  case 'choose':case 'convert':$(a==='choose'?'#file':'#convert').click();break
  case 'sheet':b.disabled=true;send('parse',{request:++request,index:+$('#sheet').value});break
  case 'csv':case 'xlsx':case 'md':case 'json':$('#err').textContent='';send('export',{ext:a,scope:$('#scope').value});break
  case 'import':if(staged){b.disabled=true;change({a,d:{target:$('#target')?.value}})}break
 }
})

document.addEventListener('submit',e=>{
 e.preventDefault()
 const f=e.target
 if(f.id==='capture'){capture();return}
 let d=Object.fromEntries(new FormData(f))
 for(const k in d)d[k]=d[k].trim()
 if(f.id==='task'){
  if(!d.title)return
  if(d.start&&d.due&&d.start>d.due){
   f.querySelector('details').open=true
   $('#err').textContent='Start date must be on or before the due date.'
   return
  }
  const sub=[...f.querySelectorAll('.subline')].map(r=>({title:r.children[1].value.trim(),done:r.children[0].checked})).filter(s=>s.title)
  d={...draft,...d,star:!!d.star,sub}
 }else if(!d.name)return
 if(f.id==='settings'){
  preference=d.theme
  applyTheme()
  try{localStorage.setItem('daylist.theme',preference)}catch{notify('Theme applied for this session only.')}
 }
 change({a:f.id,d})
})

document.addEventListener('input',e=>{
 if(e.target===quick)preview()
 if(e.target.name==='due')markDates()
 if(e.target.id==='search'){
  q.term=e.target.value
  clearTimeout(searchTimer)
  searchTimer=setTimeout(refresh,100)
 }
})

document.addEventListener('change',e=>{
 if(!['file','convert'].includes(e.target.id)||!e.target.files.length)return
 staged=false
 $('#err').textContent=''
 $('#busy').textContent='Reading file…'
 send(e.target.id==='file'?'parse':'convert',{request:++request,file:e.target.files[0]})
 e.target.value=''
})

document.addEventListener('keydown',e=>{
 if(!model||e.isComposing)return
 const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey
 if(modal.open){
  if(key==='enter'&&e.target.matches('#subs input:not([type=checkbox])')&&e.target.value.trim()){e.preventDefault();addStep()}
  return
 }
 if(key==='escape'){
  document.body.classList.remove('show')
  if(e.target===quick)quick.blur()
  else if(q.view==='search')go('today')
  return
 }
 if(mod&&key==='k'){e.preventDefault();go('search');return}
 if(e.target.matches('input,textarea,select'))return
 if(key==='/'){e.preventDefault();go('search')}
 else if(mod&&key==='z'){e.preventDefault();change({a:'undo'})}
 else if(!mod&&key==='n'){e.preventDefault();focusCapture()}
})

modal.addEventListener('close',()=>{
 request++
 if(staged||$('#sheet')||$('#file'))send('cancel')
 staged=false
})

let last=now()
setInterval(()=>{
 if(now()===last)return
 if(q.day===last)q.day=now()
 last=now()
 refresh()
},30000)
paint()
refresh()
