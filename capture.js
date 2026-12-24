const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday']
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']
const monthPattern='(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const START='(?:^|\\s)',END='(?=$|[\\s,.;])'

function readTask(raw,{today,due,list,star,lists},ignored=new Set()){
 const task={title:raw,due,time:'',list,star},found=[]
 let rest=raw
 const pad=n=>String(n).padStart(2,'0')
 const plus=n=>{const d=new Date(today+'T12:00');d.setDate(d.getDate()+n);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`}
 const weekday=new Date(today+'T12:00').getDay()
 const real=(y,m,d)=>{const x=new Date(y,m,d,12);return x.getMonth()===m&&x.getDate()===d?`${y}-${pad(m+1)}-${pad(d)}`:undefined}
 const calendar=(name,day)=>{
  const year=+today.slice(0,4),month=months.indexOf(name.slice(0,3).toLowerCase()),date=real(year,month,+day)
  return date&&date<today?real(year+1,month,+day):date
 }
 const take=(kind,pattern,read)=>{
  if(ignored.has(kind)||found.includes(kind))return
  const m=rest.match(new RegExp(START+pattern+END,'iu'))
  if(!m)return
  const value=read(m)
  if(value===undefined)return
  task[kind]=value
  found.push(kind)
  rest=rest.replace(m[0],' ')
 }
 take('list','#([\\p{L}\\p{N}_-]+)',m=>{
  const plain=s=>s.toLowerCase().replace(/[\s_-]/g,''),key=plain(m[1])
  if(!key)return
  return (lists.find(l=>plain(l.name)===key)||lists.find(l=>plain(l.name).startsWith(key)))?.id
 })
 take('star','[!*]',()=>true)
 take('due','(?:no date|someday)',()=>'')
 take('due','(?:on |by )?(\\d{4})-(\\d\\d)-(\\d\\d)',m=>real(+m[1],+m[2]-1,+m[3]))
 take('due','(?:by |for )?(today|tonight)',()=>today)
 take('due','(?:by |for )?(tomorrow|tmrw?)',()=>plus(1))
 take('due','next week',()=>plus(7))
 take('due','in (\\d{1,3}|an?) (day|week)s?',m=>plus((parseInt(m[1])||1)*(m[2].toLowerCase()==='week'?7:1)))
 take('due',`(?:on |by )?${monthPattern} (\\d{1,2})(?:st|nd|rd|th)?`,m=>calendar(m[1],m[2]))
 take('due',`(?:on |by )?(\\d{1,2})(?:st|nd|rd|th)? ${monthPattern}`,m=>calendar(m[2],m[1]))
 take('due','(?:on |by )?(next )?(monday|mon|tuesday|tues?|wednesday|wed|thursday|thu(?:rs?)?|friday|fri|saturday|sunday)',m=>{
  const target=weekdays.findIndex(d=>d.startsWith(m[2].toLowerCase().slice(0,3)))
  if(m[1])return plus(7-(weekday+6)%7+(target+6)%7)
  return plus((target-weekday+7)%7||7)
 })
 take('time','(?:at )?(1[0-2]|0?[1-9])(?::([0-5]\\d))?\\s?(am|pm)',m=>`${pad(+m[1]%12+(m[3].toLowerCase()==='pm'?12:0))}:${m[2]||'00'}`)
 take('time','(?:at )?([01]?\\d|2[0-3]):([0-5]\\d)',m=>`${pad(+m[1])}:${m[2]}`)
 task.title=rest.replace(/\s+/g,' ').replace(/\s+([,.;])/g,'$1').trim()
 if(!/[\p{L}\p{N}\p{S}]/u.test(task.title))return {task:{title:raw.trim(),due,time:'',list,star},found:[]}
 return {task,found}
}
