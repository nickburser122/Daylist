const $=s=>document.querySelector(s)
const modal=$('#modal'),focusBox=$('#focus'),pill=$('#pill'),quick=$('#quick')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=n=>`<svg class="lucide" aria-hidden="true"><use href="#i-${n}"/></svg>`
const send=(op,data={})=>worker.postMessage({op,...data})
const date=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
const now=()=>date(new Date())
const shift=(s,n)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return date(d)}
const fmt=(s,o={month:'short',day:'numeric'})=>new Date(s+'T12:00').toLocaleDateString('en-US',o)
const clock=t=>new Date('2000-01-01T'+t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
const when=s=>!s?'No date':s===now()?'Today':s===shift(now(),1)?'Tomorrow':s===shift(now(),-1)?'Yesterday':fmt(s,{weekday:'short',month:'short',day:'numeric',...(s.slice(0,4)!==now().slice(0,4)&&{year:'numeric'})})
const span=m=>m<60?`${m} min`:`${Math.floor(m/60)} h${m%60?` ${m%60} min`:''}`
const mac=/mac|iphone|ipad/i.test(navigator.platform)
const recall=key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
const remember=(key,value)=>{try{value?localStorage.setItem(key,JSON.stringify(value)):localStorage.removeItem(key)}catch{}}

const views={
 today:['Today','sun'],overdue:['Overdue','calendar-clock'],upcoming:['Upcoming','calendar-days'],
 star:['Starred','star'],all:['All tasks','layers'],done:['Completed','circle-check-big'],forest:['Forest','tree'],search:['Search','search']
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
const readOnly=['done','search','overdue','forest']
const q={view:'today',day:now(),sort:'default',owner:'',term:'',limit:80}
const expanded=new Set(),ignored=new Set(),picked=new Set()
const hovers=matchMedia('(hover:hover)').matches
const many=(n,word='task')=>`${n} ${word}${n===1?'':'s'}`
const val=name=>modal.querySelector(`[name="${name}"]`)?.value
let model,draft,batch,seq=0,fold=false,timer,searchTimer,staged=false,request=0,adding=false,dragged='',update,landing=-1,picking=false,lastTick='',out=null,swipe=null

const actions=(label,del='',extra='')=>`<div class="flex actions">${del?`<button type="button" class="danger" data-a="${del}">Delete</button>`:''}${extra}<button class="primary">${label}</button></div>`
const field=(label,name,value)=>`<label>${label}<input name="${name}" autocomplete="off" value="${esc(value)}"></label>`

function refresh(){send('query',{q:{...q,picking},today:now(),seq:++seq})}
function change(data){send('change',data)}
function notify(text,action='',label='Undo'){
 clearTimeout(timer)
 $('#toast').innerHTML=esc(text)+(action?`<button data-a="${action}">${label}</button>`:'')
 timer=setTimeout(()=>$('#toast').replaceChildren(),action==='update'?20000:action?8000:5500)
}
function go(view,day=now()){
 Object.assign(q,{view,day,owner:'',term:'',limit:80})
 document.body.classList.remove('show')
 fold=false
 picking=false
 picked.clear()
 lastTick=''
 refresh()
 window.scrollTo(0,0)
}

worker.onmessage=({data:m})=>{
 if(m.request!==undefined&&m.request!==request)return
 if(m.type==='tick'){tickFocus();return}
 if(m.type==='changed'){refresh();return}
 if($('#busy')&&(m.error||m.type==='file'))$('#busy').textContent=''
 if(m.error){
  adding=false
  if(modal.open){
   $('#err').textContent=m.error
   modal.querySelectorAll('button').forEach(b=>b.disabled=false)
  }else{
   notify(m.error)
   if(model)refresh()
  }
  return
 }
 if(m.type==='view'&&m.seq===seq){
  model=m
  render()
  if(q.view==='today'&&q.day===now()&&!q.owner&&q.sort==='default')remember('daylist.last',{day:q.day,model:{...m,rows:m.rows.slice(0,30)}})
 }
 if(m.type==='saved'){
  if(m.dialog)modal.close()
  if(m.a==='many'&&picking)stopPicking()
  if(m.a==='task'||m.a==='bulk'){
   if(adding||m.a==='task')quick.value=''
   ignored.clear()
   adding=false
  }
  if(m.next)notify(`Done · back ${when(m.next)}`,'undo')
  else if(m.msg)notify(m.msg,m.undo?'undo':'')
  else $('#toast').replaceChildren()
  if(m.all)go('all')
  else if(m.a==='check')setTimeout(refresh,320)
  else refresh()
 }
 if(m.type==='file'){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(m.file)
  a.download=m.name||`Daylist-${now()}.${m.ext}`
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  if(out)finishExport(`Saved ${a.download}`)
 }
 if(m.type==='copy')navigator.clipboard.writeText(m.text).then(()=>finishExport(`Copied ${many(m.count)}`),()=>{
  $('#busy')&&($('#busy').textContent='')
  if(out)paintTally()
  $('#err')&&($('#err').textContent='The browser blocked copying. Save a file instead.')
 })
 if(m.type==='catalog'&&out)exporter(m.items)
 if(m.type==='sheets'&&modal.open)dialog('Choose worksheet',`${control('menu','Worksheet','sheet','0',{items:m.names.map((n,i)=>[String(i),n])})}<div class="flex actions"><button data-a="transfer">Back</button><button class="primary" data-a="sheet">Review tasks</button></div>`)
 if(m.type==='preview'&&modal.open){
  staged=true
  const target=m.json?'':control('menu','Destination','target',model.lists.some(l=>l.id===q.view)?q.view:'',{items:[['',`Use file lists (${m.added} new)`],...listItems()]})
  dialog('Review import',`<p>${m.count} tasks to add · ${m.skipped} skipped${m.invalid?` · ${m.invalid} unrecognized dates left blank`:''}</p>${m.names.map(t=>`<p class="truncate">${esc(t)}</p>`).join('')}${target}<p>${m.json?`Existing task IDs are skipped. ${m.added} new lists.`:'Existing tasks stay unchanged. Repeated imports create duplicates.'}</p><div class="flex actions"><button data-a="transfer">Back</button><button class="primary" data-a="import" ${m.count||m.json&&m.added?'':'disabled'}>Import ${m.count} tasks</button></div>`)
 }
}
const storageFailed=()=>notify('Could not load local storage. Reload to retry.')
worker.onerror=storageFailed

function navItem(id,label,symbol){
 const tail=id==='search'?`<kbd>${mac?'⌘':'Ctrl'} K</kbd>`:model.counts[id]||''
 return `<button data-a="go" data-id="${esc(id)}" class="${q.view===id?'active':''}" ${q.view===id?'aria-current="page"':''}>${symbol}<b class="truncate">${esc(label)}</b><span>${tail}</span></button>`
}

const listItems=()=>model.lists.map(l=>[l.id,l.name,{color:l.color}])

function pickRow(t){
 const on=picked.has(t.id),list=model.lists.find(l=>l.id===t.list)
 return `<div class="task ${on?'picked':''}" data-id="${esc(t.id)}"><button class="row pickrow ${t.done?'finished':''}" data-a="tick" role="checkbox" aria-checked="${on}"><span class="box">${icon('check')}</span><span class="taskbody"><span class="title">${esc(t.title)}</span><span class="meta"><span>${when(t.due)}</span>${list?`<span><i class="dot" style="--c:${esc(list.color)}"></i>${esc(list.name)}</span>`:''}</span></span></button></div>`
}
function row(t){
 if(picking)return pickRow(t)
 const list=t.list!==q.view&&model.lists.find(l=>l.id===t.list)
 const due=t.due&&(q.view!=='today'||t.due!==q.day)?t.due:''
 const late=t.due&&t.due<now()&&!t.done
 const stamp=[due?when(due):'',t.time?clock(t.time):''].filter(Boolean).join(', ')
 const owner=t.owner&&t.owner!==model.name&&t.owner!=='Me'?t.owner:''
 const steps=t.sub.length?`<button class="steps" data-a="expand" aria-expanded="${expanded.has(t.id)}">${icon('list-tree')}${t.sub.filter(s=>s.done).length} of ${t.sub.length}${icon(expanded.has(t.id)?'chevron-up':'chevron-down')}</button>`:''
 const meta=[
  stamp?t.done?`<span>${esc(stamp)}</span>`:`<button class="${late?'late':''}" data-a="redate" aria-haspopup="dialog" aria-label="${esc(stamp)}, change date">${esc(stamp)}</button>`:'',
  t.repeat?`<span>${icon('repeat')}${esc(repeatName(t.repeat,t.anchor||t.due))}</span>`:'',
  list?`<button class="tag" style="--c:${esc(list.color)}" data-a="listgo" data-list="${esc(list.id)}"><i class="dot"></i><span class="truncate">${esc(list.name)}</span></button>`:'',
  owner?`<span>${esc(owner)}</span>`:'',
  t.focus?`<span>${icon('timer')}${span(t.focus)}</span>`:'',
  steps
 ].join('')
 const tool=(a,name,label,symbol)=>`<button class="tool ${a}" data-a="${a}" data-tip="${name}" aria-label="${esc(label)}">${icon(symbol)}</button>`
 const tools=(!t.done&&t.due<=now()?tool('later','Tomorrow',`Move ${t.title} to tomorrow`,'sunrise'):'')+tool('trash','Delete',`Delete ${t.title}`,'trash')+tool('menu','More',`More for ${t.title}`,'ellipsis')
 const subs=expanded.has(t.id)?`<div class="substeps">${t.sub.map((s,i)=>`<div class="subline"><button data-a="sub" data-i="${i}" class="check ${s.done?'done':''}" aria-label="${s.done?'Reopen':'Complete'} ${esc(s.title)}">${icon('check')}</button>${s.done?`<s>${esc(s.title)}</s>`:`<span>${esc(s.title)}</span>`}</div>`).join('')}</div>`:''
 return `<div class="task" data-id="${esc(t.id)}" draggable="${!t.done&&hovers}"><div class="row ${t.done?'finished':''}"><button class="check ${t.done?'done':''}" data-a="check" aria-label="${t.done?'Reopen':'Complete'} ${esc(t.title)}">${icon('check')}</button><div class="taskbody"><button class="title" data-a="edit">${esc(t.title)}</button>${meta?`<div class="meta">${meta}</div>`:''}</div>${tools}<button class="star ${t.star?'on':''}" data-a="star" aria-label="Star ${esc(t.title)}" aria-pressed="${!!t.star}">${icon('star')}</button></div>${subs}</div>`
}

function focusKey(el){
 return el?.dataset?.a?[el.dataset.a,el.closest('[data-id]')?.dataset.id,el.dataset.i,el.dataset.list].join('|'):''
}

function renderNav(){
 const keys=['search','today',...(model.counts.overdue||q.view==='overdue'?['overdue']:[]),'upcoming','star','all','done','forest']
 $('#nav').innerHTML=keys.map(k=>navItem(k,views[k][0],icon(views[k][1]))).join('')
  +`<div class="bar">Lists<button aria-label="Add list" data-a="newlist">${icon('plus')}</button></div>`
  +model.lists.map(l=>navItem(l.id,l.name,`<i class="dot" style="--c:${esc(l.color)}"></i>`)).join('')
}

function renderHero(list){
 const {total,completed,forest}=model,v=q.view,agenda=v==='today',today=q.day===now()
 const title=list?.name||(agenda&&!today?fmt(q.day,{weekday:'long'}):views[v]?.[0]||'All tasks')
 const tracked=agenda||!!list||v==='star'||v==='all'
 const tally=forest?`${forest.total} ${forest.total===1?'tree':'trees'} planted`:!total?'':tracked?`${completed} of ${total} done`:`${total} ${total===1?'task':'tasks'}`
 const jump=agenda?`<button data-a="jump" aria-haspopup="dialog" aria-label="Go to another day">${fmt(q.day,{weekday:today?innerWidth<=800?'short':'long':undefined,month:'long',day:'numeric',year:'numeric'})}${icon('chevron-down')}</button>`:''
 const line=jump+(tally?`<span>${tally}</span>`:'')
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
 if(forest)setScene({progress:Math.min(1,forest.streak/7),planted:forest.total})
 else setScene({progress:v==='done'&&total?1:tracked&&total?completed/total:0,planted:completed,color:list?.color})
}

function renderForest({days,minutes,streak,best}){
 const weeks=26,today=now(),first=shift(today,-((new Date(today+'T12:00').getDay()+6)%7)-(weeks-1)*7)
 let month='',labels='',plots='',planted=0
 for(let w=0;w<weeks;w++){
  const monday=shift(first,w*7),name=fmt(monday,{month:'short'})
  if(name!==month){
   if(w<weeks-1)labels+=`<text x="${w*30}" y="14">${name}${!month||name==='Jan'?` ${monday.slice(0,4)}`:''}</text>`
   month=name
  }
  for(let i=0;i<7;i++){
   const d=shift(monday,i),n=days[d]||0
   if(d>today)break
   planted+=n
   const size=Math.min(.3+n*.07,.62),kind=(w*3+i)%4
   plots+=`<g transform="translate(${w*30} ${24+i*32})" data-note="${fmt(d,{month:'long',day:'numeric',year:'numeric'})}: ${n} done"><rect class="plot ${d===today?'now':''}" width="27" height="29" rx="7"/>${n?`<g class="sprout t${kind}" transform="translate(${13.5-14*size} ${27-44*size}) scale(${size})">${trunk}${crowns[kind%3]}</g>`:''}</g>`
  }
 }
 const stat=(value,label)=>`<div><strong>${value}</strong>${label}</div>`,unit=n=>n===1?'day':'days'
 $('#body').innerHTML=`<div class="stats">${stat(streak,`${unit(streak)} in a row`)}${stat(best,`${unit(best)}, best run`)}${stat(span(minutes),'focused')}</div><div class="plots" tabindex="0" role="region" aria-label="Last six months"><svg viewBox="0 0 ${weeks*30} 248" role="img" aria-label="${planted} tasks finished in the last six months">${labels}${plots}</svg></div><p class="caption">Each square is a day. The more you finish, the taller its tree.</p>`
 $('.plots').scrollLeft=9999
}

function renderBody(){
 if(model.forest){renderForest(model.forest);return}
 const {rows,total,completed}=model,v=q.view,open=rows.filter(t=>!t.done),done=rows.filter(t=>t.done)
 const parts=[]
 if(v==='search')parts.push(`<div class="seek"><input id="search" class="search" inputmode="search" autocomplete="off" aria-label="Search" placeholder="Search tasks, notes and steps" value="${esc(q.term)}">${q.term?`<button data-a="unseek" aria-label="Clear search">${icon('x')}</button>`:''}</div>`)
 if(v==='today'&&q.day===now()&&model.counts.overdue&&!q.owner)parts.push(`<div class="notice"><span>${model.counts.overdue} left from earlier</span><button data-a="go" data-id="overdue">See them</button><button data-a="reschedule"><b>Move to today</b></button></div>`)
 if(v==='overdue'&&total)parts.push('<div class="notice"><span>Start fresh?</span><button data-a="reschedule"><b>Move all to today</b></button></div>')
 if(total||q.owner){
  const filter=model.owners.length>1||q.owner?`<button data-a="filter">${icon('list-filter')}${q.owner?esc(q.owner==='__none'?'Unassigned':q.owner):'Filter'}</button>`:''
  parts.push(`<div class="group"><h2>${v==='done'?'Finished':`${total-completed} to do`}</h2><div class="flex">${total&&!picking?`<button data-a="select">${icon('square-check')}Select</button>`:''}${v==='done'&&total&&!picking?`<button data-a="clear">${icon('trash')}Delete all</button>`:''}${total>1?`<button data-a="sort">${icon('arrow-up-down')}${q.sort==='default'?'Sort':'Sorted'}</button>`:''}${filter}</div></div>`)
 }
 parts.push(open.map(row).join(''))
 if(!total){
  const [head,text]=empties[v]||['An empty list','Add the first task.']
  parts.push(`<div class="empty"><h2>${head}</h2><p>${text}</p></div>`)
 }else if(total===completed&&v!=='done'){
  parts.push('<div class="empty"><h2>All done</h2><p>Enjoy the view.</p></div>')
 }
 if(done.length&&v!=='done')parts.push(`<div class="bar donebar"><button class="complete" data-a="fold" aria-expanded="${!fold}">${icon(fold?'chevron-right':'chevron-down')}${completed} completed</button>${picking?'':`<button class="complete" data-a="clear">${icon('trash')}Delete completed</button>`}</div>`)
 if(!fold||v==='done')parts.push(done.map(row).join(''))
 if(rows.length<total)parts.push('<button class="more" data-a="more">Show more</button>')
 $('#body').innerHTML=parts.join('')
}

function renderTray(){
 const tray=$('#tray'),n=picked.size,off=n?'':'disabled'
 document.body.classList.toggle('picking',picking)
 tray.hidden=!picking
 if(!picking)return
 const act=(a,label,symbol)=>`<button data-a="${a}" ${off}>${icon(symbol)}${label}</button>`
 const full=model.ids?.length&&model.ids.every(id=>picked.has(id))
 tray.innerHTML=`<div class="flex"><button data-a="unselect" aria-label="Stop selecting">${icon('x')}</button><b aria-live="polite">${n} selected</b><button data-a="everything" class="soft">${full?'None':'All'}</button></div><div class="flex acts">${act('manydone','Done','check')}${act('manydate','Date','calendar-days')}${act('manylist','List','layers')}${act('manyexport','Export','download')}${act('manytrash','Delete','trash')}</div>`
}
function startPicking(id){
 picking=true
 picked.clear()
 if(id)picked.add(id)
 lastTick=id||''
 render()
 refresh()
}
function stopPicking(){
 picking=false
 picked.clear()
 lastTick=''
 render()
}
function tick(id,range){
 const order=[...document.querySelectorAll('.task')].map(el=>el.dataset.id),from=order.indexOf(lastTick),to=order.indexOf(id)
 if(range&&from>=0)order.slice(Math.min(from,to),Math.max(from,to)+1).forEach(x=>picked.add(x))
 else picked.has(id)?picked.delete(id):picked.add(id)
 lastTick=id
 render()
}
function trash(t,keyboard=false){
 const all=[...document.querySelectorAll('.task')],i=all.findIndex(el=>el.dataset.id===t.id)
 if(keyboard)landing=i
 all[i]?.classList.add('leaving')
 const title=t.title.length>40?t.title.slice(0,38)+'…':t.title
 change({a:'many',act:'remove',ids:[t.id],label:`Deleted “${title}”`})
}
function moveTo(ids,day){
 change({a:'many',act:'move',ids,day,label:`${ids.length>1?`${many(ids.length)} moved`:'Moved'} ${day?`to ${when(day)}`:'to no date'}`})
}
function pickDate(t,anchor,at){
 openCalendar(anchor,{label:'Change date',value:t.due||'',at,pick:day=>{if(day!==(t.due||''))moveTo([t.id],day)}})
}
function taskMenu(t,anchor,at){
 const items=[
  ['edit','Edit',{icon:'pencil'}],['check',t.done?'Reopen':'Complete',{icon:'check'}],
  ...(t.due!==now()?[['today','Move to today',{icon:'sun'}]]:[]),
  ...(t.due!==shift(now(),1)?[['tomorrow','Move to tomorrow',{icon:'sunrise'}]]:[]),
  ['date','Pick a date…',{icon:'calendar-days'}],['star',t.star?'Remove star':'Star',{icon:'star'}],
  ...(t.done?[]:[['focus','Focus',{icon:'timer'}]]),
  ['select','Select',{icon:'square-check'}],['export','Export this task…',{icon:'download'}],['delete','Delete',{icon:'trash',danger:true}]
 ]
 const run={
  edit:()=>editor(t),check:()=>change({a:'check',id:t.id,done:!t.done}),today:()=>moveTo([t.id],now()),tomorrow:()=>moveTo([t.id],shift(now(),1)),
  date:()=>pickDate(t,anchor,at),star:()=>change({a:'star',id:t.id}),focus:()=>startFocus(t),select:()=>startPicking(t.id),export:()=>openExport([t.id]),delete:()=>trash(t)
 }
 openMenu(anchor,{label:`Actions for ${t.title}`,items,at,command:true,pick:v=>run[v]()})
}

function render(){
 const v=q.view,list=model.lists.find(l=>l.id===v)
 const active=document.activeElement,key=focusKey(active),searching=active?.id==='search',pos=searching?active.selectionStart:0
 renderNav()
 renderHero(list)
 renderBody()
 renderTray()
 $('#capture').hidden=readOnly.includes(v)
 preview()
 if(modal.open||focusBox.open||pop)return
 if(landing>=0){
  const titles=document.querySelectorAll('.task .title')
  titles[Math.min(landing,titles.length-1)]?.focus({preventScroll:true})
  landing=-1
 }else if(v==='search'&&(searching||!q.term)){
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
 return {id:crypto.randomUUID(),sub:[],notes:'',start:'',time:'',repeat:'',owner:q.owner==='__none'?'':q.owner||model.name,done:false,...values}
}
function preview(){
 if(!model)return
 const raw=quick.value,box=$('#chips')
 box.classList.toggle('hint',!raw.trim())
 if(!raw.trim()){
  ignored.clear()
  const name=(model.lists[0]?.name||'').replace(/\s/g,'')
  box.innerHTML=`<span>Try “Call Sam tomorrow 5pm${name?` #${esc(name)}`:''}” or “Stretch every day”.</span>`
  return
 }
 const {task,found}=readTask(raw,defaults(),ignored),list=model.lists.find(l=>l.id===task.list)
 const chip=(kind,label)=>found.includes(kind)?`<button type="button" class="chip" data-a="ignore" data-kind="${kind}" aria-label="${esc(label)}, keep as plain text">${esc(label)}${icon('x')}</button>`:`<span class="chip quiet">${esc(label)}</span>`
 box.innerHTML=chip('due',when(task.due))+(task.time?chip('time',clock(task.time)):'')+(task.repeat?chip('repeat',repeatName(task.repeat,task.due)):'')+(list?chip('list',list.name):'')+(task.star?chip('star','Starred'):'')
}
function capture(){
 const raw=quick.value.trim()
 if(!model||!raw){quick.focus();return}
 if(adding)return
 const {task}=readTask(raw,defaults(),ignored)
 adding=true
 change({a:'task',d:newTask(task),label:`Added · ${when(task.due)}`})
}
function focusCapture(){
 if(readOnly.includes(q.view))go('today')
 $('#capture').hidden=false
 quick.focus()
}
function readLines(input){
 const rows=[]
 let indent=0
 for(const line of input.split(/\r?\n/)){
  const [,space,mark,title]=line.match(/^(\s*)(?:(?:[-*+•]|\d+[.)])\s+)?(?:\[([ xX])\]\s+)?(.*)$/)
  if(!title.trim())continue
  const depth=space.replace(/\t/g,'    ').length,done=/x/i.test(mark||''),parent=rows.at(-1)
  if(parent&&depth>indent)parent.sub.push({title:title.trim(),done})
  else{
   indent=depth
   rows.push(newTask({...readTask(title.trim(),defaults()).task,done}))
  }
 }
 return rows
}
function reviewLines(rows){
 batch=rows
 dialog(`Add ${rows.length} tasks?`,`<ul class="lines">${rows.slice(0,8).map(t=>`<li><b class="truncate">${esc(t.title)}</b><span>${when(t.due)}${t.sub.length?` · ${t.sub.length} ${t.sub.length===1?'step':'steps'}`:''}</span></li>`).join('')}</ul>${rows.length>8?`<p>and ${rows.length-8} more</p>`:''}<div class="flex actions"><button data-a="oneline">Add as one task</button><button class="primary" data-a="bulk" autofocus>Add ${rows.length} tasks</button></div>`)
}

function dialog(title,html,wide=false){
 closePop(false)
 modal.classList.toggle('wide',wide)
 modal.innerHTML=`<div class="bar"><h2>${title}</h2><button data-a="close" aria-label="Close">${icon('x')}</button></div>${html}<div class="danger" role="alert" id="err"></div>`
 if(!modal.open)modal.showModal()
 modal.querySelector('[autofocus]')?.focus()
}
function subfield(s={}){
 return `<div class="subline"><button type="button" class="check ${s.done?'done':''}" data-a="stepdone" role="checkbox" aria-checked="${!!s.done}" aria-label="Step done">${icon('check')}</button><input placeholder="Step" autocomplete="off" aria-label="Step" value="${esc(s.title)}"><button type="button" data-a="remove" aria-label="Remove step">${icon('x')}</button></div>`
}
function addStep(){
 $('#subs').insertAdjacentHTML('beforeend',subfield())
 $('#subs').lastElementChild.querySelector('input').focus()
}
function editor(t,values={}){
 const {due,list,star}=defaults()
 draft=t||newTask({due,list,star,title:'',...values})
 const d=draft,quickDates=[['Today',now()],['Tomorrow',shift(now(),1)],['Next week',shift(now(),7)],['No date','']]
 const repeats=[...new Set(['1d','wd','1w','2w','1m','1y',d.repeat].filter(Boolean))].map(code=>[code,repeatName(code)])
 const focus=t&&!t.done?`<button type="button" class="ghost" data-a="focus">${icon('timer')}Focus</button>`:''
 dialog(t?'Task':'New task',`<form id="task" novalidate><input name="title" class="big" autocomplete="off" aria-label="Task title" ${t?'':'autofocus'} placeholder="What needs doing?" value="${esc(d.title)}">
 <div class="picks">${quickDates.map(([label,value])=>`<button type="button" class="chip ${(d.due||'')===value?'':'quiet'}" data-a="setdue" data-val="${value}">${label}</button>`).join('')}</div>
 <div class="grid">${control('date','Due','due',d.due)}${control('time','Time','time',d.time)}${control('menu','Repeat','repeat',d.repeat||'',{items:[['','Never'],...repeats]})}${control('menu','List','list',d.list||'',{items:[['','No list'],...listItems()]})}</div>
 <button type="button" class="switch" role="switch" aria-checked="${!!d.star}" data-a="switch">${icon('star')}Starred<i></i><input type="hidden" name="star" value="${d.star?'on':''}"></button>
 <div id="subs">${d.sub.map(subfield).join('')}</div><button type="button" class="ghost" data-a="addsub">${icon('plus')}Add step</button>
 <label>Notes<textarea name="notes">${esc(d.notes)}</textarea></label>
 ${reveal('More',`<div class="grid">${control('date','Start date','start',d.start)}<div class="control"><span>Owner</span><div class="combo"><input name="owner" aria-label="Owner" autocomplete="off" value="${esc(d.owner)}"><button type="button" data-a="owners" aria-haspopup="listbox" aria-label="Choose an owner">${icon('chevron-down')}</button></div></div></div>`,!!(d.start||d.owner&&d.owner!==model.name))}
 ${actions(t?'Save':'Add task',t?'delete':'',focus)}</form>`)
 modal.dataset.mode=t?'edit':'new'
}
function saveTask(f){
 const d=Object.fromEntries(new FormData(f))
 for(const k in d)d[k]=d[k].trim()
 if(!d.title){
  $('#err').textContent='Give the task a name.'
  f.querySelector('[name=title]').focus()
  return false
 }
 if(d.repeat&&!d.due)d.due=now()
 if(d.start&&d.due&&d.start>d.due){
  setReveal(f.querySelector('.summary'),true)
  $('#err').textContent='Start date must be on or before the due date.'
  return false
 }
 d.star=!!d.star
 d.sub=[...f.querySelectorAll('.subline')].map(r=>({title:r.querySelector('input').value.trim(),done:r.querySelector('.check').classList.contains('done')})).filter(s=>s.title)
 if(modal.dataset.mode==='new'){change({a:'task',d:{...draft,...d}});return true}
 const before={...draft,star:!!draft.star}
 for(const k in d)if(JSON.stringify(d[k])===JSON.stringify(before[k]??''))delete d[k]
 if(Object.keys(d).length)change({a:'edit',id:draft.id,d})
 else modal.close()
 return true
}
function listEditor(l){
 const chosen=l?.color||colors[model.lists.length%6]
 dialog(l?'Edit list':'New list',`<form id="list" novalidate><input name="name" class="big" autocomplete="off" aria-label="List name" autofocus maxlength="45" placeholder="List name" value="${esc(l?.name)}"><div class="control"><span>Color</span><div class="swatches" role="radiogroup" aria-label="Color">${colors.map((c,i)=>`<button type="button" role="radio" data-a="segment" data-name="color" data-val="${c}" aria-label="${colorNames[i]}" style="--c:${c}" aria-checked="${c===chosen}"></button>`).join('')}</div><input type="hidden" name="color" value="${esc(chosen)}"></div><input type="hidden" name="id" value="${esc(l?.id)}">${actions('Save list',l?'deleteList':'')}</form>`)
}
function settings(){
 const keys=[['N','New task'],['/','Search'],[`${mac?'⌘':'Ctrl'} Z`,'Undo'],['J K','Move through tasks'],['X','Complete'],['T','Move to tomorrow'],['S','Star'],['F','Focus'],['Del','Delete'],['V','Select tasks'],['E','Export']]
 dialog('Settings',`<form id="settings" novalidate>${field('Your name','name',model.name)}${segment('Theme','theme',[['system','System'],['light','Day'],['dark','Night']],preference)}<p>Your tasks stay in this browser. Export a backup before changing devices or clearing browser data.</p>${reveal('Keyboard shortcuts',`<dl class="keys">${keys.map(([k,label])=>`<div><dt><kbd>${k}</kbd></dt><dd>${label}</dd></div>`).join('')}</dl><p>Shift-click a task to start selecting, then Shift-click another to take everything between.</p>`)}<div class="flex actions">${model.samples?'<button type="button" class="danger" data-a="samples">Remove sample tasks</button>':''}<button class="primary">Save</button></div></form>`)
}
function transfer(){
 request++
 staged=false
 send('cancel')
 dialog('Import',`<p>Files stay on this device. You review tasks before adding them.</p>
 <button class="option" data-a="choose">${icon('upload')}Import tasks</button><input hidden type="file" accept=".csv,.xlsx,.md,.markdown,.json" id="file">
 <button class="option" data-a="convert">${icon('arrow-left-right')}Convert CSV to Excel</button><input hidden type="file" accept=".csv" id="convert">
 ${reveal('File formats & Notion exports',`<p>In Notion, export a database as Markdown & CSV. Unzip it and choose the CSV. Convert keeps all columns as text in an XLSX file without adding tasks.</p>
 <p>To import CSV or XLSX, use Title, Name or Task in the first row. Optional: Status, Owner, List, Start date, Due date, Time, Repeat, Notes, Starred and Subtasks. Use YYYY-MM-DD and HH:mm. Other columns are ignored.</p>
 <p>Markdown reads checkboxes, nested subtasks and level-two list headings. JSON accepts Daylist backups only. Maximum 20 MB per import. No sync, attachments or native notebooks.</p>`)}<p role="status" id="busy"></p>`)
}
const exportFields=[['status','Status'],['list','List'],['due','Due date'],['time','Time'],['start','Start date'],['repeat','Repeat'],['owner','Owner'],['star','Starred'],['notes','Notes'],['sub','Steps']]
const exportHelp={xlsx:'A spreadsheet with one row per task.',csv:'Opens in Notion, Google Sheets and most other apps.',md:'A checklist for Obsidian, Joplin or any notes app.',json:'Keeps every detail, so you can import it back later.'}
function openExport(ids){
 const saved=recall('daylist.export')||{},view=q.view
 out={
  ids:ids?new Set(ids):null,items:[],off:new Set(),term:'',state:'all',from:'',to:'',named:false,
  scope:ids?'picked':view==='star'||model.lists.some(l=>l.id===view)?view:'',ext:exportHelp[saved.ext]?saved.ext:'xlsx',
  fields:{table:new Set(Array.isArray(saved.table)?saved.table:exportFields.map(f=>f[0])),md:new Set(Array.isArray(saved.md)?saved.md:['list','sub'])}
 }
 send('catalog')
}
function candidates(){
 const {ids,items,scope,state,from,to}=out,term=out.term.trim().toLowerCase()
 return items.filter(t=>(scope===''||(scope==='picked'?ids.has(t.id):scope==='star'?t.star:scope==='none'?!t.list:t.list===scope))
  &&(state==='all'||(state==='done')===!!t.done)&&(!from||t.due>=from)&&(!to||t.due&&t.due<=to)&&(!term||t.title.toLowerCase().includes(term)))
}
const exportName=()=>`Daylist-${out.scope?`${(choices.scope.find(([v])=>v===out.scope)?.[1]||'').replace(/ \(\d+\)$/,'')}-`:''}${now()}`.replace(/[\\/:*?"<>|\s]+/g,'-')
function exporter(items){
 out.items=items
 const scopes=[...(out.ids?[['picked',`Selected (${out.ids.size})`]]:[]),['','All tasks'],['star','Starred'],...listItems(),['none','No list']]
 dialog('Export',`<form id="export" novalidate><div class="split"><section>
 <div class="grid">${control('menu','Tasks from','scope',out.scope,{items:scopes})}${segment('Show','state',[['all','All'],['open','Open'],['done','Done']],'all')}${control('date','Due from','from','',{empty:'Any day'})}${control('date','Due until','to','',{empty:'Any day'})}</div>
 <input id="find" autocomplete="off" aria-label="Find tasks" placeholder="Find tasks">
 <div class="bar"><b id="tally" role="status"></b><button type="button" class="ghost" data-a="tickall"></button></div><div id="ticks"></div></section>
 <section>${segment('Format','ext',[['xlsx','Excel'],['csv','CSV'],['md','Markdown'],['json','Backup']],out.ext)}<p id="help"></p>
 <div id="fields"></div>
 ${field('File name','name',exportName())}<p role="status" id="busy"></p>
 <div class="flex actions"><button type="button" class="ghost" data-a="copyout">${icon('copy')}Copy</button><button class="primary" id="save"></button></div></section></div></form>`,true)
 paintTicks()
 paintFields()
}
function paintTally(){
 const all=candidates(),n=all.filter(t=>!out.off.has(t.id)).length
 $('#tally').textContent=`${n} of ${all.length} ticked`
 $('#export [data-a=tickall]').textContent=n?'Untick all':'Tick all'
 $('#save').innerHTML=`${icon('download')}Export ${many(n)}`
 $('#save').disabled=!n
 $('#export [data-a=copyout]').disabled=!n
}
function paintTicks(){
 const all=candidates()
 $('#ticks').innerHTML=all.slice(0,200).map(t=>`<button type="button" class="tickrow" role="checkbox" aria-checked="${!out.off.has(t.id)}" data-a="tickout" data-id="${esc(t.id)}"><span class="box">${icon('check')}</span><span class="truncate ${t.done?'struck':''}">${esc(t.title)}</span><small>${t.due?when(t.due):''}</small></button>`).join('')+(all.length>200?`<p>and ${all.length-200} more. Narrow the filters to see them.</p>`:'')||'<p class="none">No tasks match.</p>'
 paintTally()
}
function paintFields(){
 const {ext}=out,set=out.fields[ext==='md'?'md':'table']
 $('#help').textContent=exportHelp[ext]
 $('#export [data-a=copyout]').hidden=ext==='xlsx'
 $('#fields').innerHTML=ext==='json'?'':`<div class="control"><span>Include</span><div class="picks"><span class="chip">Title</span>${exportFields.filter(([k])=>ext!=='md'||k!=='status').map(([k,label])=>`<button type="button" class="chip ${set.has(k)?'':'quiet'}" aria-pressed="${set.has(k)}" data-a="fieldout" data-val="${k}">${label}</button>`).join('')}</div></div>`
}
function runExport(copy=false){
 const ids=candidates().filter(t=>!out.off.has(t.id)).map(t=>t.id),{ext,fields}=out
 if(!ids.length)return
 $('#err').textContent=''
 $('#busy').textContent='Preparing…'
 $('#save').disabled=true
 $('#export [data-a=copyout]').disabled=true
 remember('daylist.export',{ext,table:[...fields.table],md:[...fields.md]})
 const name=(val('name').trim()||exportName()).replace(/[\\/:*?"<>|]+/g,'-').replace(/\.(xlsx|csv|md|json)$/i,'')
 send('export',{ext,ids,copy,name:`${name}.${ext}`,fields:[...fields[ext==='md'?'md':'table']],full:out.scope===''&&ids.length===out.items.length})
}
function finishExport(text){
 modal.close()
 if(picking)stopPicking()
 notify(text)
}
function picker(kind,anchor){
 const sort=kind==='sort',key=sort?'sort':'owner'
 const items=sort?[['default','Default'],['due','Due date & time'],['star','Starred first'],['title','Task name'],['owner','Owner']]:[['','Everyone'],['__none','Unassigned'],...model.owners.map(n=>[n,n])]
 openMenu(anchor,{label:sort?'Sort by':'Filter by owner',items,value:q[key],pick:v=>{q[key]=v;refresh()}})
}
function markDates(){
 const value=$('#task [name=due]')?.value
 document.querySelectorAll('.picks .chip').forEach(b=>b.classList.toggle('quiet',b.dataset.val!==value))
}

let session=recall('daylist.focus'),audio
const minute=60000
const remaining=()=>session.end?Math.max(0,session.end-Date.now()):session.left
const spent=()=>Math.round((session.length-remaining())/minute)
function saveFocus(){
 remember('daylist.focus',session)
 send('timer',{on:!!session?.end})
 paintFocus()
}
function startFocus(t){
 if(!session){
  const length=(recall('daylist.focusLength')||25)*minute
  session={id:t.id,title:t.title,length,end:Date.now()+length,left:0,over:false}
  try{audio||=new AudioContext();audio.resume()}catch{}
 }
 if(!focusBox.open)focusBox.showModal()
 saveFocus()
}
function paintFocus(){
 if(!session){
  if(focusBox.open)focusBox.close()
  pill.hidden=true
  document.title='Daylist'
  return
 }
 const {over,end,title,length}=session
 const buttons=over
  ?`<button data-a="focusstop">Not finished</button><button data-a="focusmore">5 more minutes</button><button class="primary" data-a="focusdone">${icon('check')}Done</button>`
  :`<button data-a="focuspause">${end?'Pause':'Resume'}</button><button data-a="focusstop">Stop</button><button class="primary" data-a="focusdone">${icon('check')}Done</button>`
 focusBox.innerHTML=`<div class="fscene ${over?'full':''}" aria-hidden="true">${sunMarkup}${hill('mid')}<svg class="ftree" viewBox="0 0 28 44">${trunk}${crowns[0]}</svg>${hill('front')}</div><button class="fclose" data-a="focusclose" aria-label="Keep running in the background">${icon('chevron-down')}</button><div class="fbody"><h2>${esc(title)}</h2><p class="ftime" role="timer"></p>${over?'<p>Time’s up. How did it go?</p>':`<div class="picks">${[15,25,50].map(m=>`<button class="chip ${length===m*minute?'':'quiet'}" data-a="focuslength" data-val="${m}" aria-pressed="${length===m*minute}">${m} min</button>`).join('')}</div>`}<div class="flex actions">${buttons}</div></div>`
 tickFocus()
}
function tickFocus(){
 if(!session)return
 const left=remaining()
 if(!left&&!session.over){
  Object.assign(session,{over:true,end:0,left:0})
  chime()
  if(!focusBox.open&&!modal.open)focusBox.showModal()
  saveFocus()
  return
 }
 const s=Math.ceil(left/1000),time=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`
 focusBox.style.setProperty('--p',session.length?1-left/session.length:1)
 const label=focusBox.querySelector('.ftime')
 if(label&&label.textContent!==time)label.textContent=time
 pill.hidden=focusBox.open
 pill.innerHTML=`${icon('timer')}${session.over?'Time’s up':session.end?time:`${time} paused`}`
 pill.setAttribute('aria-label',`Open focus session, ${session.title}`)
 document.title=`${session.over?'Time’s up':time} · ${session.title}`
}
function chime(){
 if(!audio)return
 ;[523,659,784].forEach((pitch,i)=>{
  const tone=audio.createOscillator(),gain=audio.createGain(),at=audio.currentTime+i*.18
  tone.frequency.value=pitch
  gain.gain.setValueAtTime(0,at)
  gain.gain.linearRampToValueAtTime(.16,at+.02)
  gain.gain.exponentialRampToValueAtTime(.001,at+.9)
  tone.connect(gain).connect(audio.destination)
  tone.start(at)
  tone.stop(at+1)
 })
}
function endFocus(done){
 const {id}=session,focus=spent()
 session=null
 saveFocus()
 if(done)change({a:'check',id,done:true,focus})
 else if(focus)change({a:'focus',id,focus})
}

document.addEventListener('click',e=>{
 const touched=!modal.open&&!focusBox.open&&e.target.closest('.task')
 if(model&&touched&&!picking&&(e.shiftKey||e.ctrlKey||e.metaKey)&&!e.target.closest('.tool')){startPicking(touched.dataset.id);return}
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
  case 'later':change({a:'move',id,day:shift(now(),1),label:'Moved to tomorrow'});break
  case 'close':modal.close();break
  case 'control':openControl(b);break
  case 'segment':setControl(b.dataset.name,b.dataset.val);break
  case 'reveal':setReveal(b,b.getAttribute('aria-expanded')!=='true');break
  case 'switch':{
   const on=b.getAttribute('aria-checked')!=='true'
   b.setAttribute('aria-checked',on)
   b.querySelector('input').value=on?'on':''
   break
  }
  case 'stepdone':b.setAttribute('aria-checked',b.classList.toggle('done'));break
  case 'owners':{
   const input=b.previousElementSibling
   openMenu(b,{label:'Owner',items:[...model.owners.map(n=>[n,n]),['','No owner']],value:input.value.trim(),pick:v=>{input.value=v}})
   break
  }
  case 'jump':openCalendar(b,{label:'Go to a day',value:q.day,empty:null,pick:d=>go('today',d)});break
  case 'redate':pickDate(t,b);break
  case 'trash':trash(t);break
  case 'menu':taskMenu(t,b);break
  case 'clear':change({a,q:{...q},today:now()});break
  case 'unseek':
   q.term=''
   $('#search').value=''
   $('#search').focus()
   refresh()
   break
  case 'select':startPicking();break
  case 'unselect':stopPicking();break
  case 'tick':tick(id,e.shiftKey);break
  case 'everything':{
   const ids=model.ids||model.rows.map(t=>t.id),full=ids.every(id=>picked.has(id))
   ids.forEach(id=>full?picked.delete(id):picked.add(id))
   render()
   break
  }
  case 'manydone':change({a:'many',act:'check',ids:[...picked]});break
  case 'manytrash':change({a:'many',act:'remove',ids:[...picked]});break
  case 'manydate':openCalendar(b,{label:'Move selected tasks',pick:day=>moveTo([...picked],day)});break
  case 'manylist':openMenu(b,{label:'Move to list',items:[...listItems(),['','No list']],pick:list=>change({a:'many',act:'list',ids:[...picked],list})});break
  case 'manyexport':openExport([...picked]);break
  case 'export':openExport();break
  case 'tickout':
   out.off.has(id)?out.off.delete(id):out.off.add(id)
   b.setAttribute('aria-checked',!out.off.has(id))
   paintTally()
   break
  case 'tickall':{
   const all=candidates(),some=all.some(t=>!out.off.has(t.id))
   all.forEach(t=>some?out.off.add(t.id):out.off.delete(t.id))
   paintTicks()
   break
  }
  case 'fieldout':{
   const set=out.fields[out.ext==='md'?'md':'table'],key=b.dataset.val
   set.has(key)?set.delete(key):set.add(key)
   b.classList.toggle('quiet',!set.has(key))
   b.setAttribute('aria-pressed',set.has(key))
   break
  }
  case 'copyout':runExport(true);break
  case 'check':
   if(b.classList.contains('busy'))break
   b.classList.add('busy')
   b.classList.toggle('done',!t.done)
   b.closest('.row').classList.toggle('finished',!t.done)
   change({a,id,done:!t.done})
   break
  case 'star':case 'sub':change({a,id,i:+b.dataset.i});break
  case 'expand':expanded.has(id)?expanded.delete(id):expanded.add(id);render();break
  case 'fold':fold=!fold;render();break
  case 'more':q.limit+=80;refresh();break
  case 'newlist':listEditor();break
  case 'editlist':listEditor(model.lists.find(l=>l.id===q.view));break
  case 'delete':change({a,id:draft.id});break
  case 'deleteList':change({a,id:q.view});break
  case 'addsub':addStep();break
  case 'remove':b.parentNode.remove();break
  case 'setdue':setControl('due',b.dataset.val);break
  case 'undo':change({a});break
  case 'update':update?.postMessage('activate');break
  case 'sort':case 'filter':picker(a,b);break
  case 'settings':settings();break
  case 'samples':change({a});break
  case 'transfer':transfer();break
  case 'choose':case 'convert':$(a==='choose'?'#file':'#convert').click();break
  case 'sheet':b.disabled=true;send('parse',{request:++request,index:+val('sheet')});break
  case 'import':if(staged){b.disabled=true;change({a,d:{target:val('target')}})}break
  case 'bulk':b.disabled=true;change({a,d:batch});modal.close();break
  case 'oneline':
   quick.value=batch.map(t=>t.title).join(', ')
   modal.close()
   preview()
   quick.focus()
   break
  case 'focus':
   if(t){startFocus(t);break}
   if(saveTask($('#task'))){
    const title=$('#task [name=title]').value.trim()
    modal.close()
    startFocus({id:draft.id,title})
   }
   break
  case 'focusopen':focusBox.showModal();tickFocus();break
  case 'focusclose':focusBox.close();break
  case 'focuspause':
   if(session.end)Object.assign(session,{left:remaining(),end:0})
   else Object.assign(session,{end:Date.now()+session.left,left:0})
   saveFocus()
   break
  case 'focuslength':{
   const length=b.dataset.val*minute,left=Math.max(0,length-(session.length-remaining()))
   remember('daylist.focusLength',+b.dataset.val)
   Object.assign(session,{length,...(session.end?{end:Date.now()+left}:{left})})
   saveFocus()
   break
  }
  case 'focusmore':
   Object.assign(session,{length:session.length+5*minute,end:Date.now()+5*minute,left:0,over:false})
   saveFocus()
   break
  case 'focusstop':endFocus(false);break
  case 'focusdone':endFocus(true);break
 }
})

document.addEventListener('submit',e=>{
 e.preventDefault()
 const f=e.target
 if(f.id==='capture'){capture();return}
 if(f.id==='task'){saveTask(f);return}
 if(f.id==='export'){runExport();return}
 const d=Object.fromEntries(new FormData(f))
 for(const k in d)d[k]=d[k].trim()
 if(!d.name){
  $('#err').textContent='Type a name first.'
  f.querySelector('[name=name]').focus()
  return
 }
 if(f.id==='settings'){
  preference=d.theme
  applyTheme()
  try{localStorage.setItem('daylist.theme',preference)}catch{notify('Theme applied for this session only.')}
 }
 change({a:f.id,d})
})

document.addEventListener('input',e=>{
 if(e.target===quick)preview()
 if(out&&e.target.closest('#export')){
  const key=e.target.id==='find'?'term':e.target.name
  if(key==='name')out.named=true
  else{
   out[key]=e.target.value
   if(key==='ext')paintFields()
   else paintTicks()
   if(key==='scope'&&!out.named)$('#export [name=name]').value=exportName()
  }
 }
 if(e.target.name==='due')markDates()
 if(e.target.id==='search'){
  q.term=e.target.value
  clearTimeout(searchTimer)
  searchTimer=setTimeout(refresh,60)
 }
})

quick.addEventListener('paste',e=>{
 const input=e.clipboardData?.getData('text/plain')||''
 if(!model||!/\S[^\S\n]*\r?\n\s*\S/.test(input))return
 const rows=readLines(input)
 if(rows.length<2)return
 e.preventDefault()
 if(rows.length>500){notify('Paste up to 500 tasks at a time, or import a file.');return}
 reviewLines(rows)
})

document.addEventListener('change',e=>{
 if(!['file','convert'].includes(e.target.id)||!e.target.files?.length)return
 staged=false
 $('#err').textContent=''
 $('#busy').textContent='Reading file…'
 send(e.target.id==='file'?'parse':'convert',{request:++request,file:e.target.files[0]})
 e.target.value=''
})

function dropTarget(e){
 const b=dragged&&e.target.closest?.('#week .day,#nav [data-id]')
 return b&&(b.matches('.day')||b.dataset.id==='today'||model.lists.some(l=>l.id===b.dataset.id))?b:null
}
function clearDrop(){document.querySelectorAll('.over').forEach(b=>b.classList.remove('over'))}
document.addEventListener('dragstart',e=>{
 const task=e.target.closest?.('.task')
 if(!task)return
 dragged=task.dataset.id
 e.dataTransfer.effectAllowed='move'
 e.dataTransfer.setData('text/plain',task.querySelector('.title').textContent)
 document.body.classList.add('dragging')
})
document.addEventListener('dragover',e=>{
 const b=dropTarget(e)
 if(b)e.preventDefault()
 if(b?.classList.contains('over'))return
 clearDrop()
 b?.classList.add('over')
})
document.addEventListener('drop',e=>{
 const b=dropTarget(e),t=model?.rows.find(t=>t.id===dragged)
 if(!b||!t)return
 e.preventDefault()
 const list=model.lists.find(l=>l.id===b.dataset.id)
 if(list){
  if(t.list!==list.id)change({a:'edit',id:t.id,d:{list:list.id},label:`Moved to ${list.name}`})
  return
 }
 const day=b.matches('.day')?b.dataset.id:now()
 if(t.due!==day)change({a:'move',id:t.id,day,label:`Moved to ${when(day)}`})
})
document.addEventListener('dragend',()=>{
 dragged=''
 clearDrop()
 document.body.classList.remove('dragging')
})

document.addEventListener('keydown',e=>{
 if(!model||e.isComposing||focusBox.open||pop)return
 const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey
 if(modal.open){
  if(key==='enter'&&e.target.id==='find')e.preventDefault()
  if(key==='enter'&&e.target.matches('#subs input:not([type=checkbox])')&&e.target.value.trim()){e.preventDefault();addStep()}
  return
 }
 if(key==='escape'){
  document.body.classList.remove('show')
  if(e.target===quick)quick.blur()
  else if(picking)stopPicking()
  else if(q.view==='search')go('today')
  return
 }
 if(mod&&key==='k'){e.preventDefault();go('search');return}
 if(e.target.matches('input,textarea,select'))return
 if(mod){
  if(key==='a'&&picking){
   e.preventDefault()
   ;(model.ids||model.rows.map(t=>t.id)).forEach(id=>picked.add(id))
   render()
  }
  if(key==='z'&&!e.shiftKey){e.preventDefault();change({a:'undo'})}
  return
 }
 if(e.altKey)return
 if(key==='/'){e.preventDefault();go('search');return}
 if(key==='n'){e.preventDefault();focusCapture();return}
 const task=e.target.closest('.task'),item=task&&model.rows.find(t=>t.id===task.dataset.id)
 if(e.repeat&&['delete','backspace','e','v','f'].includes(key))return
 if(key==='delete'||key==='backspace'){
  if(picking){if(picked.size){e.preventDefault();change({a:'many',act:'remove',ids:[...picked]})}}
  else if(item){e.preventDefault();trash(item,true)}
  return
 }
 if(key==='v'){e.preventDefault();picking?stopPicking():startPicking(item?.id);return}
 if(key==='e'){e.preventDefault();openExport(picking&&picked.size?[...picked]:item?[item.id]:undefined);return}
 if(key==='f'&&item&&!item.done&&!picking){e.preventDefault();startFocus(item);return}
 const step={j:1,k:-1,...(task&&{arrowdown:1,arrowup:-1})}[key]
 if(step){
  const tasks=[...document.querySelectorAll('.task')],next=tasks[task?tasks.indexOf(task)+step:0]
  if(next){e.preventDefault();next.querySelector('button.title,.pickrow').focus()}
  return
 }
 const button={x:'.row .check',t:'[data-a=later]',s:'.star'}[key]
 if(task&&button&&!e.repeat){e.preventDefault();task.querySelector(button)?.click()}
})

modal.addEventListener('close',()=>{
 request++
 if(staged||val('sheet')!==undefined||$('#file'))send('cancel')
 staged=false
 out=null
 closePop(false)
})
modal.addEventListener('cancel',e=>{
 if(!pop)return
 e.preventDefault()
 closePop()
})

document.addEventListener('contextmenu',e=>{
 const el=e.target.closest?.('.task'),t=el&&model?.rows.find(t=>t.id===el.dataset.id)
 if(!t||picking)return
 e.preventDefault()
 endSwipe()
 const box=el.getBoundingClientRect()
 taskMenu(t,el.querySelector('.menu'),e.clientX||e.clientY?{x:e.clientX,y:e.clientY}:{x:box.left+40,y:box.top+40})
})
document.addEventListener('pointerover',e=>{
 const note=e.target.closest?.('[data-note]')?.dataset.note
 if(note&&$('.caption'))$('.caption').textContent=note
})

function endSwipe(){
 if(!swipe)return
 const {el,row}=swipe
 swipe=null
 row.style.transform=''
 el.classList.remove('swiping','armed')
}
document.addEventListener('pointerdown',e=>{
 const row=e.pointerType==='touch'&&!picking&&e.target.closest('.task>.row')
 if(row)swipe={row,el:row.parentNode,x:e.clientX,y:e.clientY,dx:0,on:false}
})
document.addEventListener('pointermove',e=>{
 if(!swipe||e.pointerType!=='touch')return
 const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y
 if(!swipe.on){
  if(Math.abs(dy)>10){swipe=null;return}
  if(dx>-10)return
  swipe.on=true
  swipe.el.classList.add('swiping')
 }
 swipe.dx=Math.min(0,dx)
 swipe.row.style.transform=`translateX(${swipe.dx}px)`
 swipe.el.classList.toggle('armed',swipe.dx<-96)
})
document.addEventListener('pointerup',()=>{
 if(!swipe)return
 const {el,dx}=swipe,t=dx<-96&&model.rows.find(t=>t.id===el.dataset.id)
 endSwipe()
 if(t)trash(t)
})
document.addEventListener('pointercancel',endSwipe)
focusBox.addEventListener('close',()=>{if(session)tickFocus()})
addEventListener('storage',e=>{
 if(e.key!=='daylist.focus')return
 session=recall('daylist.focus')
 send('timer',{on:!!session?.end})
 paintFocus()
})

let last=now()
function rollover(){
 if(now()===last)return
 if(q.day===last)q.day=now()
 last=now()
 refresh()
}
setInterval(rollover,30000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)rollover()})

const cached=recall('daylist.last')
if(cached?.day===now()&&cached.model?.rows){
 model=cached.model
 try{render()}catch{model=undefined}
}
refresh()
if(workerFailed)storageFailed()
if(session)saveFocus()

const params=new URLSearchParams(location.search)
const shared=[...new Set(['title','text','url'].map(k=>params.get(k)?.trim()).filter(Boolean))].join(' ').replace(/\s+/g,' ')
if(shared||params.has('new')){
 for(const k of ['title','text','url','new'])params.delete(k)
 history.replaceState(null,'',location.pathname+(params.size?`?${params}`:'')+location.hash)
 quick.value=shared
 preview()
 quick.focus()
}

if('serviceWorker' in navigator)addEventListener('load',async()=>{
 try{
  const offer=w=>{update=w;notify('A new version is ready',"update",'Reload')}
  const reg=await navigator.serviceWorker.register('sw.js')
  if(reg.waiting&&navigator.serviceWorker.controller)offer(reg.waiting)
  reg.addEventListener('updatefound',()=>{
   const next=reg.installing
   next.addEventListener('statechange',()=>{if(next.state==='installed'&&navigator.serviceWorker.controller)offer(next)})
  })
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(update)location.reload()})
 }catch{}
})
