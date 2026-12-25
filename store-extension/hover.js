(() => {
  const codePattern = /^[A-Za-z0-9_-]{3,80}$/;
  let card, entry;
  let local={},remote={},loaded=false
  const dataset=chrome.storage.local.get(['bookData','snapshot']).then(v=>{local=v.bookData||{};remote=v.snapshot?.data||{};loaded=!!v.snapshot})
  const syncing=chrome.runtime.sendMessage({type:'sync'}).catch(()=>false);
  let activeCode = '';
  let closeTimer;
  let generation = 0;
  

  function dcardLink(name) {
    const url = new URL('https://www.dcard.tw/search');
    url.searchParams.set('tab', 'latest');
    url.searchParams.set('query', name);
    url.searchParams.set('forum', 'ntust');
    return url.href;
  }

  function addLink(parent, text, href) {
    const a = document.createElement('a');
    a.textContent = text;
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    parent.append(a);
  }

  function render(state, courseName) {
    card.replaceChildren();
    const title = document.createElement('strong');
    title.textContent = courseName;
    card.append(title);
    if(entry){
      const meta=document.createElement('div');
      meta.className='course-meta';
      meta.textContent=[entry.teacher,entry.type,entry.credits==null?'':entry.credits+' 學分',entry.time].filter(Boolean).join(' · ');
      card.append(meta);
    }
    if (state?.error) {
      const message = document.createElement('div');
      message.className = 'ntust-gpa-note';
      message.textContent = state.error;
      card.append(message);
    } else if (state) {
      const gpa = document.createElement('div');
      gpa.className = 'gpa';
      gpa.textContent = state.gpa == null ? '尚無 GPA' : `GPA ${state.gpa.toFixed(2)}`;
      card.append(gpa);
      const details = document.createElement('small');

      details.textContent=state.book;
      card.append(details);
      if(state.hist){
        const box=document.createElement('details'), head=document.createElement('summary'), body=document.createElement('small');
        head.textContent='歷年 GPA';body.textContent=state.hist;box.append(head,body);card.append(box);
      }
    }
    if(entry?.cloud)addLink(card,'資料來源：myNTUST (myntust.com)','https://myntust.com/');
    addLink(card,'搜尋 Dcard 討論 ↗',dcardLink(courseName));
  }
  async function show(cell, code, courseName) {
    clearTimeout(closeTimer);
    activeCode = code;
    const current = ++generation;
    if (!card) {
      card = document.createElement('aside');
      card.className = 'ntust-hover-card';
      card.addEventListener('mouseenter', () => clearTimeout(closeTimer));
      card.addEventListener('mouseleave', scheduleClose);
      document.body.append(card);
    }
    const rect = cell.getBoundingClientRect();
    card.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - 338))}px`;
    const above = innerHeight - rect.bottom < 310 && rect.top > innerHeight - rect.bottom;
    card.style.top = above ? 'auto' : (rect.bottom + 6) + 'px';
    card.style.bottom = above ? (innerHeight - rect.top + 6) + 'px' : 'auto';
    card.style.maxHeight = Math.min(296, Math.max(80, (above ? rect.top : innerHeight - rect.bottom) - 14)) + 'px';
    await dataset;
    if(!loaded&&!local[code]&&!cell.closest('[data-demo]')){
      render({error:'同步 GPA 中…'},courseName)
      await syncing
      remote=(await chrome.storage.local.get('snapshot')).snapshot?.data||{}
      loaded=!!Object.keys(remote).length
    }
    if(current!==generation)return;
    entry=local[code]
    if(entry?.avg==null&&entry?.latest==null&&entry?.other==null)entry=remote[code]||entry
    if(entry?.cloud&&entry.method.startsWith('同名')&&!cell.closest('[data-demo]')&&entry.name&&entry.name!==courseName)entry=null;

    if(location.protocol==='chrome-extension:' || location.protocol==='file:'){
      if(cell.closest('[data-demo]'))entry=demo[code];
    }
    const g=entry?.avg??entry?.latest??entry?.other;
    const note=entry?.avg!=null?'歷年加權平均 · '+entry.method:entry?.latest!=null?'最近一筆 '+(entry.semester||''):'同名參考 · 教師可能不同';
    render(g==null?{error:!loaded&&!cell.closest('[data-demo]')?'雲端同步失敗，請稍後重試':'尚無此課程的 GPA 資料'}:{gpa:g,book:note,hist:entry.hist},courseName);
  }
  function scheduleClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(close, 250);
  }

  function close() {
    clearTimeout(closeTimer);
    card?.remove(); card = null; activeCode = ''; generation++;
  }
  chrome.storage.onChanged.addListener(changes => { if(changes.snapshot){remote=changes.snapshot.newValue?.data||{};loaded=!!changes.snapshot.newValue} if(changes.bookData)local=changes.bookData.newValue||{}; if (changes.bookData) {  close(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  window.addEventListener('scroll', e => { if (card && !card.contains(e.target)) close(); }, true);
  document.addEventListener('mouseover', event => {
    const cell = event.target instanceof Element ? event.target.closest('tr > td:nth-child(3)') : null;
    if (!cell) return;
    const row = cell.closest('tr');
    const code = row?.querySelector('td:first-child')?.textContent?.trim().toUpperCase();
    const courseName = cell.querySelector('span')?.textContent?.trim() || cell.textContent?.trim();
    if (!codePattern.test(code || '') || !courseName) return;
    if (activeCode === code) { clearTimeout(closeTimer); return; }
    show(cell, code, courseName);
  });
  document.addEventListener('mouseout', event => {
    const cell = event.target instanceof Element ? event.target.closest('tr > td:nth-child(3)') : null;
    if (cell && !cell.contains(event.relatedTarget)) scheduleClose();
  });
})();
