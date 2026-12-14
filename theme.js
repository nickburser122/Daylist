const systemTheme=matchMedia('(prefers-color-scheme: dark)')
let preference='system'
try{preference=localStorage.getItem('daylist.theme')||'system'}catch{}
function applyTheme(){document.documentElement.classList.toggle('dark',preference==='dark'||preference==='system'&&systemTheme.matches)}
systemTheme.addEventListener('change',applyTheme)
applyTheme()
