const ridge={
 back:x=>30+62*Math.exp(-(((x-.72)/.3)**2)),
 mid:x=>34+26*Math.sin(x*5.2+3.6),
 front:x=>14+9*Math.sin(x*7+1)
}
const grove=[.6,.9,.52,.95,.66,.85,.45,.97,.56,.79,.38,.72]
const crowns=[
 '<path d="M14 2c7 9 9 17 9 23a9 9 0 0 1-18 0c0-6 2-14 9-23z"/>',
 '<circle cx="14" cy="18" r="12"/>',
 '<path d="M14 2 25 32H3z"/>'
]

function hill(name){
 const points=Array.from({length:61},(_,i)=>`${(i/60*100).toFixed(2)} ${(120-ridge[name](i/60)).toFixed(2)}`)
 return `<svg class="hill ${name}" viewBox="0 0 100 120" preserveAspectRatio="none"><path d="M0 121 L${points.join(' L')} L100 121z"/></svg>`
}

function buildScene(){
 const rays=Array.from({length:12},(_,i)=>`<path d="M-6-51 0-66 6-51z" transform="rotate(${i*30})"/>`).join('')
 const trees=grove.map((x,i)=>`<svg class="tree t${i%4}" viewBox="0 0 28 44" style="left:${x*100}%;bottom:${(ridge.mid(x)-5).toFixed(1)}px;--s:${[1,.82,1.12,.9][i%4]}"><path class="trunk" d="M12.500 26h3v18h-3z"/>${crowns[i%3]}</svg>`).join('')
 document.querySelector('#scene').innerHTML=`<i class="cloud one"></i><i class="cloud two"></i><i class="stars"></i><svg class="sun" viewBox="-70 -70 140 140"><g class="rays">${rays}</g><circle r="44"/></svg>${hill('back')}${hill('mid')}${trees}${hill('front')}`
}

function setScene({progress,planted,color}){
 const scene=document.querySelector('#scene')
 scene.style.setProperty('--p',progress)
 scene.classList.toggle('full',progress===1)
 scene.classList.toggle('tinted',!!color)
 if(color)scene.style.setProperty('--c',color)
 scene.querySelectorAll('.tree').forEach((tree,i)=>tree.classList.toggle('on',i<planted))
}

buildScene()
