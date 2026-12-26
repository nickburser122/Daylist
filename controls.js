let pop=null
const choices={},blanks={}
const two=n=>String(n).padStart(2,'0')
function addMonths(s,n){
 const [y,m,d]=s.split('-').map(Number)
 return date(new Date(y,m-1+n,Math.min(d,new Date(y,m+n,0).getDate()),12))
}

function closePop(refocus=true){
 if(!pop)return
 const {box,anchor}=pop
 pop=null
 box.remove()
 anchor.setAttribute('aria-expanded','false')
 if(refocus&&anchor.isConnected)anchor.focus({preventScroll:true})
}
function openPop(anchor,kind,role,label,at){
 const same=pop?.anchor===anchor&&!at
 closePop(false)
 if(same)return null
 const box=document.createElement('div')
 box.className=`pop ${kind}`
 box.setAttribute('role',role)
 box.setAttribute('aria-label',label)
 ;(anchor.closest('dialog')||document.body).append(box)
 anchor.setAttribute('aria-expanded','true')
 pop={box,anchor,at,kind}
 return box
}
function placePop(){
 if(!pop||!pop.anchor.isConnected&&!pop.at)return
 const {box,anchor,at,kind}=pop,edge=8,gap=at?2:6
 const r=at?{left:at.x,top:at.y,bottom:at.y,width:0}:anchor.getBoundingClientRect()
 if(kind==='menu')box.style.minWidth=`${Math.max(190,r.width)}px`
 const w=box.offsetWidth,h=box.offsetHeight
 const top=r.bottom+gap+h<=innerHeight-edge?r.bottom+gap:r.top-gap-h>=edge?r.top-gap-h:innerHeight-h-edge
 box.style.left=`${Math.max(edge,Math.min(r.left,innerWidth-w-edge))}px`
 box.style.top=`${Math.max(edge,top)}px`
}

function openMenu(anchor,{label,items,value,pick,at,command=false}){
 const box=openPop(anchor,'menu',command?'menu':'listbox',label,at)
 if(!box)return
 box.innerHTML=items.map(([v,text,o={}],i)=>`<button type="button" role="${command?'menuitem':'option'}" ${command?'':`aria-selected="${v===value}"`} data-v="${i}" class="${o.danger?'danger':''}">${o.html?o.html:o.icon?icon(o.icon):o.color?`<i class="dot" style="--c:${esc(o.color)}"></i>`:''}<span class="truncate">${esc(text)}</span>${o.note?`<small>${esc(o.note)}</small>`:''}${!command&&v===value?icon('check'):''}</button>`).join('')
 box.onclick=e=>{
  const b=e.target.closest('[data-v]')
  if(!b)return
  closePop()
  pick(items[b.dataset.v][0])
 }
 pop.keys=e=>{
  const all=[...box.children],i=all.indexOf(document.activeElement)
  const to={ArrowDown:(i+1)%all.length,ArrowUp:(i-1+all.length)%all.length,Home:0,End:all.length-1}[e.key]
  if(to!==undefined){e.preventDefault();all[to].focus();return}
  if(e.key.length!==1||e.key===' ')return
  const letter=e.key.toLowerCase(),found=[...all.slice(i+1),...all.slice(0,i+1)].find(b=>b.textContent.trim().toLowerCase().startsWith(letter))
  found?.focus()
 }
 placePop()
 ;(box.querySelector('[aria-selected=true]')||box.firstElementChild)?.focus()
}

function openCalendar(anchor,{label,value='',empty='No date',pick,at}){
 const box=openPop(anchor,'calendar','dialog',label,at)
 if(!box)return
 const marks=model?.days||{},monthly={}
 for(const d in marks)monthly[d.slice(0,7)]=(monthly[d.slice(0,7)]||0)+marks[d]
 let cursor=value||now(),mode='day'
 const step=n=>{cursor=addMonths(cursor,n*{day:1,month:12,year:144}[mode])}
 const cell=(v,text,name,state)=>`<button type="button" data-v="${v}" aria-label="${name}" aria-pressed="${!!state.on}" tabindex="${state.at?0:-1}" class="${[state.on&&'on',state.now&&'now',state.dim&&'dim'].filter(Boolean).join(' ')}">${text}</button>`
 const draw=target=>{
  const year=+cursor.slice(0,4),today=now()
  let title,grid
  if(mode==='day'){
   const first=cursor.slice(0,8)+'01',start=shift(first,-((new Date(first+'T12:00').getDay()+6)%7))
   title=`${fmt(cursor,{month:'long'})} <b>${year}</b>`
   grid=['Mo','Tu','We','Th','Fr','Sa','Su'].map(d=>`<span>${d}</span>`).join('')+Array.from({length:42},(_,i)=>{
    const d=shift(start,i),n=marks[d]||0
    return cell(d,`${+d.slice(-2)}${n?'<i></i>':''}`,`${fmt(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})}${n?`, ${n} to do`:''}`,{on:d===value,now:d===today,dim:d.slice(0,7)!==cursor.slice(0,7),at:d===cursor})
   }).join('')
  }else if(mode==='month'){
   title=`<b>${year}</b>`
   grid=Array.from({length:12},(_,i)=>{
    const key=`${year}-${two(i+1)}`,n=monthly[key]||0
    return cell(`${key}-01`,`${fmt(key+'-01',{month:'short'})}<small>${n?`${n} to do`:'&nbsp;'}</small>`,`${fmt(key+'-01',{month:'long',year:'numeric'})}, ${n} to do`,{on:value.slice(0,7)===key,now:today.slice(0,7)===key,at:cursor.slice(0,7)===key})
   }).join('')
  }else{
   const base=year-year%12
   title=`<b>${base} – ${base+11}</b>`
   grid=Array.from({length:12},(_,i)=>cell(`${base+i}-01-01`,base+i,base+i,{on:+value.slice(0,4)===base+i,now:+today.slice(0,4)===base+i,at:year===base+i})).join('')
  }
  const quickDays=[['Today',today],['Tomorrow',shift(today,1)],['Next week',shift(today,7)],...(empty===null?[]:[[empty,'']])]
  box.innerHTML=`<div class="calhead"><button type="button" data-k="prev" aria-label="Previous">${icon('chevron-left')}</button><button type="button" data-k="zoom" class="caltitle" aria-label="${title.replace(/<[^>]+>/g,'')}, change month or year">${title}${icon('chevron-down')}</button><button type="button" data-k="next" aria-label="Next">${icon('chevron-right')}</button></div><div class="cells ${mode}">${grid}</div><div class="calfoot">${quickDays.map(([name,v])=>`<button type="button" data-q="${v}">${esc(name)}</button>`).join('')}</div>`
  box.querySelector(target||'.cells [tabindex="0"]')?.focus({preventScroll:true})
 }
 box.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const {k,v,q}=b.dataset
  if(k==='zoom'){mode={day:'month',month:'year',year:'day'}[mode];draw('[data-k=zoom]')}
  else if(k){step(k==='next'?1:-1);draw(`[data-k=${k}]`)}
  else if(q!==undefined){closePop();pick(q)}
  else if(mode==='day'){closePop();pick(v)}
  else{cursor=v;mode=mode==='year'?'month':'day';draw()}
  placePop()
 }
 pop.keys=e=>{
  const side={ArrowLeft:-1,ArrowRight:1}[e.key],down={ArrowUp:-1,ArrowDown:1}[e.key],page={PageUp:-1,PageDown:1}[e.key]
  if(!side&&!down&&!page)return
  e.preventDefault()
  if(page)step(page)
  else if(mode==='day')cursor=shift(cursor,side||down*7)
  else cursor=addMonths(cursor,(side||down*3)*(mode==='year'?12:1))
  draw()
 }
 draw()
 placePop()
}

function openTime(anchor,{label,value='',pick}){
 const box=openPop(anchor,'clock','dialog',label)
 if(!box)return
 let time=value||'09:00',chosen=!!value
 const draw=target=>{
  const [h,m]=time.split(':').map(Number),half=h<12?0:12
  const hours=[12,1,2,3,4,5,6,7,8,9,10,11],mins=Array.from({length:12},(_,i)=>i*5)
  const tile=(key,text,on,name)=>`<button type="button" data-k="${key}" aria-pressed="${chosen&&on}" class="${chosen&&on?'on':''}" aria-label="${name}">${text}</button>`
  box.innerHTML=`<div class="calhead"><button type="button" data-k="t-1" aria-label="One minute earlier">${icon('minus')}</button><strong aria-live="polite">${chosen?clock(time):'Any time'}</strong><button type="button" data-k="t1" aria-label="One minute later">${icon('plus')}</button></div>
  <div class="segment"><button type="button" data-k="a0" aria-pressed="${half===0}">AM</button><button type="button" data-k="a12" aria-pressed="${half===12}">PM</button></div>
  <p>Hour</p><div class="tiles">${hours.map((n,i)=>tile(`h${i}`,n,h%12===i,`${n} o’clock`)).join('')}</div>
  <p>Minutes</p><div class="tiles">${mins.map(n=>tile(`m${n}`,two(n),m===n,`${n} minutes`)).join('')}</div>
  <div class="calfoot"><button type="button" data-k="none">Any time</button><button type="button" data-k="done" class="primary">Done</button></div>`
  box.querySelector(target||`[data-k="h${h%12}"]`)?.focus({preventScroll:true})
 }
 box.onclick=e=>{
  const k=e.target.closest('[data-k]')?.dataset.k
  if(!k)return
  if(k==='done'||k==='none'){
   closePop()
   if(k==='none')pick('')
   else pick(time)
   return
  }
  const [h,m]=time.split(':').map(Number),n=+k.slice(1),half=h<12?0:12
  const total={h:(half+n)*60+m,m:h*60+n,a:(h%12+n)*60+m,t:h*60+m+n}[k[0]]
  const wrapped=(total+1440)%1440
  time=`${two(Math.floor(wrapped/60))}:${two(wrapped%60)}`
  chosen=true
  pick(time)
  draw(`[data-k="${k}"]`)
 }
 pop.keys=e=>{
  const all=[...box.querySelectorAll('.tiles button')],i=all.indexOf(document.activeElement),n={ArrowLeft:-1,ArrowRight:1,ArrowUp:-6,ArrowDown:6}[e.key]
  if(!n||i<0)return
  e.preventDefault()
  all[i+n]?.focus()
 }
 draw()
 placePop()
}

function shown(kind,name,value){
 if(kind==='date')return value?fmt(value,{weekday:'short',month:'short',day:'numeric',year:'numeric'}):blanks[name]
 if(kind==='time')return value?clock(value):'Any time'
 return choices[name].find(([v])=>v===value)?.[1]??''
}
function control(kind,label,name,value,{items,empty='No date'}={}){
 choices[name]=items
 blanks[name]=empty
 const text=shown(kind,name,value||'')
 return `<div class="control"><span>${label}</span><button type="button" class="picker" data-a="control" data-kind="${kind}" data-name="${name}" data-label="${label}" aria-haspopup="${kind==='menu'?'listbox':'dialog'}" aria-expanded="false" aria-label="${esc(`${label}: ${text}`)}"><span class="truncate">${esc(text)}</span>${icon({date:'calendar-days',time:'timer',menu:'chevron-down'}[kind])}</button><input type="hidden" name="${name}" value="${esc(value)}"></div>`
}
function setControl(name,value){
 const input=modal.querySelector(`input[type=hidden][name="${name}"]`)
 if(!input)return
 input.value=value
 const b=modal.querySelector(`.picker[data-name="${name}"]`)
 if(b){
  const text=shown(b.dataset.kind,name,value)
  b.firstElementChild.textContent=text
  b.setAttribute('aria-label',`${b.dataset.label}: ${text}`)
 }
 modal.querySelectorAll(`[data-a=segment][data-name="${name}"]`).forEach(o=>o.setAttribute('aria-checked',o.dataset.val===value))
 input.dispatchEvent(new Event('input',{bubbles:true}))
}
function openControl(b){
 const {kind,name,label}=b.dataset,value=modal.querySelector(`input[type=hidden][name="${name}"]`).value,pick=v=>setControl(name,v)
 if(kind==='date')openCalendar(b,{label,value,empty:blanks[name],pick})
 else if(kind==='time')openTime(b,{label,value,pick})
 else openMenu(b,{label,items:choices[name],value,pick})
}
function segment(label,name,items,value){
 return `<div class="control"><span>${label}</span><div class="segment" role="radiogroup" aria-label="${label}">${items.map(([v,text])=>`<button type="button" role="radio" aria-checked="${v===value}" data-a="segment" data-name="${name}" data-val="${v}">${text}</button>`).join('')}</div><input type="hidden" name="${name}" value="${esc(value)}"></div>`
}
function reveal(label,html,open=false){
 return `<div class="reveal"><button type="button" class="summary" data-a="reveal" aria-expanded="${open}">${icon('chevron-right')}${label}</button><div ${open?'':'hidden'}>${html}</div></div>`
}
function setReveal(b,open){
 b.setAttribute('aria-expanded',open)
 b.nextElementSibling.hidden=!open
}

document.addEventListener('pointerdown',e=>{
 if(pop&&!pop.box.contains(e.target)&&!pop.anchor.contains(e.target))closePop(false)
},true)
document.addEventListener('keydown',e=>{
 if(!pop)return
 e.stopPropagation()
 if(e.key==='Escape'){e.preventDefault();closePop();return}
 if(e.key==='Tab'){
  const all=[...pop.box.querySelectorAll('button:not([tabindex="-1"])')],i=all.indexOf(document.activeElement)
  e.preventDefault()
  all[(i+(e.shiftKey?-1:1)+all.length)%all.length]?.focus()
  return
 }
 pop.keys?.(e)
},true)
addEventListener('scroll',e=>{if(pop&&!pop.at&&!pop.box.contains(e.target))placePop()},true)
addEventListener('resize',()=>closePop(false))
