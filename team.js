const endpoint='tables/shared'
const taskFields=['title','notes','owner','start','due','time','repeat','anchor','weight','done','finished','order','sub','next','fresh']
const fieldsOf={task:taskFields,list:['name','color'],member:['name']}
const kindOf=id=>id==='list'?'list':id.startsWith('m:')?'member':'task'
const memberId=name=>'m:'+name.toLowerCase()
const vaults=new Map(),seenRows=new Map()
let shadows=new Map(),cycling=false,again=false,failed=false,fails=0,awake=true,alarm

const encode=s=>new TextEncoder().encode(s)
const to64=bytes=>{let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s)}
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const newKey=()=>to64(crypto.getRandomValues(new Uint8Array(16))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'')
function vault(key){
 if(!vaults.has(key))vaults.set(key,(async()=>{
  const hash=s=>crypto.subtle.digest('SHA-256',encode(s))
  const room=[...new Uint8Array(await hash('daylist-room:'+key))].slice(0,16).map(b=>b.toString(16).padStart(2,'0')).join('')
  return {room,aes:await crypto.subtle.importKey('raw',await hash('daylist-key:'+key),'AES-GCM',false,['encrypt','decrypt'])}
 })())
 return vaults.get(key)
}
async function seal(item,key){
 const {room,aes}=await vault(key),iv=crypto.getRandomValues(new Uint8Array(12))
 const body=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encode(room)},aes,encode(JSON.stringify(item))))
 const all=new Uint8Array(12+body.length)
 all.set(iv)
 all.set(body,12)
 return to64(all)
}
async function unseal(data,key){
 const {room,aes}=await vault(key),all=from64(data)
 return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:all.slice(0,12),additionalData:encode(room)},aes,all.slice(12))))
}
async function api(path,method='GET',body){
 const r=await fetch(path,{method,cache:'no-store',signal:AbortSignal.timeout(15000),...(body&&{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})})
 if(!r.ok)throw Object.assign(Error(`Sharing failed (${r.status})`),{status:r.status})
 return r.json()
}
async function fetchRows(room){
 const page=n=>api(`${endpoint}?page=${n}&limit=100&search=${room}&sort=created_at`)
 const first=await page(1),rows=[...first.data],pages=Math.ceil((first.total||0)/(first.limit||100))
 for(let n=2;n<=pages;n++)rows.push(...(await page(n)).data)
 return rows.filter(r=>r.room===room&&r.data)
}

function clean(field,x){
 if(field==='done'||field==='fresh')return x===true
 if(field==='finished'||field==='order')return Number(x)||0
 if(field==='weight')return rated(x)?x:''
 if(field==='sub')return Array.isArray(x)?x.map(s=>({title:text(s?.title),done:s?.done===true,...(rated(s?.weight)&&{weight:s.weight})})).filter(s=>s.title):[]
 const s=text(x),pattern={start:/^\d{4}-\d\d-\d\d$/,due:/^\d{4}-\d\d-\d\d$/,anchor:/^\d{4}-\d\d-\d\d$/,time:/^([01]\d|2[0-3]):[0-5]\d$/,repeat:/^(wd|[1-9]\d?[dwmy])$/,color:/^#[\da-f]{6}$/i}[field]
 if(field==='color')return pattern.test(s)?s:colors[0]
 if(field==='title'||field==='name')return s||'Untitled'
 return pattern&&!pattern.test(s)?'':s
}
function payload(m){
 if(m.gone)return {id:m.item,v:{gone:true},at:m.at}
 const kind=kindOf(m.item),source=kind==='task'?tasks.get(m.item):kind==='list'?config.lists.find(l=>l.id===m.list):m.v
 return source?{id:m.item,v:{...Object.fromEntries(fieldsOf[kind].map(f=>[f,clean(f,source[f])])),gone:false},at:m.at}:null
}

function track(updates,next){
 const marks=new Map(),shared=c=>new Map(c.lists.filter(l=>l.key).map(l=>[l.id,l])),before=shared(config),after=shared(next)
 const mark=(list,item,fields,gone=false,v)=>{
  const id=`${list}/${item}`,old=marks.get(id)||shadows.get(id),stamp=Math.max(Date.now(),1+Math.max(0,...Object.values(old?.at||{})))
  const at=!gone&&old&&!old.gone?{...old.at}:{}
  for(const f of fields)at[f]=stamp
  if(gone||!old||old.gone)at.gone=stamp
  marks.set(id,{id,list,item,row:old?.row||'',at,gone,dirty:true,...(v&&{v})})
 }
 const differs=(a,b)=>f=>JSON.stringify(clean(f,a[f]))!==JSON.stringify(clean(f,b[f]))
 for(const [id,t] of updates){
  const old=tasks.get(id)
  if(old&&old.list!==t?.list&&before.has(old.list)&&after.has(old.list))mark(old.list,id,[],true)
  if(!t||!after.has(t.list))continue
  const fields=!old||old.list!==t.list||!before.has(t.list)?taskFields:taskFields.filter(differs(old,t))
  if(fields.length)mark(t.list,id,fields)
 }
 for(const l of after.values()){
  const was=before.get(l.id),existed=config.lists.some(o=>o.id===l.id),had=was?.people||[]
  const fields=was?fieldsOf.list.filter(differs(was,l)):existed?fieldsOf.list:[]
  if(fields.length)mark(l.id,'list',fields)
  for(const name of had)if(!l.people.includes(name))mark(l.id,memberId(name),[],true)
  for(const name of l.people)if(!had.includes(name)&&(existed||name===next.name))mark(l.id,memberId(name),['name'],false,{name})
 }
 return marks
}

async function absorb(listId,found){
 const next=structuredClone(config),list=next.lists.find(l=>l.id===listId&&l.key)
 if(!list)return
 const updates=new Map(),marks=new Map(),stamp=(at,f)=>Number(at[f])||0
 const current=id=>updates.has(id)?updates.get(id):tasks.get(id)
 let listed=false
 for(const {row,item} of found){
  if(typeof item?.id!=='string'||!item.v||!item.at)continue
  const id=`${listId}/${item.id}`,old=marks.get(id)||shadows.get(id),kind=kindOf(item.id)
  const m=old?{...old,at:{...old.at}}:{id,list:listId,item:item.id,row:'',at:{},gone:false,dirty:false}
  const theirs=stamp(item.at,'gone'),ours=stamp(m.at,'gone'),latest=Math.max(theirs,ours)
  const gone=theirs>ours?!!item.v.gone:ours>theirs?m.gone:m.gone||!!item.v.gone
  let ahead=ours>theirs,news=gone!==m.gone
  if(gone){
   ahead||=!item.v.gone
   m.at={gone:latest}
   if(kind==='task'&&current(item.id)?.list===listId)updates.set(item.id,null)
   if(kind==='member'){
    const kept=list.people.filter(p=>memberId(p)!==item.id)
    listed||=kept.length!==list.people.length
    list.people=kept
   }
  }else{
   if(m.gone)m.at={}
   m.at.gone=latest
   const base=kind==='task'?current(item.id):kind==='list'?list:m.v,won={}
   for(const f of fieldsOf[kind]){
    const a=stamp(item.at,f),b=stamp(m.at,f),x=clean(f,item.v[f]),y=clean(f,base?.[f]),same=JSON.stringify(x)===JSON.stringify(y)
    if(a>b||a&&a===b&&JSON.stringify(x)>JSON.stringify(y)){
     m.at[f]=a
     if(!same||!base)won[f]=x
    }else if(b>a||a&&!same)ahead=true
   }
   if(Object.keys(won).length){
    news=true
    if(kind==='list'){Object.assign(list,won);listed=true}
    if(kind==='member')m.v={...m.v,...won}
   }
   if(kind==='task'&&(Object.keys(won).length||base?.list!==listId))updates.set(item.id,{...blank,id:item.id,...base,...won,list:listId})
   if(kind==='member'&&m.v?.name){
    const i=list.people.findIndex(p=>memberId(p)===item.id)
    if(i<0){list.people.push(m.v.name);listed=true}
    else if(list.people[i]!==m.v.name){list.people[i]=m.v.name;listed=true}
   }
  }
  m.gone=gone
  if(!m.row||row<=m.row){m.row=row;m.dirty=ahead}
  else if(news)m.dirty=true
  if(JSON.stringify(m)!==JSON.stringify(old))marks.set(id,m)
 }
 if(!marks.size&&!updates.size&&!listed)return
 await commit(updates,next,marks)
 if(listed)history=history.filter(r=>!r.config)
 if(updates.size||listed)postMessage({type:'changed'})
}

async function push(list){
 const {room}=await vault(list.key)
 const waiting=await queue(()=>[...shadows.values()].filter(m=>m.list===list.id&&m.dirty).map(m=>({id:m.id,row:m.row,version:JSON.stringify(m.at),item:payload(m)})).filter(x=>x.item))
 let problem
 for(let i=0;i<waiting.length;i+=6){
  const results=await Promise.allSettled(waiting.slice(i,i+6).map(async x=>{
   const data=await seal(x.item,list.key)
   let saved
   if(x.row){
    try{saved=await api(`${endpoint}/${encodeURIComponent(x.row)}`,'PUT',{room,data})}
    catch(err){if(err.status!==404)throw err}
   }
   saved||=await api(endpoint,'POST',{room,data})
   const row=saved.id||x.row
   if(!row)throw Error('Sharing failed')
   seenRows.set(row,data)
   return {...x,row}
  }))
  const sent=results.filter(r=>r.status==='fulfilled').map(r=>r.value)
  problem||=results.find(r=>r.status==='rejected')?.reason
  if(sent.length)await queue(()=>steady(()=>{
   const marks=new Map()
   for(const x of sent){
    const m=shadows.get(x.id)
    if(m)marks.set(x.id,{...m,row:x.row,dirty:JSON.stringify(m.at)!==x.version})
   }
   return marks.size?commit(new Map(),structuredClone(config),marks):null
  }))
 }
 if(waiting.length)postMessage({type:'changed'})
 if(problem)throw problem
}
async function exchange(list){
 const {room}=await vault(list.key),rows=(await fetchRows(room)).filter(r=>seenRows.get(r.id)!==r.data),found=[]
 for(const r of rows){
  const item=await unseal(r.data,list.key).catch(()=>null)
  if(item)found.push({row:r.id,item})
 }
 if(found.length)await queue(()=>steady(()=>absorb(list.id,found)))
 for(const r of rows)seenRows.set(r.id,r.data)
 await push(list)
}
async function beat(){
 clearTimeout(alarm)
 if(cycling){again=true;return}
 cycling=true
 let ok=true,any=false
 const round=async()=>{
  const lists=await queue(()=>config.lists.filter(l=>l.key))
  any=lists.length>0
  for(const l of lists)try{await exchange(l)}catch{ok=false}
 }
 try{await(navigator.locks?navigator.locks.request('daylist-sync',round):round())}
 catch{ok=false}
 cycling=false
 fails=ok?0:fails+1
 if(failed===ok){failed=!ok;postMessage({type:'changed'})}
 if(again){again=false;nudge()}
 else if(any&&awake)alarm=setTimeout(beat,ok?5000:Math.min(60000,5000*2**fails))
}
function nudge(){
 clearTimeout(alarm)
 alarm=setTimeout(beat,350)
}
function wake(on){
 awake=on
 if(on)beat()
}
addEventListener('online',()=>beat())

async function peek(key){
 try{
  if(!/^[\w-]{22}$/.test(key))throw Error('This invite link is incomplete. Copy the whole link and try again.')
  const have=await queue(()=>config.lists.find(l=>l.key===key)?.id)
  if(have){postMessage({type:'invite',have});return}
  let rows
  try{rows=await fetchRows((await vault(key)).room)}
  catch{throw Error('Could not open the invite. Check your connection and open the link again.')}
  const items=(await Promise.all(rows.map(r=>unseal(r.data,key).catch(()=>null)))).filter(x=>x&&typeof x.id==='string'&&x.v&&!x.v.gone)
  const list=items.find(x=>x.id==='list')
  if(!list)throw Error('This list is not ready yet. Ask for the link again, or retry in a minute.')
  const tasksOpen=new Set(items.filter(x=>kindOf(x.id)==='task'&&!x.v.done).map(x=>x.id)).size
  const people=[...new Set(items.filter(x=>kindOf(x.id)==='member').map(x=>clean('name',x.v.name)))]
  postMessage({type:'invite',key,name:clean('name',list.v.name),color:clean('color',list.v.color),people,count:tasksOpen})
 }catch(err){postMessage({error:err.message})}
}
async function leave(id){
 try{
  const [list,m]=await queue(()=>[config.lists.find(l=>l.id===id&&l.key),shadows.get(`${id}/${memberId(config.name)}`)])
  if(list&&m?.row){
   const {room}=await vault(list.key)
   await api(`${endpoint}/${encodeURIComponent(m.row)}`,'PUT',{room,data:await seal({id:m.item,v:{gone:true},at:{gone:Math.max(Date.now(),...Object.values(m.at).map(n=>n+1))}},list.key)})
  }
 }catch{}
 try{await queue(()=>steady(()=>change({a:'leave',id})))}
 catch(err){postMessage({error:err.message})}
}
