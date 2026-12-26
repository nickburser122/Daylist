let workbook
function excel(){if(!self.XLSX)importScripts('xlsx.full.min.js')}
function download(ext,data,type,name){postMessage({type:'file',ext,name,file:new Blob([data],{type})})}
function spreadsheet(rows,name){
 excel()
 if(rows.length>1048576||rows.some(row=>row.length>16384||row.some(v=>String(v).length>32767)))throw Error('This data exceeds Excel’s row, column or cell limits. Use CSV or JSON instead.')
 const book=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet(rows)
 sheet['!cols']=(rows[0]||[]).map((_,i)=>({wch:Math.min(55,Math.max(14,...rows.slice(0,100).map(row=>String(row[i]??'').length+3)))}))
 XLSX.utils.book_append_sheet(book,sheet,'Tasks')
 download('xlsx',XLSX.write(book,{type:'array',bookType:'xlsx',compression:true}),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',name)
}
function exportFile({ext,ids,fields,name,full,copy}){
 const items=ids.map(id=>tasks.get(id)).filter(Boolean),used=new Set(items.map(t=>t.list)),chosen=new Set(fields)
 const lists=config.lists.filter(l=>full||used.has(l.id)),names=new Map(lists.map(l=>[l.id,l.name]))
 if(!items.length&&!full)throw Error('Tick at least one task.')
 const deliver=(data,type)=>copy?postMessage({type:'copy',text:data,count:items.length}):download(ext,data,type,name)
 if(ext==='json')return deliver(JSON.stringify({format:'daylist-1',lists:lists.map(({id,name,color})=>({id,name,color})),tasks:items},null,2),'application/json')
 if(ext==='md'){
  const groups=new Map(),line=t=>`- [${t.done?'x':' '}] ${t.title.replace(/[\r\n]+/g,' ')}`
  const extra=t=>{
   const bits=[chosen.has('weight')&&weigh(t).level!==1&&weightNames[weigh(t).level].toLowerCase(),chosen.has('star')&&t.star&&'starred',chosen.has('start')&&t.start&&`starts ${t.start}`,chosen.has('due')&&t.due&&`due ${t.due}`,chosen.has('time')&&t.time,chosen.has('repeat')&&t.repeat&&repeatName(t.repeat).toLowerCase(),chosen.has('owner')&&t.owner].filter(Boolean)
   return bits.length?` (${bits.join(', ')})`:''
  }
  for(const t of items){
   const key=chosen.has('list')?t.list:'*'
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(line(t)+extra(t),...(chosen.has('notes')&&t.notes?t.notes.split(/\r?\n/).filter(s=>s.trim()).map(s=>'    '+s):[]),...(chosen.has('sub')?t.sub.map(s=>'    '+line(s)):[]))
  }
  return deliver(['# Daylist',...[...groups].map(([id,lines])=>`${id==='*'?'':`## ${names.get(id)||'No list'}\n\n`}${lines.join('\n')}`)].join('\n\n')+'\n','text/markdown;charset=utf-8')
 }
 const columns=[
  ['title','Title',t=>t.title],['status','Status',t=>t.done?'Completed':'Open'],['owner','Owner',t=>t.owner],['list','List',t=>names.get(t.list)||''],
  ['start','Start date',t=>t.start],['due','Due date',t=>t.due],['time','Time',t=>t.time],['repeat','Repeat',t=>t.repeat?repeatName(t.repeat):''],
  ['weight','Weight',t=>weightNames[weigh(t).level]],['notes','Notes',t=>t.notes],['star','Starred',t=>t.star?'Yes':'No'],['sub','Subtasks',t=>JSON.stringify(t.sub)]
 ].filter(([key])=>key==='title'||chosen.has(key))
 const heads=columns.map(c=>c[1]),data=items.map(t=>columns.map(c=>c[2](t)??''))
 if(ext==='xlsx')return spreadsheet([heads,...data],name)
 csvLib()
 deliver((copy?'':'\ufeff')+Papa.unparse({fields:heads,data},{escapeFormulae:true}),'text/csv;charset=utf-8')
}
function csvRows(input){
 csvLib()
 const result=Papa.parse(input,{skipEmptyLines:'greedy',delimitersToGuess:[',',';','\t']})
 if(result.errors.some(e=>e.type!=='Delimiter'))throw Error('Check the CSV for mismatched quotes.')
 if(!result.data.length)throw Error('The CSV is empty.')
 return result.data
}
async function convert(file){
 if(file.size>20000000||! /\.csv$/i.test(file.name))throw Error('Choose a CSV up to 20 MB.')
 spreadsheet(csvRows(await file.text()),file.name.slice(0,-4)+'.xlsx')
}
function records(matrix){
 const fields=(matrix.shift()||[]).map(v=>String(v).toLowerCase().trim())
 if(!fields.some(f=>['title','name','task','task name'].includes(f)))throw Error('Use Title, Name or Task in the first row. For other CSV layouts, choose Convert CSV to Excel instead.')
 if(new Set(fields.filter(Boolean)).size!==fields.filter(Boolean).length)throw Error('Give each column a unique heading.')
 return matrix.map(row=>{
  if(row.length>fields.length)throw Error('A row contains more values than the header. Check the file layout.')
  const r=Object.fromEntries(fields.map((f,i)=>[f,String(row[i]??'').trim()]))
  r.title=r.title||r['task name'];r.owner=r.owner||r.assignees||r.person;r.done=r.done||r.completed||r.status||r.checkbox
  return r
 })
}
async function openBook(file,request){
 excel();workbook=null
 const book=XLSX.read(await file.arrayBuffer(),{type:'array',cellNF:true,cellHTML:false,cellFormula:false})
 if(!book.SheetNames.length)throw Error('No worksheets found.')
 workbook=book
 if(book.SheetNames.length>1){postMessage({type:'sheets',request,names:book.SheetNames});return null}
 return sheetRows(0)
}
function sheetRows(i){
 const sheet=workbook?.Sheets[workbook.SheetNames[i]]
 if(!sheet?.['!ref'])throw Error('Choose a worksheet with data.')
 const range=XLSX.utils.decode_range(sheet['!ref'])
 if((range.e.r-range.s.r+1)*(range.e.c-range.s.c+1)>2000000)throw Error('Use a smaller worksheet or export the table as CSV.')
 for(const key in sheet){
  const c=sheet[key]
  if(c.t!=='n'||!c.z||!XLSX.SSF.is_date(c.z))continue
  const d=XLSX.SSF.parse_date_code(c.v,{date1904:!!workbook.Workbook?.WBProps?.date1904}),pad=n=>String(n).padStart(2,'0')
  if(d)c.w=c.v<1?`${pad(d.H)}:${pad(d.M)}`:`${d.y}-${pad(d.m)}-${pad(d.d)}`
 }
 const data=records(XLSX.utils.sheet_to_json(sheet,{header:1,raw:false,blankrows:false,defval:''}))
 workbook=null;return data
}
function checklist(input){
 const rows=[];let parent,indent,list='',fence=''
 for(const line of input.split(/\r?\n/)){
  const code=line.trimStart().match(/^(`{3,}|~{3,})/)
  if(code){if(!fence)fence=code[1];else if(code[1].startsWith(fence))fence='';continue}
  if(fence)continue
  const heading=line.match(/^##\s+(.+)/)
  if(heading){list=heading[1].trim();if(list==='No list')list='';parent=null;continue}
  const m=line.match(/^(\s*)(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s+(.+?)\s*$/)
  if(!m)continue
  const depth=m[1].replace(/\t/g,'    ').length,item={title:m[3],done:m[2]!==' '}
  if(parent&&depth>indent)parent.sub.push(item)
  else{indent=depth;parent={...item,list,sub:[]};rows.push(parent)}
 }
 if(!rows.length)throw Error('No Markdown checkboxes found. Use “- [ ] Task” or “- [x] Task”.')
 return rows
}
