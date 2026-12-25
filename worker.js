let db,tasks,config,pending,ticker,history=[]
const uid=()=>crypto.randomUUID()
const colors=['#668cd1','#9a79cb','#579d80','#d1864e','#d36e85','#698c99']
const text=x=>typeof x==='string'?x.trim():''
const truth=x=>x===true||/^(yes|true|done|completed?|checked|1|finished)$/i.test(text(x))
const blank={notes:'',owner:'',start:'',due:'',time:'',list:'',repeat:'',star:false,done:false,sub:[]}
const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'})
const haystacks=new WeakMap()
const channel=new BroadcastChannel('daylist')

const date=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
const noon=s=>new Date(s+'T12:00')
const shift=(s,n)=>{const d=noon(s);d.setDate(d.getDate()+n);return date(d)}
const gap=(a,b)=>Math.round((noon(b)-noon(a))/864e5)

function seed(){
 const today=date(new Date())
 config={id:'config',name:'Me',lists:['Work','Personal','Health'].map((name,i)=>({id:uid(),name,color:colors[i]})),version:1}
 return [
  ['Tick this to plant a tree',1,'',true],
  ['Plan the week',0,'14:00',false,['Pick three priorities','Block time for them','Say no to one thing']],
  ['Walk before dark',2,'17:30'],
  ['Open Daylist',1],
  ['Call Sam',1,'17:00'],
  ['Send the invoice',0,'10:00']
 ].map(([title,l,time='',star=false,sub=[]],i)=>({
  ...blank,id:uid(),sample:true,title,list:config.lists[l].id,time,star,owner:config.name,
  sub:sub.map((title,j)=>({title,done:j<1})),due:i<4?today:shift(today,1),done:i===3
 }))
}
function load(){
 return new Promise((resolve,reject)=>{
  const r=db.transaction('items').objectStore('items').getAll()
  r.onerror=()=>reject(r.error)
  r.onsuccess=()=>{
   const all=new Map(r.result.map(t=>[t.id,t]))
   config=all.get('config')
   all.delete('config')
   tasks=all
   resolve()
  }
 })
}
function init(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('daylist',1)
  req.onupgradeneeded=()=>{
   const store=req.result.createObjectStore('items',{keyPath:'id'})
   seed().forEach(t=>store.add(t))
   store.add(config)
  }
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   db=req.result
   db.onversionchange=()=>db.close()
   load().then(resolve,reject)
  }
 })
}
async function sync(){
 await load()
 history=[]
 pending=null
}

function haystack(t){
 let s=haystacks.get(t)
 if(s===undefined){
  s=[t.title,t.notes,t.owner,...t.sub.map(s=>s.title)].join(' ').toLowerCase()
  haystacks.set(t,s)
 }
 return s
}
function growth(today){
 const days={}
 let total=0,minutes=0,streak=0,best=0,run=0,last=''
 for(const t of tasks.values()){
  minutes+=t.focus||0
  if(!t.done)continue
  total++
  if(t.finished){const d=date(new Date(t.finished));days[d]=(days[d]||0)+1}
 }
 for(const d of Object.keys(days).sort()){
  run=last&&shift(last,1)===d?run+1:1
  best=Math.max(best,run)
  last=d
 }
 for(let d=days[today]?today:shift(today,-1);days[d];d=shift(d,-1))streak++
 return {days,total,minutes,streak,best}
}
function matcher(q,today){
 const words=q.term.trim().toLowerCase().split(/\s+/).filter(Boolean)
 const match={
  overdue:t=>t.due&&t.due<today&&!t.done,
  today:t=>t.due===q.day,
  upcoming:t=>t.due>today&&!t.done,
  star:t=>t.star,
  done:t=>t.done,
  all:()=>true,
  forest:()=>false,
  search:t=>words.every(w=>haystack(t).includes(w))
 }[q.view]||(t=>t.list===q.view)
 return t=>!(q.owner&&(q.owner==='__none'?t.owner:t.owner!==q.owner))&&match(t)
}
function query({q,today,seq}){
 const counts={overdue:0,today:0,all:0,star:0,upcoming:0,done:0},days={},rows=[],owners=new Set([config.name]),match=matcher(q,today)
 let completed=0,samples=false
 for(const t of tasks.values()){
  if(t.sample)samples=true
  if(t.owner)owners.add(t.owner)
  if(t.done)counts.done++
  else{
   counts.all++
   if(t.star)counts.star++
   if(t.list)counts[t.list]=(counts[t.list]||0)+1
   if(t.due){
    days[t.due]=(days[t.due]||0)+1
    counts[t.due<today?'overdue':t.due===today?'today':'upcoming']++
   }
  }
  if(match(t)){rows.push(t);if(t.done)completed++}
 }
 const due=t=>(t.due||'9999-12-31')+(t.time||'24:00'),order=(a,b)=>a<b?-1:a>b?1:0,sort=q.sort
 rows.sort((a,b)=>a.done-b.done
  ||(sort==='star'?!!b.star-!!a.star:sort==='title'||sort==='owner'?collator.compare(a[sort]||'',b[sort]||''):0)
  ||(q.view==='done'&&sort==='default'?(b.finished||0)-(a.finished||0):order(due(a),due(b)))
  ||(a.order||0)-(b.order||0)
  ||collator.compare(a.title,b.title))
 postMessage({
  type:'view',seq,counts,days,completed,samples,total:rows.length,rows:rows.slice(0,q.limit),ids:q.picking?rows.map(t=>t.id):null,
  owners:[...owners],name:config.name,lists:config.lists,forest:q.view==='forest'?growth(today):null
 })
}

function store(updates,next){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('items','readwrite'),s=tx.objectStore('items')
  let stale=false
  tx.onabort=()=>reject(Object.assign(new Error(stale?'Data changed in another tab. Try again.':'Unable to save. Check browser storage.'),{stale}))
  tx.oncomplete=resolve
  s.get('config').onsuccess=e=>{
   if(e.target.result?.version!==config.version){stale=true;tx.abort();return}
   for(const [id,t] of updates)t?s.put(t):s.delete(id)
   s.put(next)
  }
 })
}
function advance(from,code,k){
 const n=parseInt(code)*k,unit=code.slice(-1)
 if(unit==='d'||unit==='w')return shift(from,n*(unit==='w'?7:1))
 const [y,m,d]=from.split('-').map(Number),month=m-1+n*(unit==='y'?12:1)
 return date(new Date(y,month,Math.min(d,new Date(y,month+1,0).getDate()),12))
}
function following(t,today){
 const floor=t.due>today?t.due:today
 if(t.repeat==='wd'){
  let d=shift(floor,1)
  while([0,6].includes(noon(d).getDay()))d=shift(d,1)
  return d
 }
 const from=t.anchor||t.due||today
 for(let k=1;;k++){const d=advance(from,t.repeat,k);if(d>floor)return d}
}
function moved(t,due){
 return {...t,due,anchor:t.repeat?t.anchor||t.due:'',start:t.start>due?due:t.start,sample:false,fresh:false}
}
function complete(t,done,updates){
 const item={...t,done,finished:done?Date.now():0,sample:false,fresh:false}
 if(done&&t.repeat){
  const today=date(new Date()),due=following(t,today),id=uid()
  updates.set(id,{
   ...t,id,due,anchor:t.anchor||t.due||today,start:t.start&&t.due?shift(t.start,gap(t.due,due)):'',
   sub:t.sub.map(s=>({...s,done:false})),focus:0,finished:0,order:Date.now(),sample:false,fresh:true
  })
  item.repeat=''
  item.next=id
 }else if(!done&&t.next){
  const next=tasks.get(t.next)
  if(next?.fresh){
   item.repeat=next.repeat
   item.anchor=next.anchor
   updates.set(next.id,null)
  }
  item.next=''
 }
 return item
}

const dialogs=['task','edit','settings','list','delete','deleteList','import','samples']
async function change({a,id,i,d,day,owner,done,focus,label,ids,act,list,q,today}){
 const t=tasks.get(id)
 let next=structuredClone(config),updates=new Map(),msg='',all=false,upcoming=''
 if(a==='undo'){
  const rec=history.at(-1)
  if(!rec)throw Error('Nothing to undo')
  next={...rec.config}
  updates=rec.updates
  all=rec.all
 }else if(a==='reschedule'){
  for(const t of tasks.values())if(!t.done&&t.due&&t.due<day&&(!owner||(owner==='__none'?!t.owner:t.owner===owner)))updates.set(t.id,moved(t,day))
  msg='Moved to today'
 }else if(a==='clear'){
  const match=matcher(q,today)
  for(const t of tasks.values())if(t.done&&match(t))updates.set(t.id,null)
  msg=`${updates.size} finished ${updates.size===1?'task':'tasks'} deleted`
 }else if(a==='many'){
  const items=(ids||[]).map(id=>tasks.get(id)).filter(t=>t&&(act!=='check'||!t.done)),plain={sample:false,fresh:false}
  if(!items.length)throw Error(act==='check'?'Those tasks are already done.':'Those tasks are already gone.')
  for(const t of items){
   if(act==='remove')updates.set(t.id,null)
   else if(act==='check')updates.set(t.id,complete(t,true,updates))
   else if(act==='move')updates.set(t.id,day?moved(t,day):{...t,...plain,due:'',anchor:''})
   else if(act==='list')updates.set(t.id,{...t,...plain,list})
  }
  msg=`${items.length} ${items.length===1?'task':'tasks'} ${{remove:'deleted',check:'completed',move:'moved',list:'moved'}[act]}`
 }else if(a==='settings'){
  next.name=d.name
  for(const t of tasks.values())if(t.owner===config.name)updates.set(t.id,{...t,owner:d.name})
 }else if(a==='list'){
  if(next.lists.some(l=>l.id!==d.id&&l.name.toLowerCase()===d.name.toLowerCase()))throw Error('This list already exists.')
  if(d.id)next.lists=next.lists.map(l=>l.id===d.id?d:l)
  else next.lists.push({...d,id:uid()})
 }else if(a==='deleteList'){
  next.lists=next.lists.filter(l=>l.id!==id)
  for(const t of tasks.values())if(t.list===id)updates.set(t.id,{...t,list:''})
  all=true
  msg='List deleted'
 }else if(a==='samples'){
  for(const t of tasks.values())if(t.sample)updates.set(t.id,null)
  msg='Samples removed'
 }else if(a==='task'){
  updates.set(d.id,{...d,order:Date.now(),sample:false})
  msg='Task added'
 }else if(a==='bulk'){
  const stamp=Date.now()
  d.forEach((t,n)=>updates.set(t.id,{...t,order:stamp+n,finished:t.done?stamp:0,sample:false}))
  msg=`${updates.size} tasks added`
 }else if(a==='import'){
  if(!pending)throw Error('Choose the file again.')
  if(d?.target){
   if(!config.lists.some(l=>l.id===d.target))throw Error('Select a current list.')
   for(const t of pending.rows.values())t.list=d.target
  }else next.lists=pending.lists
  updates=pending.rows
  msg=`${updates.size} tasks imported`
  all=true
 }else if(!t)throw Error('Task not found')
 else if(a==='delete'){
  updates.set(id,null)
  msg='Task deleted'
 }else if(a==='edit'){
  const item={...t,...d,sample:false,fresh:false}
  if('due' in d||'repeat' in d)item.anchor=''
  updates.set(id,item)
  msg='Task updated'
 }else if(a==='move'){
  updates.set(id,moved(t,day))
  msg='Task moved'
 }else if(a==='check'){
  if(!!t.done===done){postMessage({type:'saved',a,msg:''});return}
  const item=complete(t,done,updates)
  if(focus)item.focus=(t.focus||0)+focus
  updates.set(id,item)
  if(done&&item.next)upcoming=updates.get(item.next)?.due||''
  msg=done?'Task completed':'Task reopened'
 }else if(a==='focus'){
  updates.set(id,{...t,focus:(t.focus||0)+focus,sample:false})
  msg=`${focus} min of focus saved`
 }else if(a==='star')updates.set(id,{...t,star:!t.star,sample:false,fresh:false})
 else if(a==='sub')updates.set(id,{...t,sub:t.sub.map((s,j)=>j===i?{...s,done:!s.done}:s),sample:false,fresh:false})
 next.version=config.version+1
 await store(updates,next)
 if(a==='undo')history.pop()
 else{
  history.push({updates:new Map([...updates.keys()].map(id=>[id,tasks.get(id)])),config,all})
  if(history.length>30)history.shift()
 }
 for(const [id,t] of updates)t?tasks.set(id,t):tasks.delete(id)
 config=next
 pending=null
 channel.postMessage('changed')
 postMessage({type:'saved',a,msg:label||msg,next:upcoming,undo:a!=='undo',all,dialog:dialogs.includes(a)})
}
async function apply(m){
 try{await change(m)}
 catch(err){
  if(!err.stale)throw err
  await sync()
  await change(m)
 }
}

function formats(){if(!self.exportFile)importScripts('capture.js','formats.js')}
function csvLib(){if(!self.Papa)importScripts('csv.js')}
async function parse(file,index,request){
 formats()
 pending=null
 if(file?.size>20000000)throw Error('Choose a file up to 20 MB.')
 const ext=file?.name.split('.').pop().toLowerCase(),json=ext==='json'
 const input=file&&ext!=='xlsx'?(await file.text()).replace(/^\ufeff/,''):''
 const lists=structuredClone(config.lists),rows=new Map(),lookup=new Map()
 let data,invalid=0,skipped=0
 function list(name,color){
  name=text(name)
  if(!name)return ''
  let l=lists.find(l=>l.name.toLowerCase()===name.toLowerCase())
  if(!l){
   l={id:uid(),name,color:colors.includes(color)?color:colors[lists.length%colors.length]}
   lists.push(l)
  }
  return l.id
 }
 function day(s){
  s=text(s)
  if(!s)return ''
  let d=new Date(s+'T00:00:00Z')
  if(/^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(d)&&d.toISOString().slice(0,10)===s)return s
  if(/^[A-Za-z]+ \d{1,2}, \d{4}$/.test(s)){
   d=new Date(s+' UTC')
   if(!isNaN(d))return d.toISOString().slice(0,10)
  }
  invalid++
  return ''
 }
 if(json){
  const obj=JSON.parse(input)
  if(obj.format!=='daylist-1'||!Array.isArray(obj.tasks)||!Array.isArray(obj.lists))throw Error('Not a Daylist backup.')
  for(const l of obj.lists)lookup.set(l.id,list(l.name,l.color))
  data=obj.tasks
 }else if(index!==undefined)data=sheetRows(index)
 else if(ext==='xlsx'){
  data=await openBook(file,request)
  if(!data)return
 }else if(ext==='md'||ext==='markdown')data=checklist(input)
 else if(ext==='csv')data=records(csvRows(input))
 else throw Error('Choose CSV, XLSX, Markdown or Daylist JSON.')
 for(const r of data){
  const title=text(r.title||r.name||r.task),id=json?text(r.id):uid()
  if(!title||!id||id==='config'||tasks.has(id)||rows.has(id)){skipped++;continue}
  let sub=r.sub||r.subtasks||[]
  if(typeof sub==='string'){try{sub=JSON.parse(sub)}catch{sub=sub.split(';')}}
  if(!Array.isArray(sub))sub=[]
  sub=sub.map(s=>({title:text(s?.title||s),done:truth(s?.done)})).filter(s=>s.title)
  const due=day(r.due||r['due date']||r.date)
  rows.set(id,{
   id,title,sub,due,notes:text(r.notes||r.description),owner:text(r.owner||r.assignee),start:day(r.start||r['start date']),
   time:/^([01]\d|2[0-3]):[0-5]\d$/.test(text(r.time))?text(r.time):'',
   repeat:due?repeatCode(text(r.repeat)):'',anchor:json?day(r.anchor):'',focus:json?Math.max(0,Number(r.focus)||0):0,
   done:truth(r.done??r.status??r.completed),star:truth(r.star??r.starred),
   list:json?lookup.get(r.list)||'':list(r.list||r.project),finished:Number(r.finished)||0,order:Number(r.order)||0
  })
 }
 pending={rows,lists}
 postMessage({type:'preview',request,json,added:lists.length-config.lists.length,count:rows.size,skipped,invalid,names:[...rows.values()].slice(0,4).map(t=>t.title)})
}

let ready=init(),chain=ready.catch(()=>{ready=null})
const ops={
 query,
 change:apply,
 export(m){formats();exportFile(m)},
 catalog(){
  const due=t=>(t.due||'9999-12-31')+(t.time||'24:00')
  const items=[...tasks.values()].sort((a,b)=>a.done-b.done||(due(a)<due(b)?-1:due(a)>due(b)?1:(a.order||0)-(b.order||0)))
  postMessage({type:'catalog',items:items.map(({id,title,due,done,list,star})=>({id,title,due,done,list,star}))})
 },
 convert(m){formats();return convert(m.file)},
 parse:m=>parse(m.file,m.index,m.request),
 cancel(){pending=null;if(self.exportFile)workbook=null}
}
onmessage=({data:m})=>{
 if(m.op==='timer'){
  clearInterval(ticker)
  if(m.on)ticker=setInterval(()=>postMessage({type:'tick'}),500)
  return
 }
 chain=chain.then(async()=>{
  if(!tasks)await(ready||=init())
  await ops[m.op](m)
 }).catch(err=>{
  if(!tasks)ready=null
  postMessage({request:m.request,error:err.message||'Could not open browser storage.'})
 })
}
channel.onmessage=()=>{
 chain=chain.then(async()=>{
  if(!tasks)return
  await sync()
  postMessage({type:'changed'})
 }).catch(()=>{})
}
