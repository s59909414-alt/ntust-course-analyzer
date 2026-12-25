chrome.action.onClicked.addListener(()=>chrome.runtime.openOptionsPage())
let pending
async function sync(force){
 const {snapshot}=await chrome.storage.local.get('snapshot')
 if(!force&&snapshot&&Date.now()-snapshot.time<86400000)return true
 if(!pending)pending=(async()=>{
 const res=await fetch('https://ntust-course-helper-gpa.s59909414.workers.dev/v1/gpa',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!res.ok)throw Error('offline')
 const {rows,date}=await res.json()
 if(!Array.isArray(rows)||!rows.length||!/^\d{4}-\d\d-\d\d$/.test(date))throw Error('bad snapshot')
 const data={}
 for(const [code,gpa,ref,json] of rows){
 if(!/^[A-Z0-9_-]{3,80}$/.test(code)||!Number.isFinite(gpa)||gpa<0||gpa>4.3||Object.hasOwn(data,code))throw Error('bad row')
 const hist=Object.entries(JSON.parse(json)).sort(([a],[b])=>b.localeCompare(a)).map(([s,v])=>{
 if(!/^\d{3}[12]$/.test(s)||!Number.isFinite(v)||v<0||v>4.3)throw Error('bad semester')
 return s.slice(0,3)+'-'+s[3]+'  '+v.toFixed(2)
 }).join(' ／ ')
 data[code]={avg:gpa,method:ref?'同名參考，教師可能不同':'同課號',hist,cloud:true}
 }
 await chrome.storage.local.set({snapshot:{data,date,time:Date.now()}})
 return true
 })().finally(()=>pending=null)
 return pending
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(m?.type!=='sync')return
 sync(m.force===true).then(reply,()=>reply(false))
 return true
})
chrome.runtime.onInstalled.addListener(()=>sync(false).catch(()=>{}))

