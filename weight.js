const weightNames=['Light','Normal','Heavy','Critical']
const rated=x=>Number.isInteger(x)&&x>=0&&x<=3
const levelOf=x=>rated(x.weight)?x.weight:1
const hasRatedSteps=t=>t.sub.some(s=>rated(s.weight))
function weigh(t){
 if(rated(t.weight))return {level:t.weight,points:2**t.weight,auto:false}
 if(!hasRatedSteps(t))return {level:1,points:2,auto:false}
 const mass=t.sub.reduce((sum,s)=>sum+4**levelOf(s),0)
 let level=0
 while(level<3&&mass>=4**(level+1))level++
 return {level,points:Math.sqrt(mass),auto:true}
}
function progressOf(t){
 if(t.done)return 1
 let all=0,done=0
 for(const s of t.sub){
  const points=2**levelOf(s)
  all+=points
  if(s.done)done+=points
 }
 return all?done/all:0
}
function urgency(due,today){
 if(!due)return 1/8
 const days=Math.round((Date.parse(due)-Date.parse(today))/864e5)
 return days<0?1+Math.min(-days,7)/7:Math.max(1/8,1/(1+days/4))
}
function readWeight(x){
 if(rated(x))return x
 const i=weightNames.findIndex(n=>n.toLowerCase()===String(x??'').trim().toLowerCase())
 return i<0?'':i
}
