// Web-IDE — projects with HTML/CSS/JS files, stored in localStorage.
// Compile assembles files into one HTML document and opens it in a new tab.

const STORAGE_KEY = 'webide.projects.v1';
const STATE_KEY = 'webide.state.v1';

/** @typedef {{name:string, type:'html'|'css'|'js', content:string}} FileRec */
/** @typedef {{id:string, name:string, files:FileRec[], entry:string}} Project */

const state = {
  /** @type {Project[]} */ projects: [],
  activeProjectId: null,
  activeFileName: null,
  dirty: false,
};

// ---------- storage ----------
function load(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(raw) state.projects = JSON.parse(raw);
  }catch(e){ state.projects = []; }
  try{
    const s = JSON.parse(localStorage.getItem(STATE_KEY)||'{}');
    state.activeProjectId = s.activeProjectId||null;
    state.activeFileName = s.activeFileName||null;
  }catch(e){}
  if(state.projects.length===0){
    createProject('Demo', true);
  }
  if(!getActiveProject()) state.activeProjectId = state.projects[0].id;
  const p = getActiveProject();
  if(p && !p.files.find(f=>f.name===state.activeFileName)){
    state.activeFileName = p.files[0]?.name || null;
  }
}
function persist(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.projects));
  localStorage.setItem(STATE_KEY, JSON.stringify({
    activeProjectId: state.activeProjectId,
    activeFileName: state.activeFileName,
  }));
}

// ---------- helpers ----------
function uid(){ return Math.random().toString(36).slice(2,10); }
function getActiveProject(){ return state.projects.find(p=>p.id===state.activeProjectId) || null; }
function getActiveFile(){
  const p = getActiveProject(); if(!p) return null;
  return p.files.find(f=>f.name===state.activeFileName) || null;
}
function extOf(name){ return (name.split('.').pop()||'').toLowerCase(); }
function typeOf(name){
  const e = extOf(name);
  if(e==='html'||e==='htm') return 'html';
  if(e==='css') return 'css';
  if(e==='js'||e==='mjs') return 'js';
  return 'js';
}

function toast(msg, kind=''){
  const t = document.createElement('div');
  t.className = 'toast '+kind;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(()=>t.remove(), 2400);
}

// ---------- projects ----------
function createProject(name, seed=false){
  const p = {
    id: uid(),
    name: (name||'Untitled').trim(),
    entry: 'index.html',
    files: seed ? [
      { name:'index.html', type:'html', content:
`<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Hallo Welt</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main>
    <h1>Hallo <span class="grad">Welt</span></h1>
    <p>Willkommen in deiner Web-IDE. Bearbeite die Dateien und klicke auf <b>Ausführen</b>.</p>
    <button id="btn">Klick mich</button>
  </main>
  <script src="app.js"></script>
</body>
</html>`
      },
      { name:'styles.css', type:'css', content:
`body{
  margin:0; font-family: system-ui, sans-serif;
  background: linear-gradient(180deg,#070b1a,#0b1020); color:#e6ecff;
  min-height:100vh; display:grid; place-items:center;
}
main{ text-align:center; padding:40px }
h1{ font-size: 64px; margin:0 0 10px }
.grad{ background:linear-gradient(90deg,#7c5cff,#22d3ee); -webkit-background-clip:text; color:transparent }
button{
  margin-top:20px; padding:10px 18px; border-radius:10px; border:1px solid #27325a;
  background:#161f3a; color:#e6ecff; cursor:pointer; font: inherit;
}
button:hover{ border-color:#7c5cff }`
      },
      { name:'app.js', type:'js', content:
`document.getElementById('btn').addEventListener('click', ()=>{
  alert('Hallo aus deiner Web-IDE!');
});`
      }
    ] : [
      { name:'index.html', type:'html', content:'<!doctype html>\n<html>\n<head><meta charset="utf-8"><title>Neu</title></head>\n<body>\n  <h1>Neues Projekt</h1>\n</body>\n</html>' }
    ]
  };
  state.projects.push(p);
  state.activeProjectId = p.id;
  state.activeFileName = p.files[0].name;
  persist(); render();
  return p;
}
function deleteProject(id){
  if(!confirm('Projekt wirklich löschen?')) return;
  state.projects = state.projects.filter(p=>p.id!==id);
  if(state.activeProjectId===id){
    state.activeProjectId = state.projects[0]?.id || null;
    state.activeFileName = getActiveProject()?.files[0]?.name || null;
  }
  if(state.projects.length===0) createProject('Untitled', false);
  persist(); render();
}
function selectProject(id){
  state.activeProjectId = id;
  const p = getActiveProject();
  state.activeFileName = p?.files[0]?.name || null;
  persist(); render();
}

// ---------- files ----------
function addFile(name){
  const p = getActiveProject(); if(!p) return;
  name = name.trim();
  if(!name){ toast('Dateiname erforderlich','err'); return; }
  if(!/\.(html?|css|m?js)$/i.test(name)){ toast('Nur .html .css .js erlaubt','err'); return; }
  if(p.files.some(f=>f.name.toLowerCase()===name.toLowerCase())){ toast('Datei existiert schon','err'); return; }
  p.files.push({ name, type: typeOf(name), content:'' });
  state.activeFileName = name;
  persist(); render();
}
function removeFile(name){
  const p = getActiveProject(); if(!p) return;
  if(p.files.length===1){ toast('Mindestens eine Datei erforderlich','err'); return; }
  if(!confirm('Datei löschen: '+name+'?')) return;
  p.files = p.files.filter(f=>f.name!==name);
  if(state.activeFileName===name) state.activeFileName = p.files[0].name;
  if(p.entry===name) p.entry = p.files.find(f=>f.type==='html')?.name || p.files[0].name;
  persist(); render();
}
function selectFile(name){
  state.activeFileName = name;
  persist(); render();
}
function setEntry(name){
  const p = getActiveProject(); if(!p) return;
  p.entry = name; persist(); render();
}

// ---------- compile ----------
function compile(project){
  const errors = [];
  if(!project.files.length){ errors.push('Keine Dateien.'); return {errors, html:''}; }
  let entry = project.files.find(f=>f.name===project.entry);
  if(!entry){
    entry = project.files.find(f=>f.type==='html');
    if(!entry){ errors.push('Kein HTML-Einstiegspunkt gefunden.'); return {errors, html:''}; }
  }

  // Build a virtual filesystem map
  const byName = {};
  for(const f of project.files) byName[f.name.toLowerCase()] = f;

  let html = entry.content;

  // Replace <link rel="stylesheet" href="X.css">
  html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi, (tag)=>{
    const m = tag.match(/href=["']([^"']+)["']/i);
    if(!m) return tag;
    const ref = m[1].replace(/^\.?\//,'').toLowerCase();
    const f = byName[ref];
    if(!f){ errors.push('CSS nicht gefunden: '+m[1]); return tag; }
    return '<style data-src="'+f.name+'">\n'+f.content+'\n</style>';
  });

  // Replace <script src="X.js"></script>
  html = html.replace(/<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (tag, src)=>{
    const ref = src.replace(/^\.?\//,'').toLowerCase();
    const f = byName[ref];
    if(!f){ errors.push('JS nicht gefunden: '+src); return tag; }
    const attrs = tag.match(/type=["']module["']/i) ? ' type="module"' : '';
    return '<script data-src="'+f.name+'"'+attrs+'>\n'+f.content+'\n<\/script>';
  });

  // Basic sanity checks
  for(const f of project.files){
    if(f.type==='js'){
      try{ new Function(f.content); }
      catch(e){ errors.push('JS-Fehler in '+f.name+': '+e.message); }
    }
    if(f.type==='html'){
      // Warn on unmatched simple tag counts (very rough)
      const opens = (f.content.match(/<([a-z][\w-]*)/gi)||[]).length;
      if(opens>0 && !/<html/i.test(f.content) && f.name===entry.name){
        // just informational, not an error
      }
    }
  }

  return { errors, html };
}

function runProject(){
  const p = getActiveProject(); if(!p) return;
  saveCurrentEditor();
  const {errors, html} = compile(p);
  if(errors.length){
    setStatus('err', errors[0]);
    toast(errors[0], 'err');
    return;
  }
  const blob = new Blob([html], {type:'text/html'});
  const url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  if(!w){ toast('Popup blockiert – bitte erlauben','err'); return; }
  setStatus('ok', 'Kompiliert · '+new Date().toLocaleTimeString());
  toast('Ausgeführt', 'ok');
  setTimeout(()=>URL.revokeObjectURL(url), 60_000);
}

function compileOnly(){
  const p = getActiveProject(); if(!p) return;
  saveCurrentEditor();
  const {errors} = compile(p);
  if(errors.length){ setStatus('err', errors.join(' | ')); toast(errors[0],'err'); }
  else { setStatus('ok', 'Kompilierung OK'); toast('Kompilierung OK','ok'); }
}

// ---------- import ----------
function importFiles(fileList){
  const p = getActiveProject(); if(!p) { toast('Kein Projekt aktiv','err'); return; }
  const files = Array.from(fileList||[]);
  if(!files.length) return;
  let done = 0, added = 0, skipped = 0;
  files.forEach(file=>{
    if(!/\.(html?|css|m?js|json|txt|svg)$/i.test(file.name)){
      skipped++; done++; if(done===files.length) finish(); return;
    }
    if(file.size > 2*1024*1024){
      skipped++; done++; toast('Zu groß: '+file.name,'err'); if(done===files.length) finish(); return;
    }
    const reader = new FileReader();
    reader.onload = ()=>{
      let name = file.name;
      // avoid duplicates
      let base = name, i = 1;
      while(p.files.some(f=>f.name.toLowerCase()===name.toLowerCase())){
        const dot = base.lastIndexOf('.');
        name = dot>0 ? base.slice(0,dot)+'-'+i+base.slice(dot) : base+'-'+i;
        i++;
      }
      p.files.push({ name, type: typeOf(name), content: String(reader.result||'') });
      added++; done++;
      if(done===files.length) finish();
    };
    reader.onerror = ()=>{ skipped++; done++; if(done===files.length) finish(); };
    reader.readAsText(file);
  });
  function finish(){
    persist();
    if(added){ state.activeFileName = p.files[p.files.length-1].name; }
    render();
    toast(added+' importiert'+(skipped?' · '+skipped+' übersprungen':''), added?'ok':'err');
  }
}

// ---------- export as ZIP ----------
// Minimal ZIP writer (store method, no compression). Compatible with all unzip tools.
const CRC_TABLE = (()=>{
  const t = new Uint32Array(256);
  for(let n=0;n<256;n++){
    let c=n;
    for(let k=0;k<8;k++) c = (c & 1) ? (0xEDB88320 ^ (c>>>1)) : (c>>>1);
    t[n]=c>>>0;
  }
  return t;
})();
function crc32(bytes){
  let c = 0xFFFFFFFF;
  for(let i=0;i<bytes.length;i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c>>>8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function dosDateTime(d){
  const time = ((d.getHours()&0x1F)<<11) | ((d.getMinutes()&0x3F)<<5) | ((d.getSeconds()/2)&0x1F);
  const date = (((d.getFullYear()-1980)&0x7F)<<9) | (((d.getMonth()+1)&0x0F)<<5) | (d.getDate()&0x1F);
  return {time, date};
}
function makeZip(entries){
  // entries: [{name, data:Uint8Array}]
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const {time, date} = dosDateTime(new Date());

  for(const e of entries){
    const nameBytes = enc.encode(e.name);
    const crc = crc32(e.data);
    const size = e.data.length;

    // Local file header
    const lh = new Uint8Array(30 + nameBytes.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);            // version
    dv.setUint16(6, 0x0800, true);        // flags: UTF-8
    dv.setUint16(8, 0, true);             // method: store
    dv.setUint16(10, time, true);
    dv.setUint16(12, date, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, size, true);         // compressed
    dv.setUint32(22, size, true);         // uncompressed
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    chunks.push(lh, e.data);

    // Central directory header
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    central.push(ch);

    offset += lh.length + e.data.length;
  }

  const centralStart = offset;
  let centralSize = 0;
  for(const c of central){ chunks.push(c); centralSize += c.length; }

  // End of central directory
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, centralStart, true);
  chunks.push(eocd);

  return new Blob(chunks, {type:'application/zip'});
}

async function exportProject(){
  const p = getActiveProject(); if(!p) return;
  saveCurrentEditor();
  const enc = new TextEncoder();
  const entries = p.files.map(f=>({ name: f.name, data: enc.encode(f.content) }));
  // include a manifest
  entries.push({ name: '_project.json', data: enc.encode(JSON.stringify({
    name: p.name, entry: p.entry, files: p.files.map(f=>f.name), exportedAt: new Date().toISOString()
  }, null, 2)) });
  const blob = makeZip(entries);
  download(p.name.replace(/\W+/g,'_')+'.zip', blob);
  toast('ZIP exportiert','ok');
}

function download(filename, blobOrString, mime){
  const blob = (blobOrString instanceof Blob) ? blobOrString : new Blob([blobOrString],{type:mime||'text/plain'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
}

// ---------- editor / render ----------
function saveCurrentEditor(){
  const ed = document.getElementById('editor');
  if(!ed) return;
  const f = getActiveFile();
  if(!f) return;
  if(f.content !== ed.value){
    f.content = ed.value;
    state.dirty = false;
    persist();
  }
}

function setStatus(kind, msg){
  const s = document.getElementById('status');
  if(!s) return;
  s.className = 'ok';
  s.innerHTML = '<span class="dot '+(kind==='err'?'err':'ok')+'"></span>'+msg;
}

function render(){
  const p = getActiveProject();
  // Sidebar - project list
  const list = document.getElementById('projectList');
  list.innerHTML = '';
  for(const pr of state.projects){
    const li = document.createElement('li');
    li.className = pr.id===state.activeProjectId ? 'active' : '';
    li.innerHTML = '<span class="name">'+escapeHtml(pr.name)+'</span><span class="x" title="Löschen">✕</span>';
    li.querySelector('.name').addEventListener('click', ()=>selectProject(pr.id));
    li.querySelector('.x').addEventListener('click', (e)=>{e.stopPropagation();deleteProject(pr.id)});
    list.appendChild(li);
  }
  // Header
  document.getElementById('projectTitle').innerHTML = p ?
    escapeHtml(p.name)+' <small>'+p.files.length+' Dateien · Entry: '+escapeHtml(p.entry)+'</small>' : '';

  // Tabs
  const tabs = document.getElementById('tabs');
  tabs.innerHTML = '';
  if(!p){ return; }
  for(const f of p.files){
    const t = document.createElement('div');
    t.className = 'tab '+(f.name===state.activeFileName?'active':'');
    const badge = f.name===p.entry ? '<span class="badge">ENTRY</span>' : '';
    t.innerHTML = '<span>'+escapeHtml(f.name)+'</span>'+badge+' <span class="close" title="Schließen">✕</span>';
    t.addEventListener('click',(e)=>{
      if(e.target.classList.contains('close')){ removeFile(f.name); }
      else selectFile(f.name);
    });
    t.addEventListener('dblclick',()=>setEntry(f.name));
    tabs.appendChild(t);
  }
  const add = document.createElement('button');
  add.className = 'tab add';
  add.textContent = '+ Datei';
  add.addEventListener('click', ()=>{
    const name = prompt('Dateiname (z.B. page.html, style.css, script.js):');
    if(name) addFile(name);
  });
  tabs.appendChild(add);

  // Editor
  const wrap = document.getElementById('editorWrap');
  const f = getActiveFile();
  if(!f){
    wrap.innerHTML = '<div class="empty-state"><div class="big">∅</div><div>Keine Datei ausgewählt</div></div>';
  } else {
    let ed = document.getElementById('editor');
    if(!ed){
      wrap.innerHTML = '<textarea id="editor" class="editor" spellcheck="false" autocapitalize="off" autocorrect="off"></textarea>';
      ed = document.getElementById('editor');
      ed.addEventListener('input', ()=>{ state.dirty = true; setStatus('ok','Bearbeitung · ungespeichert'); });
      ed.addEventListener('blur', saveCurrentEditor);
      ed.addEventListener('keydown', (e)=>{
        if(e.key==='Tab'){
          e.preventDefault();
          const s = ed.selectionStart, en = ed.selectionEnd;
          ed.value = ed.value.slice(0,s)+'  '+ed.value.slice(en);
          ed.selectionStart = ed.selectionEnd = s+2;
        }
        if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='s'){ e.preventDefault(); saveCurrentEditor(); toast('Gespeichert','ok'); }
        if((e.ctrlKey||e.metaKey) && e.key==='Enter'){ e.preventDefault(); runProject(); }
      });
    }
    if(ed.value !== f.content) ed.value = f.content;
    ed.placeholder = '// '+f.name;
  }

  setStatus('ok', p ? 'Bereit · '+p.files.length+' Dateien' : 'Kein Projekt');
}

function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// ---------- boot ----------
window.addEventListener('DOMContentLoaded', ()=>{
  load();
  render();

  document.getElementById('newProjectBtn').addEventListener('click', ()=>{
    const name = prompt('Projektname:');
    if(name) createProject(name, false);
  });
  document.getElementById('runBtn').addEventListener('click', runProject);
  document.getElementById('compileBtn').addEventListener('click', compileOnly);
  document.getElementById('exportBtn').addEventListener('click', exportProject);
  document.getElementById('saveBtn').addEventListener('click', ()=>{ saveCurrentEditor(); toast('Gespeichert','ok'); });
  const importInput = document.getElementById('importInput');
  document.getElementById('importBtn').addEventListener('click', ()=>importInput.click());
  importInput.addEventListener('change', (e)=>{ importFiles(e.target.files); e.target.value=''; });
  document.getElementById('menuBtn').addEventListener('click', ()=>{
    document.getElementById('sidebar').classList.toggle('collapsed');
  });

  window.addEventListener('beforeunload', saveCurrentEditor);
});
