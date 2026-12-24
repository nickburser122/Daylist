let db,tasks,config,pending,history=[],chain=Promise.resolve()
const uid=()=>crypto.randomUUID(),colors=['#668cd1','#9a79cb','#579d80','#d1864e','#d36e85','#698c99'],text=x=>typeof x==='string'?x.trim():'',truth=x=>x===true||/^(yes|true|done|completed?|checked|1|finished)$/i.test(text(x)),blank={notes:'',owner:'',start:'',due:'',time:'',list:'',star:false,done:false,sub:[]}
function seed(today){config={id:'config',name:'Me',lists:['Work','Personal','Health'].map((name,i)=>({id:uid(),name,color:colors[i]})),version:1};const later=new Date(today+'T12:00:00Z');later.setUTCDate(later.getUTCDate()+1);return [
 ['Tick this to plant a tree',1,'',true],['Plan the week',0,'14:00',false,['Pick three priorities','Block time for them','Say no to one thing']],['Walk before dark',2,'17:30'],['Open Daylist',1],['Call Sam',1,'17:00'],['Send the invoice',0,'10:00']
 ].map(([title,l,time='',star=false,sub=[]],i)=>({...blank,id:uid(),sample:true,title,list:config.lists[l].id,time,star,owner:config.name,sub:sub.map((title,j)=>({title,done:j<1})),due:i<4?today:later.toISOString().slice(0,10),done:i===3}))}
function init(today){return new Promise((resolve,reject)=>{let req=indexedDB.open('daylist',1);req.onupgradeneeded=()=>{let store=req.result.createObjectStore('items',{keyPath:'id'});seed(today).forEach(t=>store.add(t));store.add(config)};req.onerror=()=>reject(req.error);req.onsuccess=()=>{db=req.result;db.onversionchange=()=>db.close();let r=db.transaction('items').objectStore('items').getAll();r.onerror=()=>reject(r.error);r.onsuccess=()=>{tasks=new Map(r.result.map(t=>[t.id,t]));config=tasks.get('config');tasks.delete('config');resolve()}}})}
function query({q,today,seq}){const counts={overdue:0,today:0,all:0,star:0,upcoming:0,done:0},days={},rows=[],owners=new Set([config.name]),term=q.term.trim().toLowerCase();let completed=0,samples=false
 for(const t of tasks.values()){
 if(t.sample)samples=true;if(t.owner)owners.add(t.owner)
 if(t.done)counts.done++;else{counts.all++;if(t.due)days[t.due]=(days[t.due]||0)+1;if(t.due&&t.due<today)counts.overdue++;if(t.star)counts.star++;if(t.due===today)counts.today++;if(t.due>today)counts.upcoming++;if(t.list)counts[t.list]=(counts[t.list]||0)+1}
 if(q.owner&&(q.owner==='__none'?!!t.owner:t.owner!==q.owner))continue
 const matches=q.view==='overdue'?t.due&&t.due<today&&!t.done:q.view==='today'?t.due===q.day:q.view==='upcoming'?t.due>today&&!t.done:q.view==='star'?t.star:q.view==='done'?t.done:q.view==='all'?true:q.view==='search'?!term||[t.title,t.notes,t.owner,...t.sub.map(s=>s.title)].join(' ').toLowerCase().includes(term):t.list===q.view
 if(matches){rows.push(t);if(t.done)completed++}}
 const due=t=>(t.due||'9999-12-31')+(t.time||'24:00'),sort=q.sort
 rows.sort((a,b)=>a.done-b.done||(sort==='star'?b.star-a.star:sort==='title'||sort==='owner'?a[sort].localeCompare(b[sort]):0)||(q.view==='done'&&sort==='default'?(b.finished||0)-(a.finished||0):due(a).localeCompare(due(b)))||(a.order||0)-(b.order||0)||a.title.localeCompare(b.title))
 postMessage({type:'view',seq,counts,days,completed,samples,total:rows.length,rows:rows.slice(0,q.limit),owners:[...owners],name:config.name,lists:config.lists})}
function store(updates,next){return new Promise((resolve,reject)=>{let tx=db.transaction('items','readwrite'),s=tx.objectStore('items'),stale=false;tx.onabort=()=>reject(new Error(stale?'Data changed in another tab. Reload before editing.':'Unable to save. Check browser storage.'));tx.oncomplete=resolve;s.get('config').onsuccess=e=>{if(e.target.result.version!==config.version){stale=true;tx.abort();return}for(let [id,t] of updates)t?s.put(t):s.delete(id);s.put(next)}})}
async function change({a,id,i,d,day,owner}){let next=structuredClone(config),updates=new Map(),msg='',all=false,t=tasks.get(id)
 if(a==='undo'){let rec=history.at(-1);if(!rec)throw Error('Nothing to undo');next=rec.config;updates=rec.updates;all=rec.all}
 else if(a==='reschedule'){for(let t of tasks.values())if(!t.done&&t.due&&t.due<day&&(!owner||(owner==='__none'?!t.owner:t.owner===owner)))updates.set(t.id,{...t,due:day,sample:false});msg='Moved to today'}
 else if(a==='settings'){next.name=d.name;for(let t of tasks.values())if(t.owner===config.name)updates.set(t.id,{...t,owner:d.name})}
 else if(a==='list'){if(next.lists.some(l=>l.id!==d.id&&l.name.toLowerCase()===d.name.toLowerCase()))throw Error('This list already exists.');if(d.id)next.lists=next.lists.map(l=>l.id===d.id?d:l);else next.lists.push({...d,id:uid()})}
 else if(a==='deleteList'){next.lists=next.lists.filter(l=>l.id!==id);for(let t of tasks.values())if(t.list===id)updates.set(t.id,{...t,list:''});all=true;msg='List deleted'}
 else if(a==='samples'){for(let t of tasks.values())if(t.sample)updates.set(t.id,null);msg='Samples removed'}
 else if(a==='task'){updates.set(d.id,{...d,order:d.order||Date.now(),sample:false});msg=tasks.has(d.id)?'Task updated':'Task added'}
 else if(a==='import'){if(!pending)throw Error('Choose a file first.');if(d?.target){if(!config.lists.some(l=>l.id===d.target))throw Error('Select a current list.');for(const t of pending.rows.values())t.list=d.target}else next.lists=pending.lists;updates=pending.rows;msg=`${updates.size} tasks imported`;all=true}
 else if(!t)throw Error('Task not found')
 else if(a==='delete'){updates.set(id,null);msg='Task deleted'}
 else{let item={...t,sample:false};if(a==='star')item.star=!t.star;if(a==='check'){item.done=!t.done;item.finished=item.done?Date.now():0;msg=item.done?'Task completed':'Task reopened'}if(a==='sub')item.sub=t.sub.map((s,j)=>j===i?{...s,done:!s.done}:s);updates.set(id,item)}
 next.version=config.version+1;await store(updates,next);if(a==='undo')history.pop();else{history.push({updates:new Map([...updates.keys()].map(id=>[id,tasks.get(id)])),config,all});if(history.length>30)history.shift()}
 for(let [id,t] of updates)t?tasks.set(id,t):tasks.delete(id);config=next;pending=null;postMessage({type:'saved',msg,undo:true,all,dialog:['task','settings','list','delete','deleteList','import','samples'].includes(a)})}
function csvLib(){if(!self.Papa)importScripts('csv.js')}
importScripts('formats.js')
async function parse(file,index,request){pending=null;if(file?.size>20000000)throw Error('Choose a file up to 20 MB.');const ext=file?.name.split('.').pop().toLowerCase(),input=file&&ext!=='xlsx'?(await file.text()).replace(/^\ufeff/,''):'',json=ext==='json',lists=structuredClone(config.lists),rows=new Map(),lookup=new Map();let data,invalid=0,skipped=0
 function list(name,color){name=text(name);if(!name)return '';let l=lists.find(l=>l.name.toLowerCase()===name.toLowerCase());if(!l){l={id:uid(),name,color:colors.includes(color)?color:colors[lists.length%colors.length]};lists.push(l)}return l.id}
 function day(s){if(!text(s))return '';s=text(s);let d=new Date(s+'T00:00:00Z');if(/^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(d)&&d.toISOString().slice(0,10)===s)return s;if(/^[A-Za-z]+ \d{1,2}, \d{4}$/.test(s)){d=new Date(s+' UTC');if(!isNaN(d))return d.toISOString().slice(0,10)}invalid++;return ''}
 if(json){let obj=JSON.parse(input);if(obj.format!=='daylist-1'||!Array.isArray(obj.tasks)||!Array.isArray(obj.lists))throw Error('Not a Daylist backup.');for(let l of obj.lists)lookup.set(l.id,list(l.name,l.color));data=obj.tasks}
 else if(index!==undefined)data=sheetRows(index)
 else if(ext==='xlsx'){data=await openBook(file,request);if(!data)return}
 else if(ext==='md'||ext==='markdown')data=checklist(input)
 else if(ext==='csv')data=records(csvRows(input))
 else throw Error('Choose CSV, XLSX, Markdown or Daylist JSON.')
 for(let r of data){let title=text(r.title||r.name||r.task),id=json?text(r.id):uid();if(!title||!id||id==='config'||tasks.has(id)||rows.has(id)){skipped++;continue}let sub=r.sub||r.subtasks||[];if(typeof sub==='string'){try{sub=JSON.parse(sub)}catch{sub=sub.split(';')}}if(!Array.isArray(sub))sub=[];sub=sub.map(s=>({title:text(s?.title||s),done:truth(s?.done)})).filter(s=>s.title)
 rows.set(id,{id,title,sub,notes:text(r.notes||r.description),owner:text(r.owner||r.assignee),start:day(r.start||r['start date']),due:day(r.due||r['due date']||r.date),time:/^([01]\d|2[0-3]):[0-5]\d$/.test(text(r.time))?r.time:'',done:truth(r.done??r.status??r.completed),star:truth(r.star??r.starred),list:json?lookup.get(r.list)||'':list(r.list||r.project),finished:Number(r.finished)||0,order:Number(r.order)||0})}
 pending={rows,lists};postMessage({type:'preview',request,json,added:lists.length-config.lists.length,count:rows.size,skipped,invalid,names:[...rows.values()].slice(0,4).map(t=>t.title)})}
onmessage=e=>{chain=chain.then(async()=>{let m=e.data;if(!tasks)await init(m.today);if(m.op==='query')query(m);if(m.op==='change')await change(m);if(m.op==='export')exportFile(m.ext,m.scope);if(m.op==='convert')await convert(m.file);if(m.op==='parse')await parse(m.file,m.index,m.request);if(m.op==='cancel'){pending=null;workbook=null}}).catch(err=>postMessage({request:e.data.request,error:err.message||'Could not open browser storage.'}))}