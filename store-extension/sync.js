const statusEl=document.querySelector('#syncState'),syncButton=document.querySelector('#sync')
async function refresh(force){
 syncButton.disabled=true
 statusEl.textContent='同步中…'
 const ok=await chrome.runtime.sendMessage({type:'sync',force}).catch(()=>false)
 const {snapshot:s}=await chrome.storage.local.get('snapshot')
 statusEl.textContent=s?(ok?'已同步':'離線快取')+' · 資料日期 '+s.date:'連線失敗，請重試'
 syncButton.disabled=false
}
syncButton.onclick=()=>refresh(true)
refresh(false)