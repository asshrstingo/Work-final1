(function(){
  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);
  const byId = id => document.getElementById(id);

  // PWA
  const installBtn = byId('installBtn');
  let deferredPrompt;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; if (installBtn) installBtn.style.display='inline-block'; });
  installBtn && installBtn.addEventListener('click', async () => { if(!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt=null; installBtn.style.display='none'; });
  if('serviceWorker' in navigator){ navigator.serviceWorker.register('./sw.js'); }

  // Helpers
  const DIGIT_MAP={'٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9','۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9'};
  const normalizeDigits = s => String(s).replace(/[٠-٩۰-۹]/g, ch => DIGIT_MAP[ch] ?? ch);
  const normalizeNumericInput = el => el.addEventListener('input', ()=>{ const cur=el.value, norm=normalizeDigits(cur); if(cur!==norm){ const p=el.selectionStart; el.value=norm; try{ el.setSelectionRange(p,p);}catch{} } });
  const slugify = s => (s||'').trim().toLowerCase().replace(/\s+/g,'-').replace(/[^-\w\u0590-\u05FF\u0600-\u06FF]/g,'');
  const storageKey = ctx => ctx.slug ? `attendance_v7_3_1::${ctx.mode}::${ctx.slug}` : null;
  const WORKERS_KEY = 'attendance_v6_3::workers';
  const SITES_KEY = 'attendance_v6_3::sites';

  // Registries
  const loadWorkers = () => { try{return JSON.parse(localStorage.getItem(WORKERS_KEY)||'[]')}catch{return[]} };
  const saveWorkers = list => localStorage.setItem(WORKERS_KEY, JSON.stringify(list));
  const loadSites = () => { try{return JSON.parse(localStorage.getItem(SITES_KEY)||'[]')}catch{return[]} };
  const saveSites = list => localStorage.setItem(SITES_KEY, JSON.stringify(list));

  // Elements
  const newWorkerName = byId('newWorkerName'); const addWorkerBtn = byId('addWorkerBtn'); const workersList = byId('workersList');
  const newSiteName = byId('newSiteName'); const addSiteBtn = byId('addSiteBtn'); const sitesList = byId('sitesList');
  const siteAllSelect = byId('siteAllSelect');

  function renderWorkers(){
    workersList.innerHTML='';
    loadWorkers().forEach((name, idx)=>{
      const li = document.createElement('li');
      li.innerHTML = `<span class="chip-name" title="اضغط للدخول">${name}</span>
        <button class="enter">دخول</button>
        <button class="delete">حذف</button>`;
      li.querySelector('.enter').addEventListener('click', ()=> quickEnterWorker(name));
      li.querySelector('.chip-name').addEventListener('click', ()=> quickEnterWorker(name));
      li.querySelector('.delete').addEventListener('click', ()=>{
        const list = loadWorkers(); list.splice(idx,1); saveWorkers(list); renderWorkers();
      });
      workersList.appendChild(li);
    });
  }
  function renderSites(){
    sitesList.innerHTML='';
    siteAllSelect.innerHTML = `<option value="">— اختر —</option>`;
    loadSites().forEach((name, idx)=>{
      const li = document.createElement('li');
      li.innerHTML = `<span class="chip-name">${name}</span>
        <button class="delete">حذف</button>`;
      li.querySelector('.delete').addEventListener('click', ()=>{
        const list = loadSites(); list.splice(idx,1); saveSites(list); renderSites(); fillSitesSelects();
      });
      sitesList.appendChild(li);
      const opt=document.createElement('option'); opt.value=name; opt.textContent=name; siteAllSelect.appendChild(opt);
    });
    fillSitesSelects();
  }
  function fillSitesSelects(){
    const names = loadSites();
    const entrySiteSelect = byId('entrySiteSelect');
    entrySiteSelect.innerHTML = `<option value="">— اختر —</option>` + names.map(n=>`<option>${n}</option>`).join('');
  }

  // ADD handlers (FIXED)
  addWorkerBtn.addEventListener('click', ()=>{
    const name = (newWorkerName.value || '').trim();
    if(!name){ alert('أدخل اسم العامل'); return; }
    const list = loadWorkers();
    if(list.includes(name)){ alert('الاسم موجود مسبقًا'); return; }
    list.push(name); saveWorkers(list); newWorkerName.value=''; renderWorkers();
  });
  newWorkerName.addEventListener('keydown', (e)=>{ if(e.key==='Enter'){ addWorkerBtn.click(); } });

  addSiteBtn.addEventListener('click', ()=>{
    const name = (newSiteName.value || '').trim();
    if(!name){ alert('أدخل اسم المكان'); return; }
    const list = loadSites();
    if(list.includes(name)){ alert('المكان موجود مسبقًا'); return; }
    list.push(name); saveSites(list); newSiteName.value=''; renderSites();
  });
  newSiteName.addEventListener('keydown', (e)=>{ if(e.key==='Enter'){ addSiteBtn.click(); } });

  // Context & entry
  let ctx = { mode:'worker', name:'', slug:'', defaultCount:0, siteForSiteMode:'' };
  const modeRadios = document.querySelectorAll('input[name="mode"]');
  const sitePickerRow = byId('sitePickerRow');
  modeRadios.forEach(r => r.addEventListener('change', ()=>{
    ctx.mode = r.value; sitePickerRow.classList.toggle('hidden', ctx.mode!=='site');
  }));
  const entryNameEl = byId('entryName'); const entryDefaultCountEl = byId('entryDefaultCount'); const entrySiteSelect = byId('entrySiteSelect');
  const enterBtn = byId('enterBtn'); const entryError = byId('entryError');
  const contextBar = byId('contextBar'); const contextText = byId('contextText'); const switchBtn = byId('switchBtn'); const exitBtn = byId('exitBtn');
  const monthEl = byId('month'); const yearEl = byId('year'); const defaultWageEl = byId('defaultWage');

  const normalizeNumericInput = el => el && el.addEventListener('input', ()=>{ const cur=el.value, norm=normalizeDigits(cur); if(cur!==norm){ const p=el.selectionStart; el.value=norm; try{ el.setSelectionRange(p,p);}catch{} } });
  [entryDefaultCountEl, monthEl, yearEl, defaultWageEl].forEach(el=>el && normalizeNumericInput(el));

  function setContext(mode, name, defCount=0, siteName=''){
    ctx.mode = mode; ctx.name = name; ctx.slug = slugify(name); ctx.defaultCount = +normalizeDigits(defCount)||0; ctx.siteForSiteMode = siteName||'';
    if(!ctx.slug){ alert('الاسم غير صالح'); return false; }
    contextText.textContent = (ctx.mode==='worker'?'عامل رئيسي: ':'مكان عمل: ') + ctx.name;
    contextBar.classList.remove('hidden');
    return true;
  }
  function buildIfPossible(){
    const key = storageKey(ctx);
    const saved = key ? localStorage.getItem(key) : null;
    if(saved){ loadState(); }
    else { const now = new Date(); monthEl.value = now.getMonth()+1; yearEl.value = now.getFullYear(); buildTable(now.getFullYear(), now.getMonth()+1); recalc(); }
  }
  function quickEnterWorker(name){ if(setContext('worker', name, 0)){ buildIfPossible(); } }
  enterBtn.addEventListener('click', ()=>{
    entryError.textContent='';
    const name = (entryNameEl.value || '').trim();
    const defCount = +normalizeDigits(entryDefaultCountEl.value||'0')||0;
    if(!name){ entryError.textContent='اكتب الاسم أولاً'; return; }
    const siteName = (ctx.mode==='site') ? (entrySiteSelect.value || name) : '';
    if(setContext(ctx.mode, name, defCount, siteName)){ buildIfPossible(); }
  });
  switchBtn.addEventListener('click', ()=>{ contextBar.classList.add('hidden'); ctx = { mode:'worker', name:'', slug:'', defaultCount:0, siteForSiteMode:'' }; });
  exitBtn.addEventListener('click', ()=>{ saveState(); contextBar.classList.add('hidden'); ctx = { mode:'worker', name:'', slug:'', defaultCount:0, siteForSiteMode:'' }; });

  // Table & calc
  const tableContainer = byId('tableContainer'); const grandTotalEl = byId('grandTotal'); const extraSummaryEl = byId('extraSummary');
  function weekdayName(d){ return ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'][d.getDay()]; }
  function buildTable(y,m){
    const days = new Date(y,m,0).getDate();
    const table = document.createElement('table'); table.className='table';
    const thirdHeader = (ctx.mode==='worker') ? 'مكان العمل' : 'ملاحظة';
    table.innerHTML = `<thead><tr><th>التاريخ</th><th>اليوم</th><th>${thirdHeader}</th><th>عدد العمال</th><th>اليومية (₪)</th><th>المجموع (₪)</th><th>+</th></tr></thead><tbody></tbody><tfoot><tr><td colspan="5">الإجمالي</td><td id="totalCell">0</td><td></td></tr></tfoot>`;
    const tbody = table.querySelector('tbody'); tableContainer.innerHTML=''; tableContainer.appendChild(table);
    for(let d=1; d<=days; d++){ const date=new Date(y,m-1,d); const dn=date.getDay(); if(dn===5||dn===6) continue; addRow(tbody,y,m,d); }
  }
  const siteDropdownHtml = () => { const names=loadSites(); const opts=['<option value="">— اختر —</option>',...names.map(n=>`<option>${n}</option>`)].join(''); return `<select class="siteSelect">${opts}</select>`; };
  function addRow(tbody,y,m,d,rowData){
    const tr=document.createElement('tr'); const dateStr=`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const thirdCell = (ctx.mode==='worker') ? siteDropdownHtml()+`<input type="text" class="siteInput" placeholder="أو اكتب مكانًا">` : `<input type="text" class="noteInput" placeholder="ملاحظة">`;
    tr.innerHTML = `<td class="date">${dateStr}</td><td class="day">${weekdayName(new Date(y,m-1,d))}</td><td>${thirdCell}</td><td><input type="number" min="0" step="1" class="count" placeholder="0" value="${ctx.defaultCount}" inputmode="numeric"></td><td><input type="number" min="0" step="0.01" class="wage" placeholder="0" inputmode="decimal"></td><td class="rowTotal">0</td><td><button class="add-row">+</button></td>`;
    tbody.appendChild(tr);
    const wage=tr.querySelector('.wage'), count=tr.querySelector('.count');
    [wage,count].forEach(el=>el && el.addEventListener('input', ()=>{ recalc(); saveStateDebounced(); }));
    tr.querySelector('.wage').value = normalizeDigits((byId('defaultWage').value)||'');
    tr.querySelector('.add-row').addEventListener('click', ()=>{ addRow(tbody,y,m,d); recalc(); saveStateDebounced(); });
    if(rowData){
      count.value = normalizeDigits(rowData.count ?? ctx.defaultCount);
      wage.value = normalizeDigits(rowData.wage ?? (byId('defaultWage').value || ''));
      if(ctx.mode==='worker'){
        const sel=tr.querySelector('.siteSelect'); const txt=tr.querySelector('.siteInput'); const sites=loadSites();
        if(rowData.site && sites.includes(rowData.site)) sel.value=rowData.site; else { sel.value=''; txt.value=rowData.site||''; }
      }
      if(ctx.mode==='site' && rowData.note) tr.querySelector('.noteInput').value=rowData.note;
    }
  }
  function uniqueKeyForRow(tr){ return tr.querySelector('.date').textContent; }
  function checkDuplicates(){ const map=new Map(); let dup=false; $$('#tableContainer tbody tr').forEach(tr=>{ tr.classList.remove('dup'); const key=uniqueKeyForRow(tr); if(map.has(key)){ tr.classList.add('dup'); dup=true; } else map.set(key,true); }); return dup; }
  function recalc(){
    let total=0, days=0, workers=0;
    $$('#tableContainer tbody tr').forEach(tr=>{
      const c=+normalizeDigits(tr.querySelector('.count').value||'0')||0;
      const w=+normalizeDigits(tr.querySelector('.wage').value||'0')||0;
      const t=c*w; tr.querySelector('.rowTotal').textContent=t.toFixed(2);
      total+=t; if(c>0) days+=1; workers+=c;
    });
    const totalCell=byId('totalCell'); if(totalCell) totalCell.textContent=total.toFixed(2);
    grandTotalEl.textContent = total ? `المجموع الكلي للشهر: ₪ ${total.toFixed(2)}` : '';
    extraSummaryEl.textContent = `عدد أيام الدوام: ${days} — مجموع عدد العمال: ${workers}`;
    checkDuplicates();
  }

  // Save & backup
  function collectRows(){
    const rows=[];
    $$('#tableContainer tbody tr').forEach(tr=>{
      const sel=tr.querySelector('.siteSelect'); const txt=tr.querySelector('.siteInput');
      const site = sel ? (sel.value || txt.value || '') : '';
      rows.push({ date: tr.querySelector('.date').textContent, day: tr.querySelector('.day').textContent, site, note: tr.querySelector('.noteInput')?.value || '', count:+normalizeDigits(tr.querySelector('.count').value||'0')||0, wage:+normalizeDigits(tr.querySelector('.wage').value||'0')||0, total:+tr.querySelector('.rowTotal').textContent||0 });
    });
    return rows;
  }
  function saveState(){
    if(!ctx.slug) return;
    const key=storageKey(ctx);
    const state={ ctx, month:+normalizeDigits(byId('month').value||'0')||null, year:+normalizeDigits(byId('year').value||'0')||null, defaultWage:+normalizeDigits(byId('defaultWage').value||'0')||0, rows: collectRows() };
    localStorage.setItem(key, JSON.stringify(state));
  }
  let saveTimer=null; const saveStateDebounced = ()=>{ clearTimeout(saveTimer); saveTimer=setTimeout(()=>saveState(),250); };
  ['visibilitychange','pagehide','beforeunload'].forEach(ev=>{ window.addEventListener(ev, ()=>{ try{ saveState(); }catch{} }); });

  // Build/load
  const buildBtn = byId('buildBtn');
  buildBtn.addEventListener('click', ()=>{
    if(!ctx.slug){ alert('ادخل الاسم أولاً'); return; }
    const m = +normalizeDigits(byId('month').value), y = +normalizeDigits(byId('year').value);
    if(!m || !y){ alert('أدخل الشهر والسنة'); return; }
    buildTable(y,m); loadState(); recalc();
  });

  function loadState(){
    if(!ctx.slug) return;
    const key=storageKey(ctx); const raw=localStorage.getItem(key); if(!raw) return;
    try{
      const s=JSON.parse(raw);
      if(s.month) byId('month').value=s.month; if(s.year) byId('year').value=s.year; if(s.defaultWage!==undefined) byId('defaultWage').value=s.defaultWage;
      if(s.month && s.year){
        buildTable(s.year,s.month);
        const tbody=$('#tableContainer tbody'); const byDate={};
        (s.rows||[]).forEach(r=>{ if(!byDate[r.date]) byDate[r.date]=[]; byDate[r.date].push(r); });
        Object.entries(byDate).forEach(([date,list])=>{
          const [yy,mm,dd]=date.split('-').map(Number);
          const have = Array.from(tbody.querySelectorAll('tr')).filter(tr=>tr.querySelector('.date').textContent===date).length;
          for(let i=have;i<list.length;i++) addRow(tbody,yy,mm,dd);
          const rowsForDate = Array.from(tbody.querySelectorAll('tr')).filter(tr=>tr.querySelector('.date').textContent===date);
          list.forEach((r,idx)=>{
            const tr=rowsForDate[idx];
            tr.querySelector('.count').value=normalizeDigits(r.count||0);
            tr.querySelector('.wage').value=normalizeDigits(r.wage||0);
            if(ctx.mode==='worker'){
              const sel=tr.querySelector('.siteSelect'); const txt=tr.querySelector('.siteInput'); const sites=loadSites();
              if(r.site && sites.includes(r.site)) sel.value=r.site; else { sel.value=''; txt.value=r.site||''; }
            }
            if(ctx.mode==='site') tr.querySelector('.noteInput').value=r.note||'';
          });
        });
        recalc();
      }
    }catch(e){ console.error(e); }
  }

  // Reports + exports carried over from 7.3 (omitted here for brevity) – we'll attach essential bindings:
  const exportCsvBtn = byId('exportCsvBtn');
  exportCsvBtn.addEventListener('click', ()=>{
    if(checkDuplicates()){ alert('هناك تكرار في نفس اليوم. أصلحه قبل التصدير.'); return; }
    const rows=collectRows();
    const headers=['المساحة','التاريخ','اليوم','مكان العمل/ملاحظة','عدد العمال','اليومية','المجموع'];
    const lines=[headers.join(',')];
    rows.forEach(r=>{
      const space=`${ctx.mode}:${ctx.name}`;
      const cell3=(ctx.mode==='worker')?r.site:r.note;
      const line=[space,r.date,r.day,cell3,r.count,r.wage,r.total].map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',');
      lines.push(line);
    });
    const csv=lines.join('\\n'); const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
    const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=`سجل_${ctx.mode}_${ctx.slug}.csv`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  });

  // Full backup timestamped + iCloud
  function ts(){ const d=new Date(); const pad=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'_'+pad(d.getHours())+'-'+pad(d.getMinutes()); }
  function collectAllData(){
    const snapshot = { meta: { app:'attendance', version:'7.3.1', exportedAt: new Date().toISOString() }, store: {} };
    for(let i=0;i<localStorage.length;i++){
      const k = localStorage.key(i); if(!k) continue;
      if(k.startsWith('attendance_')){ try{ snapshot.store[k] = localStorage.getItem(k); }catch{} }
    }
    return snapshot;
  }
  function doFullBackup(){
    const data = JSON.stringify(collectAllData(), null, 2);
    const blob = new Blob([data], {type:'application/json;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a=document.createElement('a'); a.href=url; a.download=`backup_full_attendance_${ts()}.json`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }
  byId('backupAllBtn').addEventListener('click', doFullBackup);
  byId('backupAllIcloudBtn').addEventListener('click', ()=>{ doFullBackup(); setTimeout(()=>alert('اختر Save to Files > iCloud Drive'), 200); });

  // Importers
  const importInput = byId('importInput');
  importInput.addEventListener('change', e=>{
    if(!e.target.files[0]) return;
    const reader=new FileReader(); reader.onload=()=>{ try{ const data=JSON.parse(reader.result); const key=storageKey(ctx); if(!key){ alert('ادخل الاسم أولاً'); return; } localStorage.setItem(key, JSON.stringify(data)); alert('تم الاستيراد لهذه المساحة.'); location.reload(); }catch{ alert('ملف غير صالح'); } };
    reader.readAsText(e.target.files[0],'utf-8');
  });
  const importAllInput = byId('importAllInput');
  importAllInput.addEventListener('change', e=>{
    if(!e.target.files[0]) return;
    const reader=new FileReader();
    reader.onload=()=>{
      try{
        const dump = JSON.parse(reader.result);
        if(!dump || typeof dump !== 'object' || !dump.store){ alert('ملف غير صالح'); return; }
        const keys = Object.keys(dump.store);
        if(!keys.length){ alert('الملف لا يحتوي بيانات'); return; }
        if(!confirm('سيتم استبدال/إضافة مفاتيح في التخزين المحلي. متابعة؟')) return;
        keys.forEach(k => { try{ localStorage.setItem(k, dump.store[k]); }catch{} });
        alert('تم الاستيراد الشامل بنجاح. سيتم تحديث الصفحة.');
        location.reload();
      }catch{ alert('ملف JSON غير صالح'); }
    };
    reader.readAsText(e.target.files[0],'utf-8');
  });

  // Footer & initial
  byId('yearNow').textContent = new Date().getFullYear();
  const now = new Date(); byId('month').value = now.getMonth()+1; byId('year').value = now.getFullYear();
  renderWorkers(); renderSites();
})();