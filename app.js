/* ============ «Семь высоток Москвы» (ключи от неба) ============
   Интерфейс, камера, редактор контуров, экспорт пакета ключей.
   Распознавание зданий выполняет recognizer.js. */
'use strict';
const CFG = {FW:720,FH:1280};
const APP_VERSION = '1.8.0';

const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const Plug = name => (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins[name]) || null;
const store = {
  get(k, d){ try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(e){ return false; } }
};
/* ============ СЛОИ КОНТУРОВ ============
   заводской (data.js)  <  проект (www/keys.json, едет внутри приложения)  <  правка на этом телефоне (редактор) */
const FACTORY = Object.fromEntries(KEYS.map(k=>[k.id, { half: k.half, aspect: k.aspect }]));
let PROJECT = {};
let PHONE = store.get('sevenKeys.contours', {}) || {};
function buildPoly(k){ k.poly = k.half.concat(k.half.slice(1).reverse().map(([x,y])=>[-x,y])); }
function validEntry(e){
  return !!e && Array.isArray(e.half) && e.half.length >= 3 && e.half.every(p=>Array.isArray(p) && p.length===2 && p.every(v=>typeof v==='number' && isFinite(v)))
    && typeof e.aspect === 'number' && e.aspect > 0.15 && e.aspect < 6;
}
const sceneCache = {};
function applyLayers(){
  KEYS.forEach(k=>{
    const ph = validEntry(PHONE[k.id]) ? PHONE[k.id] : null, pr = validEntry(PROJECT[k.id]) ? PROJECT[k.id] : null;
    const src = ph || pr || FACTORY[k.id];
    k.half = src.half; k.aspect = src.aspect; k.layer = ph ? 'phone' : pr ? 'project' : 'factory';
    k.photo = (ph && ph.photo) || (pr && pr.photo) || null;
    buildPoly(k);
  });
  for (const id in sceneCache) delete sceneCache[id];
}
async function loadProjectKeys(){
  try { const r = await fetch('keys.json', { cache:'no-store' });
    if (r.ok){ const j = await r.json(); if (j && j.keys && typeof j.keys === 'object') PROJECT = j.keys; } } catch(e){}
  applyLayers();
}
const LAYER_NAME = { factory:'заводской контур', project:'контур из проекта (keys.json)', phone:'правка на этом телефоне' };
KEYS.forEach((k,i)=>{ k.idx = i; });
applyLayers();
const KEY = Object.fromEntries(KEYS.map(k=>[k.id,k]));
/* ============ СОСТОЯНИЕ ============ */
const S = {tab:'route',keyId:'mgu',source:'camera',
  opened: store.get('sevenKeys.v1', {}) || {}, meta: store.get('sevenKeys.meta', {}) || {}, busy:false, dirty:true };
function save(){ if(!store.set('sevenKeys.v1', S.opened)||!store.set('sevenKeys.meta', S.meta)) toast('Не удалось сохранить прогресс. Проверь свободное место.'); }
function startTimer(){ if (!S.meta.startedAt){ S.meta.startedAt = Date.now(); save(); } }
const openedCount = ()=> KEYS.filter(k=>S.opened[k.id]).length;
/* ============ ИСТОЧНИК КАДРА ============ */
const $ = id => document.getElementById(id);
const frame = $('frame');
const fctx = frame.getContext('2d', { willReadFrequently:true });
const video = document.createElement('video'); video.playsInline = true; video.muted = true; video.setAttribute('playsinline','');
let stream=null,photoImg=null;
function drawSource(){
  let src=null, sw=0, sh=0;
  if (S.source==='photo' && photoImg){ src=photoImg; sw=src.naturalWidth; sh=src.naturalHeight; }
  else if (S.source==='camera' && video.readyState >= 2){ src = video; sw = video.videoWidth; sh = video.videoHeight; }
  if(!sw||!sh){fctx.clearRect(0,0,frame.width,frame.height);return false;}
  const scale=Math.min(1,1280/Math.max(sw,sh));
  const w=Math.round(sw*scale),h=Math.round(sh*scale);
  if(frame.width!==w||frame.height!==h){frame.width=w;frame.height=h;}
  fctx.drawImage(src,0,0,w,h);
  return true;
}
/* ============ UI ============ */
const esc = s => String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let toastT; function toast(msg){ const t=$('toast'); t.textContent=msg; t.hidden=false; t.classList.remove('in'); void t.offsetWidth; t.classList.add('in'); clearTimeout(toastT); toastT=setTimeout(()=>t.hidden=true, 2800); }
const sleep = ms => new Promise(r=>setTimeout(r, ms));
function silSVG(k, open){
  // Ключ: ручка-скруглённый квадрат (27% длины) с дыркой, шейка, стержень 7,5% длины,
  // контур здания стоит на конце стержня. Снизу ничего не свисает. Тонкий шпиль убираем только на картинке.
  let h = k.half; const i = h.findIndex(p=>p[0] >= 0.08);
  if (i > 0) h = [[0, h[i][1]]].concat(h.slice(i));
  const top = Math.max(...h.map(p=>p[1]));
  const yc = 52, sh = 11, ty = yc - sh/2, bw = 46, bh = Math.min(40, k.aspect*2*(bw/2)*top), cx = 155 - bw/2;
  const poly = h.concat(h.slice(1).reverse().map(([x,y])=>[-x,y]));
  const pts = poly.map(([x,y])=>`${(cx+x*bw/2).toFixed(1)},${(ty+2-(y/top)*bh).toFixed(1)}`).join(' ');
  const bx = 5, by = yc - 18, bs = 36, r = 9, hx = bx + bs/2;
  const shapes = `<path d="M${bx+r} ${by}h${bs-2*r}a${r} ${r} 0 0 1 ${r} ${r}v${bs-2*r}a${r} ${r} 0 0 1 -${r} ${r}h-${bs-2*r}a${r} ${r} 0 0 1 -${r} -${r}v-${bs-2*r}a${r} ${r} 0 0 1 ${r} -${r}zM${hx+8.4} ${yc}a8.4 8.4 0 1 0 -16.8 0a8.4 8.4 0 1 0 16.8 0z" fill-rule="evenodd"/>
    <rect x="${bx+bs-4}" y="${ty}" width="${155-(bx+bs-4)}" height="${sh}" rx="1.5"/>
    <rect x="${bx+bs+2}" y="${ty-2.5}" width="6" height="${sh+5}" rx="1.5"/>
    <polygon points="${pts}"/>`;
  return open
    ? `<svg viewBox="0 0 160 80" aria-hidden="true"><g class="sil-open">${shapes}</g></svg>`
    : `<svg viewBox="0 0 160 80" aria-hidden="true"><g class="sil-edge">${shapes}</g><g class="sil-fill">${shapes}</g></svg>`;
}
function renderWord(popId){
  $('word').innerHTML = KEYS.map(k=>{ const o=S.opened[k.id];
    return `<div class="tile ${o? (o.mode==='scan'?'on':'photo'):''} ${popId===k.id?'pop':''}" title="${o?esc(k.name):'закрыто'}">${o?k.letter:''}</div>`; }).join('');
}
function statusChip(k){ const o=S.opened[k.id];
  if (!o) return '<span class="chip">ждёт</span>';
  if (o.mode==='scan') return '<span class="chip ok">открыт</span>';
  return `<span class="chip ph">${o.mode==='photo'?'фото-зачёт':'код организатора'}</span>`; }
function nextStop(){return KEYS.find(k=>!S.opened[k.id])}
let selectedStop=nextStop()?.id;
S.keyId=selectedStop||S.keyId;
function renderRoute(){
  const n=openedCount();
  $('routeTop').innerHTML=n===7?'<button class="btn gold" id="toFinale">Открыть финал</button>':
    `<div class="journey"><strong>Собрано ${n} из 7</strong><span>26,8 км · веломаршрут</span></div><div class="progress"><i style="width:${100*n/7}%"></i></div>`;
  if(n===7)$('toFinale').onclick=showFinal;
  $('route').innerHTML=KEYS.map((k,i)=>{
    const done=!!S.opened[k.id],active=selectedStop===k.id&&!done;
    return `<li class="stop ${done?'done':active?'next':''}">
    <div class="num mono">${done?'✓':i+1}</div><div>
    <button class="station" ${done?'data-facts="'+k.id+'"':'data-stop="'+k.id+'" aria-expanded="'+active+'"'}>${esc(k.name)}<span>${done?'Факты ›':active?'−':'+'}</span></button>
    ${active?`<p>${esc(k.stop)}</p><button class="btn gold" data-shoot="${k.id}">Открыть камеру</button>`:''}
    ${i<6?`<small class="leg">${esc(k.next)}</small>`:'<small class="leg">Финиш</small>'}</div></li>`;
  }).join('');
  if(window.renderMiniMap)renderMiniMap();
}
function renderKeys(){
  const cells = KEYS.map((k,i)=>{ const o=S.opened[k.id];
    return `<button class="key ${S.keyId===k.id?'sel':''} ${o?'open':''}" data-key="${k.id}" aria-label="${o?esc(k.name):'Закрытый ключ '+(i+1)}">${silSVG(k, !!o)}${o&&o.thumb?`<img class="thumb" alt="" src="${o.thumb}">`:''}
      <span class="kl"><span>${o?esc(k.name):'Ключ '+(i+1)}</span><b>${o?k.letter:'?'}</b></span></button>`; });
  cells.push(`<div class="key final"><span class="disp" style="font-size:28px">${openedCount()} / 7</span><span>ключей собрано</span></div>`);
  $('keys').innerHTML = cells.join('');
  const photos=KEYS.filter(k=>S.opened[k.id]?.thumb);
  $('gallery').innerHTML=(photos.length?'<h3>Мои кадры</h3><div class="photos">'+photos.map(k=>`<button data-shot="${k.id}"><img alt="" src="${S.opened[k.id].thumb}">${esc(k.name)}</button>`).join('')+'</div>':'')+
    (openedCount()===7?'<button class="btn gold" id="reopen">Открыть открытку</button>':'');
  if($('reopen')) $('reopen').onclick=()=>makePostcard().catch(()=>toast('Не удалось создать открытку'));
}
$('gallery').onclick=e=>{
  const k=KEY[e.target.closest('[data-shot]')?.dataset.shot]; if(!k)return;
  openSheet(`<h2>${esc(k.name)}</h2><img class="postcard" alt="Мой кадр" src="${S.opened[k.id].thumb}"><button class="btn2" id="backShot">К галерее</button>`);
  $('backShot').onclick=closeSheet;
}
function renderOverlay(){
 const k=KEY[S.keyId];
 $('badge').innerHTML=silSVG(k,true)+`<span>Ключ ${k.idx+1} из 7</span>`;
}
function setTab(t){
  attempt++; S.tab=t;
  document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected', String(b.dataset.tab===t)));
  $('scr-route').hidden = t!=='route'; $('scr-keys').hidden = t!=='keys'; $('scr-cam').hidden = t!=='cam';
  if (t==='route'){if(S.opened[selectedStop])selectedStop=nextStop()?.id;renderRoute()}; if (t==='keys') renderKeys(); if (t==='cam'){ S.dirty=true; renderOverlay(); }
  if (t==='cam' && S.source==='camera') startCamera(); else stopCamera();
  window.scrollTo(0,0);
}
function renderAll(){ renderWord(); renderRoute(); renderKeys(); renderOverlay(); }
function resetResult(){
  $('result').className='result'; $('result').hidden = true; $('resTitle').textContent='';
  $('resHint').textContent=''; attempt++;
}
/* ---- тактильный отклик ---- */
function buzz(kind){
  try { const H = Plug('Haptics'); if (H){ kind==='warn' ? H.notification({ type:'WARNING' }) : kind==='light' ? H.impact({ style:'LIGHT' }) : H.notification({ type:'SUCCESS' }); return; } } catch(e){}
  try { navigator.vibrate && navigator.vibrate(kind==='warn' ? [40,60,40] : [60,40,120]); } catch(e){}
}
function frameThumb(){
 const c=document.createElement('canvas'),s=480/Math.max(frame.width,frame.height);
 c.width=Math.round(frame.width*s);c.height=Math.round(frame.height*s);
 c.getContext('2d').drawImage(frame,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.78);
}
function frameToClient(fx, fy){ const r = $('stage').getBoundingClientRect(); return { x: r.left + fx*r.width/CFG.FW, y: r.top + fy*r.height/CFG.FH }; }
function setScanning(on){ $('stage').classList.toggle('scanning',on);
  $('checkBtn').disabled = on; $('checkBtn').textContent = on ? 'Сверяю…' : 'Сверить'; }
function restartClass(el, cls){ el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); }
let attempt=0;
async function doCheck(){
  if(S.busy)return;
  if(!drawSource())return toast(S.source==='photo'?'Сначала выбери фото.':'Нет кадра. Разреши доступ к камере или выбери фото.');
  resetResult();
  const ticket=attempt, k=KEY[S.keyId], shot=document.createElement('canvas');
  shot.width=frame.width;shot.height=frame.height;shot.getContext('2d').drawImage(frame,0,0);
  const thumb=frameThumb(),tip=frameToClient(360,640);
  S.busy=true;setScanning(true);startTimer();
  function hint(title,msg){
    $('result').hidden=false;$('resTitle').textContent=title;$('resHint').textContent=msg;toast(title);buzz('warn');
  }
  try{
    await Recognizer.load(); if(ticket!==attempt)return;
    const ml=await Recognizer.classify(shot);
    if(ticket!==attempt)return;
    if(!(ml.prob>=0.9 && ml.margin>=0.15 && KEY[ml.cls])){
      return hint('Не удалось узнать высотку','Помести башню по центру. Сними её со шпилем и частью фасада, без бликов и веток.');
    }
    if(ml.cls!==k.id)return hint('Попробуй другой ключ','Проверь, та ли точка выбрана в маршруте.');
    setScanning(false);buzz('success');FX.rays(tip.x,tip.y,170);FX.glow(tip.x,tip.y,140);
    restartClass($('flash'),'go');
    await recordAndFly(k,'scan',ml.prob,thumb,tip);
  }catch(e){if(ticket===attempt)hint('Не удалось завершить проверку','Попробуй ещё раз или перезагрузи страницу.');console.error(e)}
  finally{S.busy=false;setScanning(false)}
}
async function recordAndFly(k, mode, score, thumb, from){
  const was = S.opened[k.id];
  if (!was || (was.mode!=='scan' && mode==='scan')) S.opened[k.id] = { mode, score: score||0, thumb: thumb || (was && was.thumb) || null, at: Date.now() };
  if (KEYS.every(x=>S.opened[x.id]) && !S.meta.finishedAt) S.meta.finishedAt = Date.now();
  save();
  const bar = document.querySelector('.bar');
  if (bar.getBoundingClientRect().top < -10){ window.scrollTo({ top:0, behavior: FX.REDUCE ? 'auto' : 'smooth' }); await sleep(FX.REDUCE ? 0 : 380); }
  let p = from;
  if (!p){ const r = $('stage').getBoundingClientRect(); p = { x: r.left + r.width/2, y: r.top + r.height*0.35 }; }
  await FX.flyLetter(k.letter, p.x, p.y, $('word').children[k.idx]);
  renderWord(k.id); renderKeys(); renderRoute(); renderOverlay();
  buzz('light');
  await sleep(FX.REDUCE ? 0 : 350);
  showStory(k.id);
}
/* ============ ЛИСТЫ: история, правила, финал, фото ============ */
function openSheet(html){ $('sheetCard').innerHTML = html; $('sheet').hidden = false; $('sheetCard').scrollTop = 0; }
function closeSheet(){ $('sheet').hidden=true; }
function showStory(id){
  const k = KEY[id], i = k.idx, nextK = KEYS[i+1], allDone = KEYS.every(x=>S.opened[x.id]);
  const o = S.opened[id]; let fi = 0;
  openSheet(`<div class="row" style="justify-content:space-between"><span class="eyebrow">Точка ${i+1} из 7</span>${statusChip(k)}</div>
    <div class="row" style="gap:16px;flex-wrap:nowrap"><div class="bigl disp">${k.letter}</div><h2 class="disp">${esc(k.name)}</h2></div>
    ${o && o.thumb ? `<img class="shot" alt="Твой кадр" src="${o.thumb}">` : ''}
    <p>${esc(k.story)}</p>
    <div class="facts" id="facts">
      <div class="fhead"><span class="eyebrow" id="fnum"></span>
        <div class="fnav"><button id="fprev" aria-label="Предыдущий факт">‹</button><button id="fnext" aria-label="Следующий факт">›</button></div></div>
      <p class="ftext" id="ftext" aria-live="polite"></p>
      <div class="dots" id="fdots">${k.facts.map(()=>'<i></i>').join('')}</div>
    </div>
    <div class="visit"><h3 class="disp">Что посмотреть</h3><p>${esc(k.visit)}</p>
    <details class="refs"><summary>Источники</summary>${k.refs.map(([label,url])=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`).join('')}</details></div>



    ${o.mode!=='scan'?'<p class="small tip">Ключ открыт с пометкой: его можно пересканировать позже.</p>':''}

    ${nextK && !allDone ? `<p class="small"><b>Дальше, ${k.next.replace('≈','около ')}:</b> ${esc(nextK.stop)}</p>` : ''}
    <button class="btn" id="storyNext"></button>`);
  const showFact = n => { fi = (n + k.facts.length) % k.facts.length;
    const t = $('ftext'); restartClass(t, 'swap');
    t.textContent = k.facts[fi]; $('fnum').textContent = `Факт ${fi+1} из ${k.facts.length}`;
    [...$('fdots').children].forEach((d,j)=>d.classList.toggle('on', j===fi)); };
  showFact(0);
  $('fprev').onclick = ()=> showFact(fi-1);
  $('fnext').onclick = ()=> showFact(fi+1);
  let sx = null; const fb = $('facts');
  fb.addEventListener('pointerdown', e=>{ sx = e.clientX; });
  fb.addEventListener('pointerup', e=>{ if (sx===null) return; const d = e.clientX - sx; sx = null; if (Math.abs(d) > 40) showFact(fi + (d < 0 ? 1 : -1)); });

  const fromRoute = !!S.fromRoute; S.fromRoute = false;
  const btn = $('storyNext');
  btn.textContent = fromRoute ? 'Закрыть' : allDone ? 'Прочитать слово дня' : 'Поехали дальше';
  btn.onclick = ()=>{
    closeSheet();
    if (fromRoute) return;
    if (allDone) return showFinal();
    selectedStop=nextStop()?.id;S.keyId=selectedStop||S.keyId;resetResult();setTab('route');
  };
}
function durationText(ms){ const m = Math.max(1, Math.round(ms/60000)), h = Math.floor(m/60); return h ? `${h} ч ${m%60} мин` : `${m} мин`; }
function statsLine(){
  const parts=['Маршрут ≈ 26,8 км'];
  if (S.meta.startedAt && S.meta.finishedAt) parts.push(durationText(S.meta.finishedAt - S.meta.startedAt));
  parts.push(openedCount()+' из 7 ключей');
  return parts.join(' · ');
}
const dateText = ()=> new Date(S.meta.finishedAt || Date.now()).toLocaleDateString('ru-RU', { day:'numeric', month:'long', year:'numeric' });
let finaleCtl = null;
function showFinal(){
  if (finaleCtl) finaleCtl.close();
  stopCamera(); closeSheet();
  finaleCtl = FX.finale(KEYS, S.opened, panel=>{
    panel.innerHTML = `<span class="eyebrow">Слово дня собрано · ${dateText()}</span>
      <p>Семь высоток и одна история, которую Москва рассказывает своими силуэтами.</p>
      <p class="stat mono">${statsLine()}</p>
      <button class="btn gold" id="finCard">Открытка с моими кадрами</button>
      <div class="two2"><button class="btn2" id="finClose">Закрыть</button><button class="btn2" id="finAgain">Пройти заново</button></div>`;
    panel.classList.add('in');
    $('finClose').onclick = ()=>{ finaleCtl.close(); finaleCtl = null; setTab('route'); };
    $('finAgain').onclick = ()=>{ const b = $('finAgain'); if (!b.dataset.sure){ b.dataset.sure = '1'; b.textContent = 'Точно? Нажми ещё раз'; return; }
      S.opened = {}; S.meta = {};selectedStop=S.keyId=KEYS[0].id; save(); finaleCtl.close(); finaleCtl = null; resetResult(); renderAll(); setTab('route'); };
    $('finCard').onclick = makePostcard;
  });
}
async function makePostcard(){
  const btn = $('finCard'); if (btn){ btn.disabled = true; btn.textContent = 'Рисую открытку…'; }
  try {
    const c = await FX.postcard(KEYS, S.opened, { date: dateText(), line: statsLine() });
    const url = c.toDataURL('image/jpeg', 0.9);
    if (finaleCtl){ finaleCtl.close(); finaleCtl = null; }
    openSheet(`<span class="eyebrow">Открытка</span><img class="postcard" alt="Открытка с кадрами квеста" src="${url}">
      <p class="small">«Поделиться» сохранит её в Фото или отправит друзьям. Ещё можно удержать палец на картинке.</p>
      <button class="btn gold" id="pcShare">Поделиться</button><button class="btn2" id="pcClose">Закрыть</button>`);
    $('pcShare').onclick = ()=> shareFile('otkrytka-7-klyuchey.jpg', 'image/jpeg', url.split(',')[1], true).catch(e=>toast('Не получилось: ' + e.message));
    $('pcClose').onclick = ()=>{ closeSheet(); setTab('route'); };
  } finally { if (btn && document.body.contains(btn)){ btn.disabled = false; btn.textContent = 'Открытка с моими кадрами'; } }
}
function showIntro(){
  openSheet(`<span class="eyebrow">Велоквест · около 27 км</span>
    <h2 class="disp">Семь высоток Москвы</h2>
    <p>Москва спрятала семь ключей от неба. Каждый ключ: силуэт короны одной из высоток. Нейросеть проверит, подходит ли ключ к зданию в кадре. Собери семь букв и прочти слово дня.</p>
    <ol class="steps">
      <li>Раскрой точку маршрута, чтобы узнать, откуда снимать.</li>
      <li>Нажми «Открыть камеру». Ключ выбран автоматически.</li>
      <li>Помести башню со шпилем в кадр или выбери фото. Нажми «Сверить».</li>
    </ol>
    <p class="small">Кнопка «?» вверху показывает подсказки.</p>
    <button class="btn" id="introGo">Начать</button>`);
  $('introGo').onclick = ()=>{ closeSheet(); store.set('sevenKeys.intro', 1); };
}
function showView(id){ const k = KEY[id];
  openSheet(`<span class="eyebrow">Вид с точки</span><h2 class="disp">${esc(k.name)}</h2><img class="postcard" alt="" src="${k.photo}"><button class="btn2" id="vClose">Закрыть</button>`);
  $('vClose').onclick = closeSheet; }
/* ============ ФАЙЛЫ: поделиться / сохранить ============ */
async function shareFile(name, mime, data, isBase64){
  const Fs = Plug('Filesystem'), Sh = Plug('Share');
  if (NATIVE && Fs && Sh){
    const opts = { path: name, data, directory:'DOCUMENTS', recursive:true }; if (!isBase64) opts.encoding = 'utf8';
    const w = await Fs.writeFile(opts);
    try { await Sh.share({ title: name, files: [w.uri] }); } catch(e){ /* меню закрыли */ }
    toast('Копия лежит в «Файлы» → «На iPhone» → «7 ключей».');
    return 'native';
  }
  const blob = isBase64 ? new Blob([Uint8Array.from(atob(data), ch=>ch.charCodeAt(0))], { type: mime }) : new Blob([data], { type: mime });
  const file = new File([blob], name, { type: mime });
  try { if (navigator.canShare && navigator.canShare({ files:[file] })){ await navigator.share({ files:[file], title:name }); return 'share'; } }
  catch(e){ if (e && e.name === 'AbortError') return 'cancel'; }
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url), 5000);
  toast('Файл сохранён: ' + name); return 'download';
}
/* ============ КАМЕРА ============ */
let wakeLock = null;
async function keepAwake(on){
  try { if (on && 'wakeLock' in navigator && !wakeLock){ wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', ()=>{ wakeLock = null; }); }
        else if (!on && wakeLock){ await wakeLock.release(); wakeLock = null; } } catch(e){}
}
function stopCamera(){ if (stream){ stream.getTracks().forEach(t=>t.stop()); stream = null; video.srcObject = null; } keepAwake(false); }
let camStarting=false;
async function startCamera(){
  if (stream || camStarting) return;
  camStarting = true; const note = $('srcNote'); note.hidden = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('браузер не даёт доступ к камере');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode:{ ideal:'environment' }, width:{ideal:1920}, height:{ideal:1080} }, audio:false });
    if (document.hidden || S.tab !== 'cam' || S.source !== 'camera'){ stopCamera(); return; }
    video.srcObject = stream; await video.play();
    keepAwake(true);
  } catch(e){
    stopCamera(); note.hidden = false;
    note.textContent = (e && e.name === 'NotAllowedError')
      ? 'Разреши доступ к камере в настройках браузера или выбери фото.'
      : 'Камера не запустилась (' + (e.name || e.message) + '). Попробуй ещё раз или используй «Фото».';
  } finally { camStarting = false; }
}
function setSourceUI(src){
  document.querySelectorAll('.seg button').forEach(b=>b.setAttribute('aria-pressed', String(b.dataset.src===src)));
}
async function setSource(src){
  if (src==='photo') $('photoInput').click();
  S.source = src; S.dirty = true; resetResult();  
  setSourceUI(src);
  const note = $('srcNote'); note.hidden = true;
   renderOverlay();
  if (src==='camera') startCamera(); else stopCamera();
  if (src==='photo' && !photoImg){ note.hidden = false; note.textContent = 'Выбери снимок высотки из галереи или сделай новый.'; }
}
document.addEventListener('visibilitychange', ()=>{
  if (document.hidden) stopCamera(); else if (S.tab==='cam' && S.source==='camera' && $('editor').hidden && !$('finale')) startCamera();
});
$('photoInput').addEventListener('change', e=>{
  const f = e.target.files && e.target.files[0]; if (!f) return;
  const img = new Image(); img.onload = ()=>{URL.revokeObjectURL(img.src);if(S.source!=='photo')return;resetResult();photoImg = img; S.dirty = true; $('srcNote').hidden = true;  renderOverlay(); };img.onerror=()=>{URL.revokeObjectURL(img.src);toast('Не удалось открыть фото. Выбери другой файл.')};
  img.src = URL.createObjectURL(f); e.target.value = '';
});
/* ---- подсказки по кнопке «?» ---- */
function setTips(on){
  document.body.classList.toggle('tips', on);
  $('tipBtn').setAttribute('aria-pressed', String(on));
  store.set('sevenKeys.tips', on ? 1 : 0);
}
$('tipBtn').onclick = ()=> setTips(!document.body.classList.contains('tips'));
setTips(store.get('sevenKeys.tips', 0) === 1);
/* ---- кнопки ---- */
document.querySelectorAll('.tabs button').forEach(b=> b.onclick = ()=> setTab(b.dataset.tab));
document.querySelectorAll('.seg button').forEach(b=> b.onclick = ()=> setSource(b.dataset.src));
$('checkBtn').onclick = doCheck;
$('route').addEventListener('click', e=>{
  const v = e.target.closest('[data-view]'); if (v){ showView(v.dataset.view); return; }
  const f = e.target.closest('[data-facts]'); if (f){ S.fromRoute = true; showStory(f.dataset.facts); return; }
  const b=e.target.closest('[data-stop]');
  if(b){
    const id=b.dataset.stop;
    selectedStop=selectedStop===id?null:id;S.keyId=id;renderRoute();
    const row=$('route').querySelector('[data-stop="'+id+'"]');
    row.focus({preventScroll:true});row.closest('li').scrollIntoView({block:'nearest'});return;
  }
  const shoot=e.target.closest('[data-shoot]');
  if(shoot){S.keyId=shoot.dataset.shoot;S.source='camera';setSourceUI('camera');resetResult();startTimer();setTab('cam');}
});
$('keys').addEventListener('click', e=>{ const b = e.target.closest('[data-key]'); if (!b) return;
  S.keyId = b.dataset.key; resetResult();  
  setTab('cam'); });
$('howBtn').onclick = showIntro;
$('resetBtn').onclick = ()=>{ if(S.busy||!confirm('Удалить все ключи, кадры и время прохождения? Отменить это действие нельзя.'))return; S.opened={}; S.meta={};selectedStop=S.keyId=KEYS[0].id; save();resetResult();renderAll();setTab('route');toast('Прогресс сброшен.'); };
$('sheet').addEventListener('click', e=>{ if (e.target.id==='sheet') closeSheet(); });
/* ---- цикл отрисовки ---- */
let lastMsg = null;
function loop(){
  if (S.tab==='cam' && (S.dirty || S.source==='camera')){
    const ok = drawSource(); S.dirty = false;
    const msg = ok ? '' : S.source==='camera' ? (stream ? 'Камера запускается…' : 'Камера выключена') : S.source==='photo' ? 'Нажми «Фото», чтобы выбрать снимок' : '';
    if (msg !== lastMsg){ $('stageMsg').textContent = msg; $('stageMsg').hidden = !msg; lastMsg = msg; }
  }
  requestAnimationFrame(loop);
}
/* ============ РЕДАКТОР КОНТУРОВ ============
   Фото с точки → тапы по правому краю силуэта сверху вниз → half + aspect + эталонное фото.
   Лупа над пальцем помогает попасть точно в угол уступа. */
const ED = { img:null, pts:[], drag:null };
const edC = $('edCanvas'), edG = edC.getContext('2d'), loupe = $('edLoupe'), lg = loupe.getContext('2d');
$('edKey').innerHTML = KEYS.map((k,i)=>`<option value="${k.id}">${i+1}. ${esc(k.name)}</option>`).join('');
function openEditor(){ $('edKey').value = S.keyId; $('editor').hidden = false; stopCamera(); edDraw(); }
function closeEditor(){ $('editor').hidden = true; if (S.tab==='cam' && S.source==='camera') startCamera(); }
function edResult(){
  const p = ED.pts; if (p.length < 3) return null;
  const tip = p[0], base = p[p.length-1], W = base[0]-tip[0], H = base[1]-tip[1];
  if (W <= 2 || H <= 2) return null;
  const half = p.map(([x,y],i)=>{
    if (i===0) return [0,1]; if (i===p.length-1) return [1,0];
    return [ +Math.min(1, Math.max(0,(x-tip[0])/W)).toFixed(3), +Math.min(1, Math.max(0,(base[1]-y)/H)).toFixed(3) ];
  });
  return { half, aspect: +(H/(2*W)).toFixed(3), tip, base, W, H };
}
function edFit(){
  const wrap = $('edWrap'), iw = edC.width, ih = edC.height;
  const k = Math.min(wrap.clientWidth/iw, wrap.clientHeight/ih) || 1;
  edC.style.width = Math.floor(iw*k) + 'px'; edC.style.height = Math.floor(ih*k) + 'px';
}
function edDraw(){
  const r = edResult(), k = KEY[$('edKey').value];
  if (!ED.img){ edC.width = 720; edC.height = 960; edG.fillStyle = '#0C111C'; edG.fillRect(0,0,720,960);
    edG.fillStyle = '#9BA7BD'; edG.font = '30px sans-serif'; edG.textAlign = 'center'; edG.fillText('Нажми «Фото»', 360, 470); }
  else { if (edC.width !== ED.img.width || edC.height !== ED.img.height){ edC.width = ED.img.width; edC.height = ED.img.height; } edG.drawImage(ED.img, 0, 0); }
  const u = Math.max(2, edC.width/360);
  if (r){ const poly = r.half.concat(r.half.slice(1).reverse().map(([x,y])=>[-x,y]));
    edG.beginPath(); poly.forEach(([x,y],i)=>{ const X = r.tip[0]+x*r.W, Y = r.base[1]-y*r.H; i ? edG.lineTo(X,Y) : edG.moveTo(X,Y); }); edG.closePath();
    edG.fillStyle = 'rgba(241,212,142,.25)'; edG.fill(); edG.strokeStyle = '#F1D48E'; edG.lineWidth = u; edG.stroke(); }
  else if (ED.pts.length > 1){ edG.beginPath(); ED.pts.forEach(([x,y],i)=> i ? edG.lineTo(x,y) : edG.moveTo(x,y)); edG.strokeStyle = '#F1D48E'; edG.lineWidth = u; edG.stroke(); }
  ED.pts.forEach(([x,y],i)=>{ edG.fillStyle = i===0 ? '#E0443A' : '#22D66B'; edG.beginPath(); edG.arc(x,y,u*2.2,0,Math.PI*2); edG.fill(); });
  edFit();
  $('edStatus').textContent = `Сейчас у ключа: ${LAYER_NAME[k.layer]}. Точек: ${ED.pts.length}.`;
  $('edFactory').disabled = k.layer !== 'phone';
  $('edTest').disabled = !ED.img || !r;
}
function edPoint(e){ const rc = edC.getBoundingClientRect(); return [ (e.clientX-rc.left)*edC.width/rc.width, (e.clientY-rc.top)*edC.height/rc.height ]; }
function edLoupe(e, pt){
  const wrap = $('edWrap').getBoundingClientRect(), size = 150, zoom = 3.2;
  const scale = edC.width / edC.getBoundingClientRect().width, src = size/zoom*scale;
  lg.clearRect(0,0,size,size); lg.save(); lg.beginPath(); lg.arc(size/2,size/2,size/2,0,Math.PI*2); lg.clip();
  lg.fillStyle = '#000'; lg.fillRect(0,0,size,size);
  lg.drawImage(edC, pt[0]-src/2, pt[1]-src/2, src, src, 0, 0, size, size);
  lg.strokeStyle = '#FF3B30'; lg.lineWidth = 1.5; lg.beginPath(); lg.moveTo(size/2,size/2-14); lg.lineTo(size/2,size/2+14); lg.moveTo(size/2-14,size/2); lg.lineTo(size/2+14,size/2); lg.stroke();
  lg.restore();
  let lx = e.clientX - wrap.left - size/2, ly = e.clientY - wrap.top - size - 60;
  if (ly < 4) ly = e.clientY - wrap.top + 60;
  lx = Math.max(4, Math.min(wrap.width - size - 4, lx));
  loupe.style.transform = `translate(${lx}px, ${ly}px)`; loupe.hidden = false;
}
edC.addEventListener('pointerdown', e=>{ if (!ED.img) return; e.preventDefault(); edC.setPointerCapture(e.pointerId); ED.drag = edPoint(e); edLoupe(e, ED.drag); });
edC.addEventListener('pointermove', e=>{ if (!ED.drag) return; ED.drag = edPoint(e); edLoupe(e, ED.drag); });
edC.addEventListener('pointerup', ()=>{ if (!ED.drag) return; ED.pts.push(ED.drag); ED.drag = null; loupe.hidden = true; edDraw(); });
edC.addEventListener('pointercancel', ()=>{ ED.drag = null; loupe.hidden = true; });
function loadEditorImage(file){
  const img = new Image(); img.onload = ()=>{
    const m = 2000, k = Math.min(1, m/Math.max(img.naturalWidth, img.naturalHeight));   // большие фото ужимаем: память телефона не резиновая
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth*k); c.height = Math.round(img.naturalHeight*k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    ED.img = c; ED.pts = []; edDraw(); URL.revokeObjectURL(img.src);
  }; img.src = URL.createObjectURL(file);
}
/* эталонное фото: кадр вокруг обведённой короны, до 640 px */
function refPhoto(r){
  const img = ED.img, mX = r.W*1.1, top = Math.max(0, r.tip[1] - r.H*0.25), bot = Math.min(img.height, r.base[1] + r.H*0.9);
  const x0 = Math.max(0, r.tip[0] - r.W - mX), x1 = Math.min(img.width, r.tip[0] + r.W + mX);
  const w = x1-x0, h = bot-top, k = Math.min(1, 640/Math.max(w,h));
  const c = document.createElement('canvas'); c.width = Math.round(w*k); c.height = Math.round(h*k);
  c.getContext('2d').drawImage(img, x0, top, w, h, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.72);
}
function edSave(){
  const r = edResult(); if (!r){ toast('Нужно минимум 3 точки: верхушка, уступы, нижний правый угол.'); return false; }
  const id = $('edKey').value; PHONE[id] = { aspect: r.aspect, half: r.half, photo: refPhoto(r), at: Date.now() };
  if (!store.set('sevenKeys.contours', PHONE)){ PHONE[id].photo = null; store.set('sevenKeys.contours', PHONE); toast('Память почти полная: контур сохранён без фото.'); }
  else toast('Ключ сохранён на телефоне. Когда обведёшь все, нажми «Экспорт для проекта».');
  applyLayers(); renderAll(); edDraw(); return true;
}
$('editorBtn').onclick = openEditor;
$('edClose').onclick = closeEditor;
$('edLoad').onclick = ()=> $('edFile').click();
$('edFile').addEventListener('change', e=>{ const f = e.target.files && e.target.files[0]; if (f) loadEditorImage(f); e.target.value = ''; });
$('edKey').onchange = ()=>{ edDraw(); };
$('edUndo').onclick = ()=>{ ED.pts.pop(); edDraw(); };
$('edClear').onclick = ()=>{ ED.pts = []; edDraw(); };
$('edApply').onclick = edSave;
$('edFactory').onclick = ()=>{ const id = $('edKey').value; delete PHONE[id]; store.set('sevenKeys.contours', PHONE);
  applyLayers(); renderAll(); edDraw(); toast('Правка удалена, у ключа снова ' + LAYER_NAME[KEY[id].layer] + '.'); };
/* проверить обведённый ключ прямо на этом фото */
$('edTest').onclick = ()=>{
  const r = edResult(); if (!r || !ED.img || !edSave()) return;
  const id = $('edKey').value;
  photoImg = ED.img; S.keyId = id; S.source = 'photo';  setSourceUI('photo');
  closeEditor(); resetResult();  S.dirty = true; setTab('cam');
  toast('Нажми «Сверить», чтобы проверить ключ на этом фото.');
};
/* пакет для проекта: все ключи со своими контурами плюс эталонные фото */
function buildPackage(){
  const keys = {};
  KEYS.forEach(k=>{ const src = (validEntry(PHONE[k.id]) && PHONE[k.id]) || (validEntry(PROJECT[k.id]) && PROJECT[k.id]);
    if (src) keys[k.id] = { name: k.name, aspect: src.aspect, half: src.half, photo: src.photo || null }; });
  return { format:'sevenkeys-keys', version:1, app: APP_VERSION, exported: new Date().toISOString(), keys };
}
$('edExport').onclick = async ()=>{
  const p = buildPackage(), n = Object.keys(p.keys).length;
  if (!n) return toast('Сначала обведи и сохрани хотя бы один ключ.');
  try { await shareFile('keys.json', 'application/json', JSON.stringify(p), false); } catch(e){ toast('Не получилось сохранить файл: ' + e.message); }
};
$('edImport').onclick = ()=> $('edImportFile').click();
$('edImportFile').addEventListener('change', async e=>{
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const j = JSON.parse(await f.text()); let n = 0;
    for (const id in (j.keys||{})) if (KEY[id] && validEntry(j.keys[id])){ PHONE[id] = { aspect: j.keys[id].aspect, half: j.keys[id].half, photo: j.keys[id].photo || null, at: Date.now() }; n++; }
    if (!n) throw new Error('в файле нет подходящих контуров');
    store.set('sevenKeys.contours', PHONE); applyLayers(); renderAll(); edDraw(); toast(`Загружено контуров: ${n}.`);
  } catch(err){ toast('Файл не подошёл: ' + err.message); }
});
addEventListener('resize', ()=>{ if (!$('editor').hidden) edFit(); });
/* ============ СТАРТ ============ */
(async function init(){
  
  if (window.initMap) initMap();
  resetResult(); renderAll(); setTab('route'); requestAnimationFrame(loop);
  const splash = FX.splash(KEYS);
  await loadProjectKeys(); renderAll();
  Recognizer.load().catch(()=>{}); $('buildInfo').textContent='Версия '+APP_VERSION;
  await splash;
  if (!store.get('sevenKeys.intro', 0)) showIntro();
  if ('serviceWorker' in navigator && !NATIVE && window.isSecureContext)
    navigator.serviceWorker.register('sw.js').catch(()=>{});
})();